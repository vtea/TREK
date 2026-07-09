/**
 * Collab AI system user helpers.
 * Kept dependency-light so unit tests can exercise ensure-on-demand without Nest/DB init.
 */

export const TREK_BOT_USERNAME = 'trek-bot';
export const TREK_BOT_EMAIL = 'trek-bot@system.local';

/** Minimal better-sqlite3-compatible surface used by ensureTrekBotUserId. */
export interface TrekBotDb {
  prepare(sql: string): {
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): unknown;
  };
}

/**
 * Ensure the trek-bot system user exists and return its id.
 * Migration inserts it once; this recreates the row if it was deleted/restored away.
 */
export function ensureTrekBotUserId(database: TrekBotDb): number {
  const select = database.prepare('SELECT id FROM users WHERE username = ?');
  let row = select.get(TREK_BOT_USERNAME) as { id: number } | undefined;
  if (row) return row.id;

  try {
    database.prepare(
      "INSERT INTO users (username, email, password_hash, role, display_name) VALUES (?, ?, '', 'viewer', 'Trek')",
    ).run(TREK_BOT_USERNAME, TREK_BOT_EMAIL);
  } catch (err: unknown) {
    // Concurrent insert or leftover unique conflict — fall through to re-select.
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('UNIQUE') && !msg.includes('unique')) throw err;
  }

  row = select.get(TREK_BOT_USERNAME) as { id: number } | undefined;
  if (!row) throw new Error('trek-bot user not found');
  return row.id;
}
