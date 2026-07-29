import { db } from '../db/database';
import { broadcast } from '../websocket';
import { isAddonEnabled } from './adminService';
import { ADDON_IDS } from '../addons';
import { createTrip, getTrip, listTrips, deleteTrip } from './tripService';
import { listCategories } from './categoryService';
import { createPlace } from './placeService';
import { createAssignment, updateTime } from './assignmentService';
import { createAccommodation, updateDay } from './dayService';
import { createNote as createDayNote } from './dayNoteService';
import { createNote as createCollabNote } from './collabService';
import { createBudgetItem } from './budgetService';
import { bulkImport as bulkImportPacking } from './packingService';
import {
  createReservation,
  getReservation,
  updateReservation,
} from './reservationService';
import { linkBudgetItemToReservation } from './budgetService';
import { searchPlaces } from './mapsService';
import { getUserSettings } from './settingsService';
import { safeBroadcast } from '../mcp/tools/_shared';
import {
  pickBestGeocodeHit,
  validateTrekPlanBusinessRules,
  type TrekPlan,
  type TrekPlanItem,
} from '@trek/shared';
import {
  buildTransportEndpoints,
  buildTransportNotes,
  resolveEndpointCoords,
} from './transportImportHelpers';
import { findByIata } from './airportService';

function resolveDayId(tripId: string, iso: string | null | undefined): number | null {
  if (!iso) return null;
  const date = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const exact = db.prepare('SELECT id FROM days WHERE trip_id = ? AND date = ? LIMIT 1').get(tripId, date) as { id: number } | undefined;
  if (exact) return exact.id;
  const nearest = db.prepare(
    'SELECT id FROM days WHERE trip_id = ? ORDER BY ABS(JULIANDAY(date) - JULIANDAY(?)) ASC, date ASC LIMIT 1',
  ).get(tripId, date) as { id: number } | undefined;
  return nearest?.id ?? null;
}

const CATEGORY_MAP: Record<string, string[]> = {
  sightseeing: ['Sightseeing', 'Attraction', 'Museum', 'Landmark'],
  food: ['Restaurant', 'Food', 'Cafe'],
  transport: ['Transport', 'Transit'],
  shopping: ['Shopping'],
  other: ['Other', 'Activity'],
};

function mapCategoryId(
  yamlCategory: string,
  categories: { id: number; name: string }[],
): number | undefined {
  const prefs = CATEGORY_MAP[yamlCategory] || CATEGORY_MAP.other;
  for (const pref of prefs) {
    const hit = categories.find(c => c.name.toLowerCase() === pref.toLowerCase());
    if (hit) return hit.id;
  }
  const partial = categories.find(c =>
    prefs.some(p => c.name.toLowerCase().includes(p.toLowerCase())),
  );
  return partial?.id;
}

async function searchPoi(userId: number, name: string, address: string) {
  const query = `${name} ${address}`.trim();
  try {
    const result = await searchPlaces(userId, query);
    const places = (result.places ?? []) as {
      name?: string; lat?: number | null; lng?: number | null; address?: string;
      osm_id?: string; google_place_id?: string; google_ftid?: string;
    }[];
    const p = pickBestGeocodeHit(places, name, address);
    if (!p) return null;
    return {
      name: p.name || name,
      lat: p.lat as number,
      lng: p.lng as number,
      address: p.address || address,
      osm_id: p.osm_id,
      google_place_id: p.google_place_id,
      google_ftid: p.google_ftid,
    };
  } catch {
    return null;
  }
}

const poiCache = new Map<string, Awaited<ReturnType<typeof searchPoi>>>();

async function searchPoiDedupe(userId: number, name: string, address: string) {
  const key = `${name.trim().toLowerCase()}|${address.trim().toLowerCase()}`;
  if (poiCache.has(key)) return poiCache.get(key)!;
  const result = await searchPoi(userId, name, address);
  poiCache.set(key, result);
  return result;
}

