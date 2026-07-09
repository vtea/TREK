import { z } from 'zod';
import { trekPlanSchema, type TrekPlan } from './trek-plan.schema';

export const travelPlanChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});
export type TravelPlanChatMessage = z.infer<typeof travelPlanChatMessageSchema>;

export const travelPlanChatRequestSchema = z.object({
  messages: z.array(travelPlanChatMessageSchema).min(1).max(20),
  draftPlan: trekPlanSchema.optional(),
});
export type TravelPlanChatRequest = z.infer<typeof travelPlanChatRequestSchema>;

export const travelPlanConfirmRequestSchema = z.object({
  plan: trekPlanSchema,
  reminder_days: z.number().int().min(0).max(30).optional(),
  duplicateAcknowledged: z.boolean().optional(),
});
export type TravelPlanConfirmRequest = z.infer<typeof travelPlanConfirmRequestSchema>;

export const travelPlanConfirmResponseSchema = z.object({
  tripId: z.number(),
  trip: z.record(z.string(), z.unknown()),
  warnings: z.array(z.string()),
  duplicateWarning: z.string().optional(),
});
export type TravelPlanConfirmResponse = z.infer<typeof travelPlanConfirmResponseSchema>;

export type TravelPlanSseEvent =
  | { type: 'delta'; text: string }
  | { type: 'tool'; name: string; status: 'running' | 'done' | 'error'; label?: string }
  | { type: 'status'; phase: 'analyzing' | 'round' | 'generating'; round?: number; maxRounds?: number }
  | { type: 'plan'; plan: TrekPlan; warnings?: string[] }
  | { type: 'error'; error: string }
  | { type: 'done' };

export const UPDATE_TRAVEL_PLAN_TOOL = 'update_travel_plan';
