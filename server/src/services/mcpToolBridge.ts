import {
  namespacedToolId,
  parseNamespacedToolId,
  UPDATE_TRAVEL_PLAN_TOOL,
} from '@trek/shared';
import type { AiToolDefinition } from '../nest/collab-ai/collab-ai-tools';
import {
  buildInternalToolDefinitions,
  executeInternalTool,
} from './mcpInternalToolRegistry';
import { callExternalTool, listExternalTools } from './mcpExternalClient';
import {
  getAiPlanningMcpConfig,
  getEnabledRemoteServer,
  getEnabledStdioServer,
} from './aiPlanningMcpService';

export const UPDATE_TRAVEL_PLAN_TOOL_DEF: AiToolDefinition = {
  name: UPDATE_TRAVEL_PLAN_TOOL,
  description: 'Publish or update the full draft travel plan (TrekPlan JSON). Call after each meaningful revision.',
  parameters: {
    type: 'object',
    properties: {
      plan: { type: 'object', description: 'Full TrekPlan object' },
    },
    required: ['plan'],
  },
};

const TOOL_LIST_TTL_MS = 60_000;
const toolListCache = new Map<string, { tools: AiToolDefinition[]; expires: number }>();

function serverConfigHash(server: { type: string; url?: string; command?: string; args?: string[]; tools?: string[] }): string {
  return JSON.stringify({
    type: server.type,
    url: server.url,
    command: server.command,
    args: server.args,
    tools: server.tools,
  });
}

export async function aggregateMcpTools(userId: number): Promise<AiToolDefinition[]> {
  const config = getAiPlanningMcpConfig(userId);
  const tools: AiToolDefinition[] = [UPDATE_TRAVEL_PLAN_TOOL_DEF];

  for (const server of config.servers) {
    if (!server.enabled) continue;
    if (server.type === 'internal') {
      for (const def of buildInternalToolDefinitions(server.tools)) {
        tools.push({
          ...def,
          name: namespacedToolId(server.id, def.name),
          description: `[${server.label}] ${def.description}`,
        });
      }
      continue;
    }
    const cacheKey = `${userId}:${server.id}:${serverConfigHash(server)}`;
    const cached = toolListCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      tools.push(...cached.tools);
      continue;
    }
    try {
      const external = await listExternalTools(userId, server.id, server);
      const mapped = external.map(def => ({
        ...def,
        name: namespacedToolId(server.id, def.name),
        description: `[${server.label}] ${def.description}`,
      }));
      toolListCache.set(cacheKey, { tools: mapped, expires: Date.now() + TOOL_LIST_TTL_MS });
      tools.push(...mapped);
    } catch (err) {
      console.warn(`[travel-plan] Failed to list tools for ${server.id}:`, err);
    }
  }
  return tools;
}

export function invalidateMcpToolListCache(userId: number): void {
  const prefix = `${userId}:`;
  for (const key of toolListCache.keys()) {
    if (key.startsWith(prefix)) toolListCache.delete(key);
  }
}

export async function executeMcpTool(
  userId: number,
  namespacedName: string,
  args: Record<string, unknown>,
): Promise<string> {
  if (namespacedName === UPDATE_TRAVEL_PLAN_TOOL) {
    return JSON.stringify({ plan: args.plan });
  }

  const parsed = parseNamespacedToolId(namespacedName);
  if (!parsed) throw new Error(`Invalid tool id: ${namespacedName}`);

  const { serverId, toolName } = parsed;
  const config = getAiPlanningMcpConfig(userId);
  const server = config.servers.find(s => s.id === serverId && s.enabled);
  if (!server) throw new Error(`MCP server not enabled: ${serverId}`);

  if (server.type === 'internal') {
    if (!server.tools.includes(toolName)) throw new Error(`Tool not allowed: ${toolName}`);
    const result = await executeInternalTool(userId, toolName, args);
    if (result.ok === false) throw new Error(result.error);
    return JSON.stringify(result.data);
  }

  if (server.type === 'stdio') {
    const s = getEnabledStdioServer(userId, serverId);
    if (!s) throw new Error('Stdio server not available');
    return callExternalTool(userId, serverId, s, toolName, args);
  }

  const remote = getEnabledRemoteServer(userId, serverId);
  if (!remote) throw new Error('Remote server not available');
  return callExternalTool(userId, serverId, remote, toolName, args);
}
