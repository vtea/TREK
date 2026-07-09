import { z } from 'zod';

/** Max trip span for AI planning (matches MCP cap). */
export const MAX_TRAVEL_PLAN_DAYS = 90;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeHm = z.string().regex(/^\d{2}:\d{2}$/);

export const trekPlanItemCategorySchema = z.enum([
  'sightseeing',
  'food',
  'transport',
  'shopping',
  'other',
]);

export const trekPlanItemSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  category: trekPlanItemCategorySchema,
  start_time: timeHm.optional(),
  end_time: timeHm.optional(),
  price: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  assignment_notes: z.string().optional(),
});
export type TrekPlanItem = z.infer<typeof trekPlanItemSchema>;

export const trekPlanDaySchema = z.object({
  date: isoDate,
  title: z.string().optional(),
  items: z.array(trekPlanItemSchema).default([]),
});
export type TrekPlanDay = z.infer<typeof trekPlanDaySchema>;

export const trekPlanTripSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  start_date: isoDate,
  end_date: isoDate,
  currency: z.string().length(3).optional(),
});
export type TrekPlanTrip = z.infer<typeof trekPlanTripSchema>;

export const trekPlanAccommodationSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  start_date: isoDate,
  end_date: isoDate,
  check_in: timeHm.optional(),
  check_out: timeHm.optional(),
  price: z.number().nonnegative().optional(),
  confirmation: z.string().optional(),
});
export type TrekPlanAccommodation = z.infer<typeof trekPlanAccommodationSchema>;

export const trekPlanTransportTypeSchema = z.enum(['flight', 'train', 'other']);
export const trekPlanDataStatusSchema = z.enum(['verified', 'estimated']);

export const trekPlanTransportSchema = z.object({
  type: trekPlanTransportTypeSchema,
  title: z.string().min(1),
  day_date: isoDate,
  end_date: isoDate.optional(),
  departure_time: timeHm.optional(),
  arrival_time: timeHm.optional(),
  airline: z.string().optional(),
  flight_number: z.string().optional(),
  train_number: z.string().optional(),
  from_code: z.string().optional(),
  to_code: z.string().optional(),
  price: z.number().nonnegative().optional(),
  source: z.string().optional(),
  source_note: z.string().optional(),
  data_status: trekPlanDataStatusSchema.optional(),
  details: z.string().optional(),
  confirmation: z.string().optional(),
});
export type TrekPlanTransport = z.infer<typeof trekPlanTransportSchema>;

export const trekPlanReservationSchema = z.object({
  type: z.enum(['restaurant', 'event', 'tour', 'activity', 'other']),
  title: z.string().min(1),
  day_date: isoDate,
  time: timeHm.optional(),
  notes: z.string().optional(),
});
export type TrekPlanReservation = z.infer<typeof trekPlanReservationSchema>;

export const trekPlanDayNoteSchema = z.object({
  date: isoDate,
  text: z.string().min(1),
  icon: z.string().optional(),
});
export type TrekPlanDayNote = z.infer<typeof trekPlanDayNoteSchema>;

export const trekPlanPackingSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional(),
});
export type TrekPlanPacking = z.infer<typeof trekPlanPackingSchema>;

export const trekPlanBudgetSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional(),
  amount: z.number(),
});
export type TrekPlanBudget = z.infer<typeof trekPlanBudgetSchema>;

export const trekPlanEmergencyPhoneSchema = z.object({
  label: z.string().min(1),
  number: z.string().min(1),
});
export type TrekPlanEmergencyPhone = z.infer<typeof trekPlanEmergencyPhoneSchema>;

export const trekPlanSchema = z.object({
  trip: trekPlanTripSchema,
  days: z.array(trekPlanDaySchema).min(1),
  accommodations: z.array(trekPlanAccommodationSchema).optional(),
  transport: z.array(trekPlanTransportSchema).optional(),
  reservations: z.array(trekPlanReservationSchema).optional(),
  day_notes: z.array(trekPlanDayNoteSchema).optional(),
  tips: z.array(z.string()).optional(),
  packing: z.array(trekPlanPackingSchema).optional(),
  budget: z.array(trekPlanBudgetSchema).optional(),
  emergency_phones: z.array(trekPlanEmergencyPhoneSchema).optional(),
});
export type TrekPlan = z.infer<typeof trekPlanSchema>;

function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Calendar day count inclusive between start and end (UTC). */
export function trekPlanDayCount(start: string, end: string): number {
  const ms = parseIsoDate(end).getTime() - parseIsoDate(start).getTime();
  return Math.floor(ms / 86_400_000) + 1;
}

/** Business validation beyond Zod shape. Returns i18n error key or null. */
export function validateTrekPlanBusinessRules(plan: TrekPlan): string | null {
  const { start_date, end_date } = plan.trip;
  if (parseIsoDate(end_date) < parseIsoDate(start_date)) {
    return 'travelPlan.error.endBeforeStart';
  }
  const expected = trekPlanDayCount(start_date, end_date);
  if (expected > MAX_TRAVEL_PLAN_DAYS) {
    return 'travelPlan.error.tooManyDays';
  }
  if (plan.days.length !== expected) {
    return 'travelPlan.error.dayCountMismatch';
  }
  const seen = new Set<string>();
  for (const day of plan.days) {
    if (day.date < start_date || day.date > end_date) {
      return 'travelPlan.error.dayOutOfRange';
    }
    if (seen.has(day.date)) return 'travelPlan.error.duplicateDay';
    seen.add(day.date);
  }
  return null;
}
