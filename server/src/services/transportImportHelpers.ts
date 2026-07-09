import { findByIata } from './airportService';
import type { EndpointInput } from './reservationService';

export interface TransportEndpointInput {
  role: 'from' | 'to' | 'stop';
  sequence: number;
  name: string;
  code?: string;
  lat?: number;
  lng?: number;
  timezone?: string;
  local_time?: string;
  local_date?: string;
}

/**
 * Endpoint coordinates are stored NOT NULL. Fill missing lat/lng/timezone from
 * airport DB when code is set. Shared by MCP transports and trekPlanImport.
 */
export function resolveEndpointCoords(
  endpoints: TransportEndpointInput[] | undefined,
): { endpoints: EndpointInput[] } | { error: string } {
  if (!endpoints) return { endpoints: [] };
  const out: EndpointInput[] = [];
  for (const e of endpoints) {
    const base = {
      role: e.role,
      sequence: e.sequence,
      name: e.name,
      code: e.code ?? null,
      timezone: e.timezone ?? null,
      local_time: e.local_time ?? null,
      local_date: e.local_date ?? null,
    };
    if (e.lat != null && e.lng != null) {
      out.push({ ...base, lat: e.lat, lng: e.lng });
      continue;
    }
    if (e.code) {
      const airport = findByIata(e.code);
      if (airport) {
        out.push({
          ...base,
          lat: airport.lat,
          lng: airport.lng,
          timezone: e.timezone ?? airport.tz,
        });
        continue;
      }
      return { error: `Airport code could not be resolved: ${e.code}` };
    }
    return { error: `Endpoint "${e.name}" is missing coordinates` };
  }
  return { endpoints: out };
}

/** Build flight/train endpoints from trek-plan transport row. */
export function buildTransportEndpoints(
  t: {
    title: string;
    from_code?: string;
    to_code?: string;
    day_date: string;
    end_date?: string;
    departure_time?: string;
    arrival_time?: string;
  },
  fromName?: string,
  toName?: string,
): TransportEndpointInput[] {
  const endpoints: TransportEndpointInput[] = [];
  if (t.from_code || fromName) {
    endpoints.push({
      role: 'from',
      sequence: 0,
      name: fromName || t.from_code || 'Origin',
      code: t.from_code,
      local_time: t.departure_time,
      local_date: t.day_date,
    });
  }
  if (t.to_code || toName) {
    endpoints.push({
      role: 'to',
      sequence: 1,
      name: toName || t.to_code || 'Destination',
      code: t.to_code,
      local_time: t.arrival_time,
      local_date: t.end_date || t.day_date,
    });
  }
  return endpoints;
}

export function buildTransportNotes(t: {
  source?: string;
  source_note?: string;
  details?: string;
  data_status?: string;
}): string | undefined {
  const parts: string[] = [];
  if (t.source) parts.push(`[${t.source}]`);
  if (t.details) parts.push(t.details);
  if (t.source_note) parts.push(t.source_note);
  if (t.data_status === 'estimated') parts.push('(estimated — verify before booking)');
  return parts.length ? parts.join(' ') : undefined;
}
