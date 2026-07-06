import { getAppUrl } from './notifications';
import { buildUserAgent } from './mapsService';
import { findByIata, findByIcao, type Airport } from './airportService';

/**
 * Flight lookup/search via OpenSky Network — free, no API key. Proxied through
 * TREK so the browser never talks to OpenSky directly (rate limits + UA).
 * Self-hosters can point AVIATION_API_URL at another compatible endpoint.
 *
 * Limitations (surfaced to the client): no commercial schedules; historical
 * flights are batch-updated nightly; future dates usually return nothing.
 */

const AVIATION_API_BASE = (process.env.AVIATION_API_URL || 'https://opensky-network.org/api').replace(/\/+$/, '');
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

export interface AviationEndpoint {
  iata: string;
  name: string;
  lat: number;
  lng: number;
  tz: string;
}

export interface AviationResult {
  callsign: string;
  airline: string | null;
  flightNumber: string;
  from: AviationEndpoint;
  to: AviationEndpoint;
  departureTime: string | null;
  arrivalTime: string | null;
  source: 'opensky';
  confidence: 'confirmed' | 'route_only';
}

interface OpenSkyFlight {
  icao24?: string;
  firstSeen?: number;
  lastSeen?: number;
  estDepartureAirport?: string | null;
  estArrivalAirport?: string | null;
  departureAirport?: string | null;
  arrivalAirport?: string | null;
  callsign?: string | null;
}

interface OpenSkyRoute {
  callsign?: string;
  route?: string[];
  estDepartureAirport?: string | null;
  estArrivalAirport?: string | null;
}

function airportEndpoint(a: Airport): AviationEndpoint {
  return { iata: a.iata, name: a.city ? `${a.city} (${a.iata})` : a.name, lat: a.lat, lng: a.lng, tz: a.tz };
}

function icaoToEndpoint(icao: string | null | undefined): AviationEndpoint | null {
  if (!icao) return null;
  const a = findByIcao(icao) ?? findByIata(icao.slice(0, 3));
  return a ? airportEndpoint(a) : null;
}

function aviationError(key: string, status = 400): never {
  const err = new Error(key) as Error & { status: number };
  err.status = status;
  throw err;
}

/** Normalize user input like "LH 123" → "LH123". */
export function normalizeCallsign(input: string): string {
  const s = (input || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s || s.length > 8) aviationError('aviation.invalidFlightNumber');
  if (!/^[A-Z0-9]+$/.test(s)) aviationError('aviation.invalidFlightNumber');
  return s;
}

function callsignMatches(a: string | null | undefined, b: string): boolean {
  if (!a) return false;
  return a.trim().toUpperCase().replace(/\s+/g, '') === b;
}

function inferAirline(callsign: string): string | null {
  const m = callsign.match(/^([A-Z]{2,3})/);
  return m ? m[1] : null;
}

function parseDate(date: string): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m) aviationError('aviation.invalidDate');
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

function parseTime(time?: string): { h: number; min: number } {
  if (!time) return { h: 9, min: 0 };
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m) aviationError('aviation.invalidTime');
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) aviationError('aviation.invalidTime');
  return { h, min };
}