async function runPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let idx = 0;
  async function worker() {
    for (;;) {
      const i = idx++;
      if (i >= items.length) break;
      await fn(items[i]);
    }
  }
  const workers = Math.min(Math.max(limit, 1), items.length || 1);
  await Promise.all(Array.from({ length: workers }, () => worker()));
}

export function findDuplicateTripTitle(userId: number, title: string): boolean {
  const trips = listTrips(userId, 0) as { title?: string }[];
  return trips.some(t => t.title?.trim().toLowerCase() === title.trim().toLowerCase());
}

export interface TrekPlanImportResult {
  tripId: number;
  trip: unknown;
  warnings: string[];
}

export async function importTrekPlan(
  userId: number,
  plan: TrekPlan,
  reminderDays?: number,
): Promise<TrekPlanImportResult> {
  const bizErr = validateTrekPlanBusinessRules(plan);
  if (bizErr) throw new Error(bizErr);

  poiCache.clear();

  const settings = getUserSettings(userId);
  const currency = plan.trip.currency || (settings.default_currency as string) || 'EUR';
  if (!plan.trip.currency && !settings.default_currency) {
    throw new Error('travelPlan.error.currencyRequired');
  }

  const { trip: created, tripId } = createTrip(
    userId,
    {
      title: plan.trip.title,
      description: plan.trip.description,
      start_date: plan.trip.start_date,
      end_date: plan.trip.end_date,
      currency,
      reminder_days: reminderDays ?? 3,
    },
    90,
  );

  const tripIdStr = String(tripId);
  const warnings: string[] = [];
  const categories = listCategories() as { id: number; name: string }[];

  type DayItemJob = { dayId: number; item: TrekPlanItem };
  const dayItemJobs: DayItemJob[] = [];
  for (const day of plan.days) {
    const dayId = resolveDayId(tripIdStr, day.date);
    if (!dayId) {
      warnings.push(`Day ${day.date}: could not resolve day id`);
      continue;
    }
    if (day.title) {
      const row = db.prepare('SELECT * FROM days WHERE id = ?').get(dayId);
      if (row) updateDay(dayId, row as Parameters<typeof updateDay>[1], { title: day.title });
    }
    for (const item of day.items) {
      dayItemJobs.push({ dayId, item });
    }
  }

  await runPool(dayItemJobs, 4, async ({ dayId, item }) => {
    try {
      await importDayItem(userId, tripId, tripIdStr, dayId, item, currency, categories, warnings);
    } catch (err) {
      warnings.push(`POI "${item.name}": ${err instanceof Error ? err.message : 'failed'}`);
    }
  });

  for (const acc of plan.accommodations ?? []) {
    try {
      await importAccommodation(userId, tripId, tripIdStr, acc, currency, warnings);
    } catch (err) {
      warnings.push(`Accommodation "${acc.name}": ${err instanceof Error ? err.message : 'failed'}`);
    }
  }

  for (const t of plan.transport ?? []) {
    try {
      await importTransport(tripId, tripIdStr, t, currency, warnings);
    } catch (err) {
      warnings.push(`Transport "${t.title}": ${err instanceof Error ? err.message : 'failed'}`);
    }
  }

  for (const r of plan.reservations ?? []) {
    try {
      const dayId = resolveDayId(tripIdStr, r.day_date);
      const { reservation } = createReservation(tripId, {
        title: r.title,
        type: r.type,
        reservation_time: r.time,
        notes: r.notes,
        day_id: dayId ?? undefined,
        status: 'pending',
      });
      const existing = getReservation(reservation.id, tripId);
      if (existing) updateReservation(reservation.id, tripId, { status: 'confirmed' }, existing);
      safeBroadcast(tripId, 'reservation:created', { reservation });
    } catch (err) {
      warnings.push(`Reservation "${r.title}": ${err instanceof Error ? err.message : 'failed'}`);
    }
  }

  for (const note of plan.day_notes ?? []) {
    const dayId = resolveDayId(tripIdStr, note.date);
    if (!dayId) {
      warnings.push(`Day note ${note.date}: day not found`);
      continue;
    }
    createDayNote(dayId, tripIdStr, note.text, undefined, note.icon);
  }

  const collabEnabled = isAddonEnabled(ADDON_IDS.COLLAB);
  const tips = [...(plan.tips ?? [])];
  for (const ph of plan.emergency_phones ?? []) {
    tips.push(`${ph.label}: ${ph.number}`);
  }
  if (tips.length) {
    const content = tips.join('\n');
    if (collabEnabled) {
      createCollabNote(tripId, userId, { title: 'Travel tips', content, category: 'tips' });
    } else {
      const firstDay = resolveDayId(tripIdStr, plan.days[0]?.date);
      if (firstDay) createDayNote(firstDay, tripIdStr, content, undefined, '💡');
      else warnings.push('Tips skipped: collab addon off and no day for fallback');
    }
  }

  if (isAddonEnabled(ADDON_IDS.PACKING) && plan.packing?.length) {
    bulkImportPacking(tripId, plan.packing.map(p => ({ name: p.name, category: p.category || 'Other' })), userId);
  } else if (plan.packing?.length) {
    warnings.push('Packing skipped: addon not enabled');
  }

  if (isAddonEnabled(ADDON_IDS.BUDGET) && plan.budget?.length) {
    for (const b of plan.budget) {
      createBudgetItem(tripId, {
        name: b.name,
        category: b.category || 'Other',
        total_price: b.amount,
        currency,
      });
    }
  } else if (plan.budget?.length) {
    warnings.push('Budget skipped: addon not enabled');
  }

  try {
    broadcast(tripId, 'trip:updated', { trip: getTrip(tripId, userId) });
  } catch { /* ignore */ }

  const expectedPlaces = dayItemJobs.length + (plan.accommodations?.length ?? 0);
  const placeCount = (db.prepare('SELECT COUNT(*) as c FROM places WHERE trip_id = ?').get(tripIdStr) as { c: number }).c;
  if (expectedPlaces > 0 && placeCount === 0) {
    deleteTrip(tripIdStr, userId, 'user');
    throw new Error('travelPlan.error.importFailed');
  }

  return { tripId, trip: getTrip(tripId, userId) ?? created, warnings };
}

