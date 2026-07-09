import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { AiPlanningMcpRemoteServer, AiPlanningMcpStdioServer } from '@trek/shared';
import { safeFetchFollow } from '../utils/ssrfGuard';
import type { AiToolDefinition } from '../nest/collab-ai/collab-ai-tools';

const TOOL_TIMEOUT_MS = 30_000;
const SESSION_TTL_MS = 5 * 60_000;

type SessionEntry = {
  client: Client;
  transport: { close?: () => Promise<void> };
  lastUsed: number;
};

const sessions = new Map<string, SessionEntry>();
const connectInflight = new Map<string, Promise<Client>>();

const STDIO_ENV_ALLOW = ['PATH', 'HOME', 'USER', 'LANG', 'LC_ALL', 'NODE_PATH', 'TMPDIR', 'TEMP', 'TMP'] as const;

function sessionKey(userId: number, serverId: string): string {
  return `${userId}:${serverId}`;
}

function stdioChildEnv(server: AiPlanningMcpStdioServer): Record<string, string> {
  const env: Record<string, string> = {};
  for (const k of STDIO_ENV_ALLOW) {
    const v = process.env[k];
    if (v) env[k] = v;
  }
  return { ...env, ...(server.env ?? {}) };
}

function ssrfFetchForUrl(_baseUrl: string): typeof fetch {
  return ((input: string | URL | { url: string }, init?: RequestInit) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
    return safeFetchFollow(url, init);
  }) as typeof fetch;
}

async function connectStdio(server: AiPlanningMcpStdioServer): Promise<SessionEntry> {
  const transport = new StdioClientTransport({
    command: server.command,
    args: server.args,
    env: stdioChildEnv(server),
  });
  const client = new Client({ name: 'trek-ai-planning', version: '1.0.0' });
  await client.connect(transport);
  return { client, transport, lastUsed: Date.now() };
}

async function connectRemote(server: AiPlanningMcpRemoteServer): Promise<SessionEntry> {
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: server.headers ?? {} },
    fetch: ssrfFetchForUrl(server.url),
  });
  const client = new Client({ name: 'trek-ai-planning', version: '1.0.0' });
  await client.connect(transport);
  return { client, transport, lastUsed: Date.now() };
}

async function connectSession(
  userId: number,
  serverId: string,
  server: AiPlanningMcpStdioServer | AiPlanningMcpRemoteServer,
): Promise<Client> {
  const key = sessionKey(userId, serverId);
  const existing = sessions.get(key);
  if (existing && Date.now() - existing.lastUsed < SESSION_TTL_MS) {
    existing.lastUsed = Date.now();
    return existing.client;
  }
  if (existing) {
    try { await existing.transport.close?.(); } catch { /* ignore */ }
    sessions.delete(key);
  }
  const entry = server.type === 'stdio'
    ? await connectStdio(server)
    : await connectRemote(server);
  sessions.set(key, entry);
  return entry.client;
}

export async function getExternalClient(
  userId: number,
  serverId: string,
  server: AiPlanningMcpStdioServer | AiPlanningMcpRemoteServer,
): Promise<Client> {
  const key = sessionKey(userId, serverId);
  let inflight = connectInflight.get(key);
  if (!inflight) {
    inflight = connectSession(userId, serverId, server).finally(() => {
      connectInflight.delete(key);
    });
    connectInflight.set(key, inflight);
  }
  return inflight;
}

export async function listExternalTools(
  userId: number,
  serverId: string,
  server: AiPlanningMcpStdioServer | AiPlanningMcpRemoteServer,
): Promise<AiToolDefinition[]> {
  const client = await getExternalClient(userId, serverId, server);
  const result = await client.listTools();
  return (result.tools ?? []).map(t => ({
    name: t.name,
    description: t.description || t.name,
    parameters: (t.inputSchema as Record<string, unknown>) || { type: 'object', properties: {} },
  }));
}

export async function callExternalTool(
  userId: number,
  serverId: string,
  server: AiPlanningMcpStdioServer | AiPlanningMcpRemoteServer,
  toolName: string,
  args: Record<string, unknown>,
): Promise<string> {
  const client = await getExternalClient(userId, serverId, server);
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('MCP tool timeout')), TOOL_TIMEOUT_MS);
  });
  const result = await Promise.race([
    client.callTool({ name: toolName, arguments: args }),
    timeout,
  ]) as { content?: { type: string; text?: string }[]; isError?: boolean };
  const texts = (result.content ?? [])
    .filter((c): c is { type: 'text'; text: string } => c.type === 'text' && typeof c.text === 'string')
    .map(c => c.text);
  if (result.isError) {
    throw new Error(texts.join('\n') || 'External MCP tool error');
  }
  return texts.join('\n') || JSON.stringify(result);
}

export function closeUserExternalSessions(userId: number): void {
  for (const key of [...sessions.keys()]) {
    if (key.startsWith(`${userId}:`)) {
      const entry = sessions.get(key);
      entry?.transport.close?.().catch(() => {});
      sessions.delete(key);
    }
  }
}

function sweepExpiredSessions(): void {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [key, entry] of sessions) {
    if (entry.lastUsed < cutoff) {
      entry.transport.close?.().catch(() => {});
      sessions.delete(key);
    }
  }
}

const sessionSweepInterval = setInterval(sweepExpiredSessions, 60_000);
sessionSweepInterval.unref();