async function upstream(path: string, params?: URLSearchParams): Promise<unknown> {
  const qs = params?.toString();
  const url = qs ? `${AVIATION_API_BASE}${path}?${qs}` : `${AVIATION_API_BASE}${path}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) aviationError('aviation.providerError', res.status === 429 ? 429 : 502);
  return res.json();
}

async function fetchRoutes(callsign: string): Promise<{ depIcao: string | null; arrIcao: string | null }> {
  const key = `routes:${callsign}`;
  const cached = cacheGet(key);
  if (cached) return cached as { depIcao: string | null; arrIcao: string | null };

  const raw = await upstream('/routes', new URLSearchParams({ callsign })) as OpenSkyRoute[] | null;
  let depIcao: string | null = null;
  let arrIcao: string | null = null;
  if (Array.isArray(raw) && raw.length > 0) {
    const r = raw[0];
    if (Array.isArray(r.route) && r.route.length >= 2) {
      depIcao = r.route[0] || null;
      arrIcao = r.route[r.route.length - 1] || null;
    } else {
      depIcao = r.estDepartureAirport ?? null;
      arrIcao = r.estArrivalAirport ?? null;
    }
  }
  const out = { depIcao, arrIcao };
  cacheSet(key, out);
  return out;
}

async function fetchDepartures(icao: string, begin: number, end: number): Promise<OpenSkyFlight[]> {
  const params = new URLSearchParams({
    airport: icao.toUpperCase(),
    begin: String(begin),
    end: String(end),
  });
  const raw = await upstream('/flights/departure', params);
  return Array.isArray(raw) ? raw as OpenSkyFlight[] : [];
}

function flightToResult(f: OpenSkyFlight, callsign: string, confidence: 'confirmed' | 'route_only'): AviationResult | null {
  const depIcao = f.estDepartureAirport || f.departureAirport;
  const arrIcao = f.estArrivalAirport || f.arrivalAirport;
  const from = icaoToEndpoint(depIcao);
  const to = icaoToEndpoint(arrIcao);
  if (!from || !to) return null;
  return {
    callsign,
    airline: inferAirline(callsign),
    flightNumber: callsign,
    from,
    to,
    departureTime: f.firstSeen ? new Date(f.firstSeen * 1000).toISOString() : null,
    arrivalTime: f.lastSeen ? new Date(f.lastSeen * 1000).toISOString() : null,
    source: 'opensky',
    confidence,
  };
}

function routeOnlyResult(callsign: string, depIcao: string | null, arrIcao: string | null): AviationResult | null {
  const from = icaoToEndpoint(depIcao);
  const to = icaoToEndpoint(arrIcao);
  if (!from || !to) return null;
  return {
    callsign,
    airline: inferAirline(callsign),
    flightNumber: callsign,
    from,
    to,
    departureTime: null,
    arrivalTime: null,
    source: 'opensky',
    confidence: 'route_only',
  };
}

function localDateTimeToUnix(date: string, h: number, min: number, tz: string): number {
  const iso = `${date}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`;
  const naive = Date.parse(`${iso}Z`);
  const inTz = new Date(new Date(naive).toLocaleString('en-US', { timeZone: tz })).getTime();
  const inUtc = new Date(new Date(naive).toLocaleString('en-US', { timeZone: 'UTC' })).getTime();
  return Math.floor((naive - (inTz - inUtc)) / 1000);
}

/** Scan a local day at an airport in 2-hour OpenSky windows (morning/midday/evening). */
async function scanDayForCallsign(depIcao: string, date: string, callsign: string): Promise<OpenSkyFlight | null> {
  const airport = findByIcao(depIcao);
  const tz = airport?.tz || 'UTC';
  const windows = [
    { h: 6, min: 0 }, { h: 10, min: 0 }, { h: 14, min: 0 }, { h: 18, min: 0 },
  ];
  for (const w of windows) {
    const begin = localDateTimeToUnix(date, w.h, w.min, tz);
    const end = begin + 2 * 3600;
    const flights = await fetchDepartures(depIcao, begin, end);
    const hit = flights.find(f => callsignMatches(f.callsign, callsign));
    if (hit) return hit;
  }
  return null;
}

export async function lookupFlight(callsignInput: string, date: string): Promise<{ results: AviationResult[]; hint?: string }> {
  const callsign = normalizeCallsign(callsignInput);
  parseDate(date);

  const key = `lookup:${callsign}:${date}`;
  const cached = cacheGet(key);
  if (cached) return cached as { results: AviationResult[]; hint?: string };

  const { depIcao, arrIcao } = await fetchRoutes(callsign);
  const results: AviationResult[] = [];

  if (depIcao) {
    const flight = await scanDayForCallsign(depIcao, date, callsign);
    if (flight) {
      const mapped = flightToResult(flight, callsign, 'confirmed');
      if (mapped) results.push(mapped);
    }
  }

  if (results.length === 0 && depIcao && arrIcao) {
    const route = routeOnlyResult(callsign, depIcao, arrIcao);
    if (route) results.push(route);
  }

  const out = {
    results,
    hint: results.length === 0 ? 'aviation.noScheduleData' : undefined,
  };
  cacheSet(key, out);
  return out;
}

export async function searchFlights(params: {
  from: string;
  to: string;
  date: string;
  time?: string;
}): Promise<{ results: AviationResult[]; hint?: string }> {
  const fromAp = findByIata(params.from.trim());
  const toAp = findByIata(params.to.trim());
  if (!fromAp?.icao || !toAp?.icao) aviationError('aviation.unknownAirport');
  const { h, min } = parseTime(params.time);
  parseDate(params.date);

  const key = `search:${fromAp.iata}:${toAp.iata}:${params.date}:${h}:${min}`;
  const cached = cacheGet(key);
  if (cached) return cached as { results: AviationResult[]; hint?: string };

  const begin = localDateTimeToUnix(params.date, h, min, fromAp.tz);
  const end = begin + 2 * 3600;

  const flights = await fetchDepartures(fromAp.icao, begin, end);
  const results: AviationResult[] = [];
  const destIcao = toAp.icao!.toUpperCase();
  for (const f of flights) {
    const arrIcao = (f.estArrivalAirport || f.arrivalAirport || '').toUpperCase();
    if (arrIcao !== destIcao) continue;
    const cs = (f.callsign || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cs) continue;
    const mapped = flightToResult(f, cs, 'confirmed');
    if (mapped) results.push(mapped);
  }

  const out = {
    results,
    hint: results.length === 0 ? 'aviation.noScheduleData' : undefined,
  };
  cacheSet(key, out);
  return out;
}
