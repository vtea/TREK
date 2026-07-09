import { findByIata, searchAirports } from './airportService';
import { searchPlaces } from './mapsService';
import * as rail from './railScheduleService';
import { getWeather, getDetailedWeather } from './weatherService';
import type { AiToolDefinition } from '../nest/collab-ai/collab-ai-tools';

export type InternalToolHandler = (
  userId: number,
  args: Record<string, unknown>,
) => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>;

const INTERNAL_TOOL_DEFS: Record<string, { def: AiToolDefinition; run: InternalToolHandler }> = {
  search_place: {
    def: {
      name: 'search_place',
      description: 'Search for a real-world place by name or address. Returns osm_id, google_place_id, coordinates.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Place name or address' } },
        required: ['query'],
      },
    },
    run: async (userId, args) => {
      const query = String(args.query || '').trim();
      if (!query) return { ok: false, error: 'query required' };
      try {
        const result = await searchPlaces(userId, query);
        return { ok: true, data: result };
      } catch {
        return { ok: false, error: 'Place search failed' };
      }
    },
  },
  search_airports: {
    def: {
      name: 'search_airports',
      description: 'Search airports by name, city, or IATA code.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'integer' },
        },
        required: ['query'],
      },
    },
    run: async (_userId, args) => {
      const query = String(args.query || '').trim();
      const limit = typeof args.limit === 'number' ? args.limit : 10;
      return { ok: true, data: { airports: searchAirports(query, limit) } };
    },
  },
  get_airport: {
    def: {
      name: 'get_airport',
      description: 'Get airport details by IATA code.',
      parameters: {
        type: 'object',
        properties: { iata: { type: 'string' } },
        required: ['iata'],
      },
    },
    run: async (_userId, args) => {
      const airport = findByIata(String(args.iata || '').toUpperCase());
      if (!airport) return { ok: false, error: 'Airport not found' };
      return { ok: true, data: { airport } };
    },
  },
  get_weather: {
    def: {
      name: 'get_weather',
      description: 'Weather forecast for coordinates and date.',
      parameters: {
        type: 'object',
        properties: {
          lat: { type: 'number' },
          lng: { type: 'number' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          lang: { type: 'string' },
        },
        required: ['lat', 'lng', 'date'],
      },
    },
    run: async (_userId, args) => {
      try {
        const weather = await getWeather(
          String(args.lat),
          String(args.lng),
          String(args.date),
          String(args.lang || 'en'),
        );
        return { ok: true, data: { weather } };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Weather unavailable' };
      }
    },
  },
  get_detailed_weather: {
    def: {
      name: 'get_detailed_weather',
      description: 'Detailed/hourly weather for coordinates and date.',
      parameters: {
        type: 'object',
        properties: {
          lat: { type: 'number' },
          lng: { type: 'number' },
          date: { type: 'string' },
          lang: { type: 'string' },
        },
        required: ['lat', 'lng', 'date'],
      },
    },
    run: async (_userId, args) => {
      try {
        const weather = await getDetailedWeather(
          String(args.lat),
          String(args.lng),
          String(args.date),
          String(args.lang || 'en'),
        );
        return { ok: true, data: { weather } };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Weather unavailable' };
      }
    },
  },
  // ponytail: European DB network only — not China 12306; document in tool description.
  search_rail_journeys: {
    def: {
      name: 'search_rail_journeys',
      description: 'Search European long-distance rail journeys (Deutsche Bahn network). Does NOT cover China 12306 or domestic Chinese HSR.',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: 'Origin station name or ID' },
          to: { type: 'string', description: 'Destination station name or ID' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
          time: { type: 'string', description: 'HH:MM optional' },
        },
        required: ['from', 'to', 'date'],
      },
    },
    run: async (_userId, args) => {
      try {
        const data = await rail.searchJourneys({
          from: String(args.from || ''),
          to: String(args.to || ''),
          date: String(args.date || ''),
          time: args.time ? String(args.time) : undefined,
        });
        return { ok: true, data };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Rail search failed' };
      }
    },
  },
};

export function listInternalToolNames(): string[] {
  return Object.keys(INTERNAL_TOOL_DEFS);
}

export function getInternalToolDefinition(name: string): AiToolDefinition | null {
  return INTERNAL_TOOL_DEFS[name]?.def ?? null;
}

export async function executeInternalTool(
  userId: number,
  name: string,
  args: Record<string, unknown>,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const entry = INTERNAL_TOOL_DEFS[name];
  if (!entry) return { ok: false, error: `Unknown internal tool: ${name}` };
  return entry.run(userId, args);
}

export function buildInternalToolDefinitions(enabledNames: string[]): AiToolDefinition[] {
  return enabledNames
    .map(n => getInternalToolDefinition(n))
    .filter((d): d is AiToolDefinition => d != null);
}
