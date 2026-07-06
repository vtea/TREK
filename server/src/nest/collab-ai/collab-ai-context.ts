import { getTripSummary } from '../../services/tripService';

/** Compact trip context for the Collab AI system prompt. */
export function buildTripContext(tripId: number): string {
  const summary = getTripSummary(tripId);
  if (!summary) return 'Trip not found.';

  const { trip, members, days, accommodations, budget, packing, reservations, collab_notes } = summary;
  const lines: string[] = [
    `Trip: ${trip.title || 'Untitled'}`,
    trip.start_date ? `Dates: ${trip.start_date} → ${trip.end_date || 'TBD'}` : '',
    trip.destination ? `Destination: ${trip.destination}` : '',
    `Currency: ${trip.currency || 'USD'}`,
    '',
    'Members:',
    `- Owner: ${members.owner.username}`,
    ...members.collaborators.map(m => `- ${m.username} (${m.role || 'member'})`),
    '',
    `Days (${days.length}):`,
  ];

  for (const day of days.slice(0, 14)) {
    const assignments = (day as { assignments?: { place_name?: string; assignment_time?: string }[] }).assignments || [];
    const items = assignments.map(a => a.place_name || 'Place').join(', ') || '(empty)';
    lines.push(`- Day ${(day as { day_number?: number }).day_number}: ${(day as { date?: string }).date || ''} — ${items}`);
  }
  if (days.length > 14) lines.push(`- … and ${days.length - 14} more days`);

  if (accommodations.length) {
    lines.push('', `Accommodations (${accommodations.length}):`);
    for (const a of accommodations.slice(0, 8)) {
      lines.push(`- ${(a as { name?: string }).name || 'Stay'}`);
    }
  }

  lines.push('', `Budget total: ${budget.total} ${budget.currency}`, `Packing: ${packing.checked}/${packing.total} checked`);
  if (reservations.length) lines.push(`Reservations: ${reservations.length}`);
  if (collab_notes.length) lines.push(`Collab notes: ${collab_notes.length}`);

  return lines.filter(Boolean).join('\n');
}

export const COLLAB_AI_SYSTEM_PROMPT = `You are Trek, an AI travel assistant embedded in a trip planning app's group chat.
You help the travel group plan their trip using the provided trip context.
Answer concisely in the user's language. Use markdown for lists and emphasis when helpful.
When the user asks you to modify the trip (add places, notes, polls, todos), use the available tools.
Confirm what you did after executing a tool. If you cannot perform an action, explain why.
Do not invent data not present in the context — ask clarifying questions when needed.`;
