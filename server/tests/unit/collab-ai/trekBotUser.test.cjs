/**
 * Runnable with: node --test tests/unit/collab-ai/trekBotUser.test.cjs
 * Self-contained: no typescript / better-sqlite3 deps — mirrors ensureTrekBotUserId.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const TREK_BOT_USERNAME = 'trek-bot';
const TREK_BOT_EMAIL = 'trek-bot@system.local';

/** Minimal in-memory stand-in for better-sqlite3 used by ensureTrekBotUserId. */
function createFakeDb(seedRows = []) {
  let nextId = 1;
  const users = seedRows.map((r) => ({ ...r, id: r.id ?? nextId++ }));
  for (const r of users) nextId = Math.max(nextId, r.id + 1);

  return {
    prepare(sql) {
      if (sql.startsWith('SELECT id FROM users WHERE username')) {
        return {
          get(username) {
            const row = users.find((u) => u.username === username);
            return row ? { id: row.id } : undefined;
          },
        };
      }
      if (sql.startsWith('INSERT INTO users')) {
        return {
          run(username, email) {
            if (users.some((u) => u.username === username || u.email === email)) {
              throw new Error('UNIQUE constraint failed: users.username');
            }
            const id = nextId++;
            users.push({
              id,
              username,
              email,
              password_hash: '',
              role: 'viewer',
              display_name: 'Trek',
            });
            return { lastInsertRowid: id };
          },
        };
      }
      throw new Error(`unexpected sql: ${sql}`);
    },
    _users: users,
    deleteByUsername(username) {
      const i = users.findIndex((u) => u.username === username);
      if (i >= 0) users.splice(i, 1);
    },
  };
}

/** Copy of ensureTrekBotUserId — keep in sync with src/services/trekBotUser.ts */
function ensureTrekBotUserId(database) {
  const select = database.prepare('SELECT id FROM users WHERE username = ?');
  let row = select.get(TREK_BOT_USERNAME);
  if (row) return row.id;

  try {
    database.prepare(
      "INSERT INTO users (username, email, password_hash, role, display_name) VALUES (?, ?, '', 'viewer', 'Trek')",
    ).run(TREK_BOT_USERNAME, TREK_BOT_EMAIL);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('UNIQUE') && !msg.includes('unique')) throw err;
  }

  row = select.get(TREK_BOT_USERNAME);
  if (!row) throw new Error('trek-bot user not found');
  return row.id;
}

describe('ensureTrekBotUserId', () => {
  it('source file exports match constants used here', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../../../src/services/trekBotUser.ts'),
      'utf8',
    );
    assert.match(src, /export const TREK_BOT_USERNAME = 'trek-bot'/);
    assert.match(src, /export const TREK_BOT_EMAIL = 'trek-bot@system\.local'/);
    assert.match(src, /export function ensureTrekBotUserId/);
    assert.match(src, /INSERT INTO users \(username, email, password_hash, role, display_name\)/);
  });

  it('creates trek-bot when missing and returns its id', () => {
    const db = createFakeDb();
    assert.equal(db._users.length, 0);

    const id = ensureTrekBotUserId(db);
    assert.equal(typeof id, 'number');
    assert.ok(id > 0);
    assert.equal(db._users.length, 1);
    assert.equal(db._users[0].username, TREK_BOT_USERNAME);
    assert.equal(db._users[0].email, TREK_BOT_EMAIL);
    assert.equal(db._users[0].role, 'viewer');
    assert.equal(db._users[0].display_name, 'Trek');
  });

  it('returns existing id without duplicating', () => {
    const db = createFakeDb([
      {
        id: 7,
        username: TREK_BOT_USERNAME,
        email: TREK_BOT_EMAIL,
        password_hash: '',
        role: 'viewer',
        display_name: 'Trek',
      },
    ]);
    const id = ensureTrekBotUserId(db);
    assert.equal(id, 7);
    assert.equal(db._users.length, 1);
  });

  it('recreates after delete', () => {
    const db = createFakeDb();
    const first = ensureTrekBotUserId(db);
    db.deleteByUsername(TREK_BOT_USERNAME);
    assert.equal(db._users.length, 0);

    const second = ensureTrekBotUserId(db);
    assert.ok(second > 0);
    assert.notEqual(second, first);
    assert.equal(db._users[0].username, TREK_BOT_USERNAME);
  });

  it('survives UNIQUE race by re-selecting', () => {
    const db = createFakeDb();
    const origPrepare = db.prepare.bind(db);
    let insertCalls = 0;
    db.prepare = (sql) => {
      const stmt = origPrepare(sql);
      if (sql.startsWith('INSERT INTO users')) {
        return {
          run(...args) {
            insertCalls += 1;
            if (insertCalls === 1) {
              // Simulate concurrent insert winning the race.
              db._users.push({
                id: 99,
                username: TREK_BOT_USERNAME,
                email: TREK_BOT_EMAIL,
                password_hash: '',
                role: 'viewer',
                display_name: 'Trek',
              });
              throw new Error('UNIQUE constraint failed: users.username');
            }
            return stmt.run(...args);
          },
        };
      }
      return stmt;
    };

    const id = ensureTrekBotUserId(db);
    assert.equal(id, 99);
  });
});
