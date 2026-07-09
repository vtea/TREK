import type { ZodError } from 'zod';
import type { TrekPlan } from './trek-plan.schema';

export interface TrekPlanValidationIssue {
  path: string;
  message: string;
  hint?: string;
}

const FIELD_HINTS: Record<string, string> = {
  start_time: 'Use 24h HH:MM e.g. "09:00"',
  end_time: 'Use 24h HH:MM e.g. "11:30"',
  date: 'Use YYYY-MM-DD within trip start_date..end_date',
  currency: 'ISO 4217 three letters e.g. CNY',
  address: 'Every item and accommodation needs a searchable address',
  category: 'One of: sightseeing, food, transport, shopping, other',
};

export function formatTrekPlanValidationError(error: ZodError): {
  error: string;
  issues: TrekPlanValidationIssue[];
} {
  const issues: TrekPlanValidationIssue[] = error.issues.map(iss => {
    const leaf = String(iss.path[iss.path.length - 1] ?? '');
    const path = iss.path.join('.');
    let hint = FIELD_HINTS[leaf];
    if (path.includes('items') && iss.message.includes('address')) {
      hint = 'Hotels belong in accommodations[], not items[] with "待定"';
    }
    if (path.includes('days') && iss.message.includes('Array')) {
      hint = 'days.length must equal inclusive days from start_date to end_date';
    }
    return { path, message: iss.message, hint };
  });
  return {
    error: 'travelPlan.validationFailed',
    issues,
  };
}

export function formatBusinessRuleError(key: string): TrekPlanValidationIssue[] {
  const hints: Record<string, string> = {
    'travelPlan.error.dayCountMismatch': 'Ensure one days[] entry per calendar day in range',
    'travelPlan.error.dayOutOfRange': 'Each days[].date must be within start_date and end_date',
    'travelPlan.error.tooManyDays': 'Maximum trip length is 90 days',
  };
  return [{ path: 'plan', message: key, hint: hints[key] }];
}

/** Pre-confirm checklist for UI. */
export function trekPlanReadinessCheck(plan: TrekPlan): {
  transport: boolean;
  transportQuality: 'verified' | 'estimated' | 'missing';
  accommodation: boolean;
  budget: boolean;
  dayNotes: boolean;
} {
  const transports = plan.transport ?? [];
  const transport = transports.length > 0;
  let transportQuality: 'verified' | 'estimated' | 'missing' = 'missing';
  if (transport) {
    const hasVerified = transports.some(t => t.data_status === 'verified');
    transportQuality = hasVerified ? 'verified' : 'estimated';
  }
  const accommodation = (plan.accommodations?.length ?? 0) > 0
    && !plan.accommodations!.some(a => /待定|TBD/i.test(a.name));
  const budget = (plan.budget?.length ?? 0) > 0;
  const dayNotes = (plan.day_notes?.length ?? 0) > 0 || (plan.tips?.length ?? 0) > 0;
  return { transport, transportQuality, accommodation, budget, dayNotes };
}

export function trekPlanFillGapsPrompt(missing: string[]): string {
  return `Please complete the missing parts of the travel plan: ${missing.join(', ')}. Use update_travel_plan with the full plan JSON; do not ask clarifying questions.`;
}
