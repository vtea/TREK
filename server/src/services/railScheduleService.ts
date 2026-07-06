import { getAppUrl } from './notifications';
import { buildUserAgent } from './mapsService';

/**
 * Long-distance / high-speed rail schedule search via the free Deutsche Bahn
 * open API (db.transport.rest). Covers most European cross-border routes in the
 * DB network. Self-hosters can point RAIL_API_URL at another compatible instance.
 *
 * China domestic 12306 schedules are not available through this provider.
 */

const RAIL_API_BASE = (process.env.RAIL_API_URL || 'https://v6.db.transport.rest').replace(/\/+$/, '');
const UA = buildUserAgent(getAppUrl());

const CACHE_TTL = 60 * 1000;
const CACHE_MAX = 200;
const cache = new Map<string, { at: number; data: unknown }>();

function cacheGet(key: string): unknown | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL) { cache.delete(key); return null; }
  return hit.data;
}

function cacheSet(key: string, data: unknown): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), data });
}

export interface RailStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface RailLeg {
  trainNumber: string | null;
  from: { name: string; lat: number; lng: number };
  to: { name: string; lat: number; lng: number };
  departure: string;
  arrival: string;
  platform: string | null;
}

export interface RailJourneyResult {
  trainNumber: string | null;
  from: { name: string; lat: number; lng: number };
  to: { name: string; lat: number; lng: number };
  departureTime: string;
  arrivalTime: string;
  duration: number;
  transfers: number;
  legs: RailLeg[];
  source: 'db';
}

interface DbLocation {
  id?: string;
  name?: string;
  location?: { latitude?: number; longitude?: number };
}

interface DbStopover {
  stop?: DbLocation;
  arrival?: string;
  departure?: string;
  platform?: string;
}

interface DbLeg {
  origin?: DbLocation;
  destination?: DbLocation;
  departure?: string;
  arrival?: string;
  line?: { name?: string };
  remarks?: Array<{ type?: string; text?: string }>;
}

interface DbJourney {
  legs?: DbLeg[];
  duration?: number;
  transfers?: number;
}

interface DbDeparture {
  tripId?: string;
  direction?: string;
  line?: { name?: string };
  when?: string;
  plannedWhen?: string;
  platform?: string;
  stop?: DbLocation;
  destination?: DbLocation;
}

function locPoint(l?: DbLocation | null): { name: string; lat: number; lng: number } | null {
  if (!l?.name) return null;
  const lat = l.location?.latitude;
  const lng = l.location?.longitude;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return { name: l.name, lat, lng };
}

function parseDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    const err = new Error('Invalid date') as Error & { status: number };
    err.status = 400;
    throw err;
  }
}

function parseTime(time?: string): { h: number; min: number } {
  if (!time) return { h: 9, min: 0 };
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) {
    const err = new Error('Invalid time') as Error & { status: number };
    err.status = 400;
    throw err;
  }
  return { h: Number(m[1]), min: Number(m[2]) };
}

function buildDepartureIso(date: string, time?: string): string {
  const { h, min } = parseTime(time);
  return `${date.trim()}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+00:00`;
}

