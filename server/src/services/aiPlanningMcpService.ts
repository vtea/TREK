import { db } from '../db/database';
import { decrypt_api_key, maybe_encrypt_api_key } from './apiKeyCrypto';
import {
  aiPlanningMcpConfigSchema,
  DEFAULT_AI_PLANNING_MCP_CONFIG,
  type AiPlanningMcpConfig,
  type AiPlanningMcpRemoteServer,
  type AiPlanningMcpServer,
} from '@trek/shared';
import { isAdminUser } from '../mcp/tools/_shared';
import { closeUserExternalSessions } from './mcpExternalClient';
import { invalidateMcpToolListCache } from './mcpToolBridge';

const USER_CONFIG_KEY = 'ai_planning_mcp_config';
const ADMIN_DEFAULT_KEY = 'ai_planning_mcp_default';

const SENSITIVE_HEADER_KEYS = /^authorization$|^x-api-key$|^api-key$/i;

function encryptHeaders(headers: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!headers) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k] = SENSITIVE_HEADER_KEYS.test(k) ? (maybe_encrypt_api_key(v) ?? v) : v;
  }
  return out;
}

function decryptHeaders(headers: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!headers) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k] = SENSITIVE_HEADER_KEYS.test(k) ? (decrypt_api_key(v) ?? v) : v;
  }
  return out;
}

function normalizeForStorage(config: AiPlanningMcpConfig): AiPlanningMcpConfig {
  return {
    servers: config.servers.map(s => {
      if (s.type === 'remote') {
        return { ...s, headers: encryptHeaders(s.headers) };
      }
      return s;
    }),
  };
}

function normalizeFromStorage(config: AiPlanningMcpConfig): AiPlanningMcpConfig {
  return {
    servers: config.servers.map(s => {
      if (s.type === 'remote') {
        return { ...s, headers: decryptHeaders(s.headers) };
      }
      return s;
    }),
  };
}

function readAppJson(key: string): AiPlanningMcpConfig | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row?.value) return null;
  try {
    const parsed = aiPlanningMcpConfigSchema.parse(JSON.parse(row.value));
    return normalizeFromStorage(parsed);
  } catch {
    return null;
  }
}

function readUserJson(userId: number): AiPlanningMcpConfig | null {
  const row = db.prepare('SELECT value FROM settings WHERE user_id = ? AND key = ?').get(userId, USER_CONFIG_KEY) as { value: string } | undefined;
  if (!row?.value) return null;
  try {
    const parsed = aiPlanningMcpConfigSchema.parse(JSON.parse(row.value));
    return normalizeFromStorage(parsed);
  } catch {
    return null;
  }
}

/** Admin default MCP config (optional). */
export function getAdminAiPlanningMcpDefault(): AiPlanningMcpConfig {
  return readAppJson(ADMIN_DEFAULT_KEY) ?? DEFAULT_AI_PLANNING_MCP_CONFIG;
}

export function setAdminAiPlanningMcpDefault(config: AiPlanningMcpConfig): AiPlanningMcpConfig {
  const parsed = aiPlanningMcpConfigSchema.parse(config);
  const stored = normalizeForStorage(parsed);
  db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)').run(
    ADMIN_DEFAULT_KEY,
    JSON.stringify(stored),
  );
  return normalizeFromStorage(stored);
}

/** Merge admin default with user override; user servers replace by id. */
export function getAiPlanningMcpConfig(userId: number): AiPlanningMcpConfig {
  const admin = getAdminAiPlanningMcpDefault();
  const user = readUserJson(userId);
  if (!user?.servers.length) return admin;
  const byId = new Map<string, AiPlanningMcpServer>();
  for (const s of admin.servers) byId.set(s.id, s);
  for (const s of user.servers) byId.set(s.id, s);
  return { servers: [...byId.values()] };
}

export function saveUserAiPlanningMcpConfig(userId: number, config: AiPlanningMcpConfig): AiPlanningMcpConfig {
  const parsed = aiPlanningMcpConfigSchema.parse(config);
  validateMcpConfigForUser(userId, parsed);
  const stored = normalizeForStorage(parsed);
  db.prepare(`
    INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
    ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value
  `).run(userId, USER_CONFIG_KEY, JSON.stringify(stored));
  closeUserExternalSessions(userId);
  invalidateMcpToolListCache(userId);
  return normalizeFromStorage(stored);
}

export function validateMcpConfigForUser(userId: number, config: AiPlanningMcpConfig): void {
  for (const s of config.servers) {
    if (s.type === 'stdio' && !isAdminUser(userId)) {
      throw new Error('travelPlan.mcp.stdioAdminOnly');
    }
    if (s.type === 'stdio' && s.command !== 'npx') {
      throw new Error('travelPlan.mcp.stdioCommandNotAllowed');
    }
  }
}

export function hasEnabledMcpServer(userId: number): boolean {
  return getAiPlanningMcpConfig(userId).servers.some(s => s.enabled);
}

/** True when a non-internal MCP server is enabled (web search, etc.). */
export function hasExternalSearchMcp(userId: number): boolean {
  return getAiPlanningMcpConfig(userId).servers.some(s => s.enabled && s.type !== 'internal');
}

export function getEnabledRemoteServer(userId: number, serverId: string): AiPlanningMcpRemoteServer | null {
  const s = getAiPlanningMcpConfig(userId).servers.find(x => x.id === serverId && x.enabled);
  if (!s || s.type !== 'remote') return null;
  return s;
}

export function getEnabledStdioServer(userId: number, serverId: string) {
  const s = getAiPlanningMcpConfig(userId).servers.find(x => x.id === serverId && x.enabled);
  if (!s || s.type !== 'stdio') return null;
  return s;
}

export function getEnabledInternalServer(userId: number, serverId: string) {
  const s = getAiPlanningMcpConfig(userId).servers.find(x => x.id === serverId && x.enabled);
  if (!s || s.type !== 'internal') return null;
  return s;
}
