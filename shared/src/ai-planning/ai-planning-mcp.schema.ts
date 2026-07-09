import { z } from 'zod';

export const DEFAULT_INTERNAL_MCP_TOOLS = [
  'search_place',
  'search_airports',
  'get_airport',
  'get_weather',
  'get_detailed_weather',
  'search_rail_journeys',
] as const;

export const aiPlanningMcpInternalServerSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean(),
  type: z.literal('internal'),
  tools: z.array(z.string()).default([...DEFAULT_INTERNAL_MCP_TOOLS]),
});

export const aiPlanningMcpStdioServerSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean(),
  type: z.literal('stdio'),
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  env: z.record(z.string(), z.string()).optional(),
});

export const aiPlanningMcpRemoteServerSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  enabled: z.boolean(),
  type: z.literal('remote'),
  url: z.string().url(),
  headers: z.record(z.string(), z.string()).optional(),
});

export const aiPlanningMcpServerSchema = z.discriminatedUnion('type', [
  aiPlanningMcpInternalServerSchema,
  aiPlanningMcpStdioServerSchema,
  aiPlanningMcpRemoteServerSchema,
]);
export type AiPlanningMcpInternalServer = z.infer<typeof aiPlanningMcpInternalServerSchema>;
export type AiPlanningMcpStdioServer = z.infer<typeof aiPlanningMcpStdioServerSchema>;
export type AiPlanningMcpRemoteServer = z.infer<typeof aiPlanningMcpRemoteServerSchema>;
export type AiPlanningMcpServer = z.infer<typeof aiPlanningMcpServerSchema>;

export const aiPlanningMcpConfigSchema = z.object({
  servers: z.array(aiPlanningMcpServerSchema),
});
export type AiPlanningMcpConfig = z.infer<typeof aiPlanningMcpConfigSchema>;

export const DEFAULT_INTERNAL_MCP_SERVER: AiPlanningMcpServer = {
  id: 'trek',
  label: 'TREK Built-in',
  enabled: true,
  type: 'internal',
  tools: [...DEFAULT_INTERNAL_MCP_TOOLS],
};

export const DEFAULT_AI_PLANNING_MCP_CONFIG: AiPlanningMcpConfig = {
  servers: [DEFAULT_INTERNAL_MCP_SERVER],
};

/** Namespaced tool id: `{serverId}__{toolName}` */
export function namespacedToolId(serverId: string, toolName: string): string {
  return `${serverId}__${toolName}`;
}

export function parseNamespacedToolId(id: string): { serverId: string; toolName: string } | null {
  const idx = id.indexOf('__');
  if (idx <= 0) return null;
  return { serverId: id.slice(0, idx), toolName: id.slice(idx + 2) };
}