async function upstream(path: string, params?: URLSearchParams): Promise<unknown> {
  const qs = params?.toString();
  const url = qs ? `${RAIL_API_BASE}${path}?${qs}` : `${RAIL_API_BASE}${path}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) {
    const err = new Error(`Rail provider error (HTTP ${res.status})`) as Error & { status: number };
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  return res.json();
}

function mapJourney(j: DbJourney): RailJourneyResult | null {
  const legs = j.legs || [];
  if (legs.length === 0) return null;
  const railLegs: RailLeg[] = [];
  for (const leg of legs) {
    const from = locPoint(leg.origin);
    const to = locPoint(leg.destination);
    if (!from || !to || !leg.departure || !leg.arrival) continue;
    railLegs.push({
      trainNumber: leg.line?.name || null,
      from,
      to,
      departure: leg.departure,
      arrival: leg.arrival,
      platform: null,
    });
  }
  if (railLegs.length === 0) return null;
  const first = railLegs[0];
  const last = railLegs[railLegs.length - 1];
  return {
    trainNumber: first.trainNumber,
    from: first.from,
    to: last.to,
    departureTime: first.departure,
    arrivalTime: last.arrival,
    duration: typeof j.duration === 'number' ? j.duration : 0,
    transfers: typeof j.transfers === 'number' ? j.transfers : Math.max(0, railLegs.length - 1),
    legs: railLegs,
    source: 'db',
  };
}

export async function searchStations(query: string): Promise<{ results: RailStation[] }> {
  const q = (query || '').trim();
  if (q.length < 2) return { results: [] };
  if (q.length > 200) {
    const err = new Error('Query too long') as Error & { status: number };
    err.status = 400;
    throw err;
  }

  const key = `stations:${q.toLowerCase()}`;
  const cached = cacheGet(key);
  if (cached) return cached as { results: RailStation[] };

  const params = new URLSearchParams({ query: q, results: '8', fuzzy: 'true' });
  const raw = await upstream('/locations', params) as DbLocation[] | null;
  const results: RailStation[] = (Array.isArray(raw) ? raw : []).flatMap((l) => {
    if (!l.id || !l.name) return [];
    const lat = l.location?.latitude;
    const lng = l.location?.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number') return [];
    return [{ id: l.id, name: l.name, lat, lng }];
  });

  const out = { results };
  cacheSet(key, out);
  return out;
}

export async function searchJourneys(params: {
  from: string;
  to: string;
  date: string;
  time?: string;
}): Promise<{ results: RailJourneyResult[]; hint?: string }> {
  parseDate(params.date);
  if (!params.from.trim() || !params.to.trim()) {
    const err = new Error('Missing station') as Error & { status: number };
    err.status = 400;
    throw err;
  }

  const key = `journeys:${params.from}:${params.to}:${params.date}:${params.time || ''}`;
  const cached = cacheGet(key);
  if (cached) return cached as { results: RailJourneyResult[]; hint?: string };

  const departure = buildDepartureIso(params.date, params.time);
  const qs = new URLSearchParams({
    from: params.from.trim(),
    to: params.to.trim(),
    departure,
    results: '8',
    stopovers: 'true',
  });
  const raw = await upstream('/journeys', qs) as { journeys?: DbJourney[] } | null;
  const results = (raw?.journeys || []).flatMap(j => {
    const mapped = mapJourney(j);
    return mapped ? [mapped] : [];
  });

  const out = {
    results,
    hint: results.length === 0 ? 'rail.noScheduleData' : undefined,
  };
  cacheSet(key, out);
  return out;
}

export async function lookupTrain(params: {
  trainNumber: string;
  station: string;
  date: string;
  time?: string;
}): Promise<{ results: RailJourneyResult[]; hint?: string }> {
  const trainNumber = (params.trainNumber || '').trim();
  if (!trainNumber || trainNumber.length > 32) {
    const err = new Error('Invalid train number') as Error & { status: number };
    err.status = 400;
    throw err;
  }
  parseDate(params.date);
  if (!params.station.trim()) {
    const err = new Error('Missing station') as Error & { status: number };
    err.status = 400;
    throw err;
  }

  const key = `lookup:${trainNumber}:${params.station}:${params.date}:${params.time || ''}`;
  const cached = cacheGet(key);
  if (cached) return cached as { results: RailJourneyResult[]; hint?: string };

  const departure = buildDepartureIso(params.date, params.time);
  const qs = new URLSearchParams({
    id: params.station.trim(),
    departure,
    duration: '720',
  });
  const raw = await upstream('/departures', qs) as DbDeparture[] | null;
  const needle = trainNumber.toUpperCase();
  const hits = (Array.isArray(raw) ? raw : []).filter(d => {
    const name = (d.line?.name || '').toUpperCase();
    return name.includes(needle) || name.replace(/\s+/g, '').includes(needle.replace(/\s+/g, ''));
  });

  const results: RailJourneyResult[] = hits.flatMap((d) => {
    const from = locPoint(d.stop);
    const to = locPoint(d.destination);
    const depTime = d.when || d.plannedWhen;
    if (!from || !to || !depTime) return [];
    return [{
      trainNumber: d.line?.name || trainNumber,
      from,
      to,
      departureTime: depTime,
      arrivalTime: depTime,
      duration: 0,
      transfers: 0,
      legs: [{
        trainNumber: d.line?.name || trainNumber,
        from,
        to,
        departure: depTime,
        arrival: depTime,
        platform: d.platform || null,
      }],
      source: 'db' as const,
    }];
  });

  const out = {
    results,
    hint: results.length === 0 ? 'rail.noScheduleData' : undefined,
  };
  cacheSet(key, out);
  return out;
}
