import { canAccessTrip } from '../../db/database';
import { isDemoUser } from '../../services/authService';
import { createNote, createPoll } from '../../services/collabService';
import { createPlace } from '../../services/placeService';
import { createAssignment, dayExists } from '../../services/assignmentService';
import { createItem as createTodoItem } from '../../services/todoService';
import { getTripSummary } from '../../services/tripService';
import { hasTripPermission } from '../../mcp/tools/_shared';
import { broadcast } from '../../websocket';
import type { CollabAiAction } from '@trek/shared';

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export const COLLAB_AI_TOOLS: AiToolDefinition[] = [
  {
    name: 'get_trip_summary',
    description: 'Get the full current trip summary including days, assignments, budget, packing, and reservations.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'create_place',
    description: 'Add a new place/POI to the trip.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        address: { type: 'string' },
        lat: { type: 'number' },
        lng: { type: 'number' },
        notes: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'create_and_assign_place',
    description: 'Create a place and assign it to a specific day.',
    parameters: {
      type: 'object',
      properties: {
        dayId: { type: 'integer' },
        name: { type: 'string' },
        description: { type: 'string' },
        address: { type: 'string' },
        assignment_notes: { type: 'string' },
      },
      required: ['dayId', 'name'],
    },
  },
  {
    name: 'create_collab_note',
    description: 'Create a shared collaborative note visible to all trip members.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        category: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_poll',
    description: 'Create a decision poll for the group.',
    parameters: {
      type: 'object',
      properties: {
        question: { type: 'string' },
        options: { type: 'array', items: { type: 'string' }, minItems: 2 },
      },
      required: ['question', 'options'],
    },
  },
  {
    name: 'create_todo',
    description: 'Create a to-do item for the trip.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        category: { type: 'string' },
        due_date: { type: 'string', description: 'YYYY-MM-DD' },
        description: { type: 'string' },
      },
      required: ['name'],
    },
  },
];

function denied(key: string): { error: string } {
  return { error: key };
}

function maybeBroadcast(tripId: number, event: string, payload: unknown, enabled: boolean) {
  if (enabled) broadcast(tripId, event, payload as Record<string, unknown>);
}

export async function executeCollabAiTool(
  name: string,
  args: Record<string, unknown>,
  userId: number,
  defaultTripId: number,
  opts?: { broadcast?: boolean },
): Promise<{ result: unknown; action?: CollabAiAction }> {
  const tripId = defaultTripId;
  const shouldBroadcast = opts?.broadcast !== false;
  if (!canAccessTrip(tripId, userId)) return { result: denied('common.noPermission') };

  if (name === 'get_trip_summary') {
    const summary = getTripSummary(tripId);
    return { result: summary ?? { error: 'common.tripNotFound' } };
  }

  if (isDemoUser(userId)) return { result: denied('common.demoUploadsDisabled') };

  if (name === 'create_place') {
    if (!hasTripPermission('place_edit', tripId, userId)) return { result: denied('common.noPermission') };
    const placeName = String(args.name ?? '').trim();
    if (!placeName || placeName === 'undefined') return { result: denied('common.invalidRequest') };
    const place = createPlace(String(tripId), {
      name: placeName,
      description: args.description ? String(args.description) : undefined,
      address: args.address ? String(args.address) : undefined,
      lat: typeof args.lat === 'number' ? args.lat : undefined,
      lng: typeof args.lng === 'number' ? args.lng : undefined,
      notes: args.notes ? String(args.notes) : undefined,
    });
    maybeBroadcast(tripId, 'place:created', { place }, shouldBroadcast);
    return {
      result: { place },
      action: { tool: name, label: `Added place "${place.name}"`, success: true },
    };
  }

  if (name === 'create_and_assign_place') {
    if (!hasTripPermission('place_edit', tripId, userId)) return { result: denied('common.noPermission') };
    const dayId = Number(args.dayId);
    if (!Number.isFinite(dayId)) return { result: denied('common.invalidRequest') };
    if (!dayExists(dayId, tripId)) return { result: denied('common.notFound') };
    const placeName = String(args.name ?? '').trim();
    if (!placeName || placeName === 'undefined') return { result: denied('common.invalidRequest') };
    const place = createPlace(String(tripId), {
      name: placeName,
      description: args.description ? String(args.description) : undefined,
      address: args.address ? String(args.address) : undefined,
    });
    const assignment = createAssignment(dayId, place.id, args.assignment_notes ? String(args.assignment_notes) : null);
    maybeBroadcast(tripId, 'place:created', { place }, shouldBroadcast);
    maybeBroadcast(tripId, 'assignment:created', { assignment }, shouldBroadcast);
    return {
      result: { place, assignment },
      action: { tool: name, label: `Added "${place.name}" to day`, success: true },
    };
  }

  if (name === 'create_collab_note') {
    if (!hasTripPermission('collab_edit', tripId, userId)) return { result: denied('common.noPermission') };
    const title = String(args.title ?? '').trim();
    if (!title || title === 'undefined') return { result: denied('common.invalidRequest') };
    const note = createNote(tripId, userId, {
      title,
      content: args.content ? String(args.content) : undefined,
      category: args.category ? String(args.category) : undefined,
    });
    maybeBroadcast(tripId, 'collab:note:created', { note }, shouldBroadcast);
    return {
      result: { note },
      action: { tool: name, label: `Created note "${note.title}"`, success: true },
    };
  }

  if (name === 'create_poll') {
    if (!hasTripPermission('collab_edit', tripId, userId)) return { result: denied('common.noPermission') };
    const question = String(args.question ?? '').trim();
    if (!question) return { result: denied('common.invalidRequest') };
    const options = Array.isArray(args.options) ? args.options.map(String).filter(Boolean) : [];
    if (options.length < 2) return { result: denied('common.invalidRequest') };
    const poll = createPoll(tripId, userId, { question, options });
    maybeBroadcast(tripId, 'collab:poll:created', { poll }, shouldBroadcast);
    return {
      result: { poll },
      action: { tool: name, label: `Created poll "${question}"`, success: true },
    };
  }

  if (name === 'create_todo') {
    if (!hasTripPermission('packing_edit', tripId, userId)) return { result: denied('common.noPermission') };
    const todoName = String(args.name ?? '').trim();
    if (!todoName || todoName === 'undefined') return { result: denied('common.invalidRequest') };
    const item = createTodoItem(tripId, {
      name: todoName,
      category: args.category ? String(args.category) : undefined,
      due_date: args.due_date ? String(args.due_date) : undefined,
      description: args.description ? String(args.description) : undefined,
    }) as { name: string };
    maybeBroadcast(tripId, 'todo:created', { item }, shouldBroadcast);
    return {
      result: { item },
      action: { tool: name, label: `Created to-do "${item.name}"`, success: true },
    };
  }

  return { result: denied('common.invalidRequest') };
}

export function toOpenAiTools(tools: AiToolDefinition[]) {
  return tools.map(t => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}