async function importDayItem(
  userId: number,
  tripId: number,
  tripIdStr: string,
  dayId: number,
  item: TrekPlanItem,
  currency: string,
  categories: { id: number; name: string }[],
  warnings: string[],
) {
  const poi = await searchPoiDedupe(userId, item.name, item.address);
  if (!poi) {
    warnings.push(`search_place returned no results for "${item.name}" — using plan coordinates only`);
  }
  const category_id = mapCategoryId(item.category, categories);
  const run = db.transaction(() => {
    const place = createPlace(tripIdStr, {
      name: poi?.name ?? item.name,
      lat: poi?.lat,
      lng: poi?.lng,
      address: poi?.address ?? item.address,
      category_id,
      price: item.price,
      currency: item.price != null ? currency : undefined,
      notes: item.notes,
      osm_id: poi?.osm_id,
      google_place_id: poi?.google_place_id,
      google_ftid: poi?.google_ftid,
    });
    const assignment = createAssignment(dayId, place.id, item.assignment_notes ?? null);
    if (item.start_time || item.end_time) {
      updateTime(assignment.id, item.start_time ?? null, item.end_time ?? null);
    }
    return { place, assignment };
  });
  const result = run();
  safeBroadcast(tripId, 'place:created', { place: result.place });
  safeBroadcast(tripId, 'assignment:created', { assignment: result.assignment });
}

async function importAccommodation(
  userId: number,
  tripId: number,
  tripIdStr: string,
  acc: NonNullable<TrekPlan['accommodations']>[number],
  currency: string,
  warnings: string[],
) {
  const startDayId = resolveDayId(tripIdStr, acc.start_date);
  const endDayId = resolveDayId(tripIdStr, acc.end_date);
  if (!startDayId || !endDayId) throw new Error('Invalid accommodation dates');

  const poi = await searchPoiDedupe(userId, acc.name, acc.address);
  if (!poi) warnings.push(`Accommodation search_place empty for "${acc.name}"`);

  const run = db.transaction(() => {
    const place = createPlace(tripIdStr, {
      name: poi?.name ?? acc.name,
      lat: poi?.lat,
      lng: poi?.lng,
      address: poi?.address ?? acc.address,
      price: acc.price,
      currency: acc.price != null ? currency : undefined,
      osm_id: poi?.osm_id,
      google_place_id: poi?.google_place_id,
      google_ftid: poi?.google_ftid,
    });
    const accommodation = createAccommodation(tripId, {
      place_id: place.id,
      start_day_id: startDayId,
      end_day_id: endDayId,
      check_in: acc.check_in,
      check_out: acc.check_out,
      confirmation: acc.confirmation,
    });
    return { place, accommodation };
  });
  const result = run();
  safeBroadcast(tripId, 'place:created', { place: result.place });
  safeBroadcast(tripId, 'accommodation:created', { accommodation: result.accommodation });
}

async function importTransport(
  tripId: number,
  tripIdStr: string,
  t: NonNullable<TrekPlan['transport']>[number],
  currency: string,
  warnings: string[],
) {
  const startDayId = resolveDayId(tripIdStr, t.day_date);
  const endDayId = resolveDayId(tripIdStr, t.end_date || t.day_date);
  const notes = buildTransportNotes(t);
  const needs_review = t.data_status === 'estimated';

  if (t.type === 'other' || (!t.from_code && !t.to_code)) {
    const { reservation } = createReservation(tripId, {
      title: t.title,
      type: 'other',
      reservation_time: t.departure_time,
      reservation_end_time: t.arrival_time,
      notes,
      day_id: startDayId ?? undefined,
      end_day_id: endDayId ?? undefined,
      status: 'pending',
      needs_review,
      confirmation_number: t.confirmation,
    });
    const existing = getReservation(reservation.id, tripId);
    if (existing) updateReservation(reservation.id, tripId, { status: 'confirmed' }, existing);
    safeBroadcast(tripId, 'reservation:created', { reservation });
    return;
  }

  const fromAirport = t.from_code ? findByIata(t.from_code) : null;
  const toAirport = t.to_code ? findByIata(t.to_code) : null;
  const endpoints = buildTransportEndpoints(
    t,
    fromAirport?.name,
    toAirport?.name,
  );
  const resolved = resolveEndpointCoords(endpoints);
  if ('error' in resolved) {
    warnings.push(`Transport endpoints: ${resolved.error} — falling back to reservation`);
    const { reservation } = createReservation(tripId, {
      title: t.title,
      type: 'other',
      notes: [notes, resolved.error].filter(Boolean).join(' '),
      day_id: startDayId ?? undefined,
      status: 'pending',
      needs_review: true,
    });
    const existing = getReservation(reservation.id, tripId);
    if (existing) updateReservation(reservation.id, tripId, { status: 'confirmed' }, existing);
    return;
  }

  const meta: Record<string, string> = {};
  if (t.airline) meta.airline = t.airline;
  if (t.flight_number) meta.flight_number = t.flight_number;
  if (t.train_number) meta.train_number = t.train_number;

  const transportType = t.type === 'train' ? 'train' : 'flight';
  const { reservation } = createReservation(tripId, {
    title: t.title,
    type: transportType,
    reservation_time: t.departure_time,
    reservation_end_time: t.arrival_time,
    notes,
    day_id: startDayId ?? undefined,
    end_day_id: endDayId ?? undefined,
    status: 'pending',
    metadata: Object.keys(meta).length ? meta : undefined,
    endpoints: resolved.endpoints,
    needs_review,
    confirmation_number: t.confirmation,
  });

  if (t.price != null && t.price > 0) {
    linkBudgetItemToReservation(tripId, reservation.id, {
      name: t.title,
      category: transportType,
      total_price: t.price,
    });
  }

  updateReservation(reservation.id, tripId, { status: 'confirmed' }, reservation);
  safeBroadcast(tripId, 'reservation:created', { reservation });
}
