# @trek/shared

Single source of truth for TREK's API contracts, expressed as [Zod](https://zod.dev) schemas
and consumed by **both** the server (request validation + inferred DTO types) and the client
(typed requests/responses).

This package is part of the incremental NestJS + React 19 migration
(see the "Brownfield Rewrite" board). It is intentionally **dormant** until modules start
importing it — adding it changes nothing for users.

## Rules

- **One folder per domain**: `src/<domain>/<domain>.schema.ts` (+ `.spec.ts`).
- Domain-agnostic building blocks live in `src/common/`.
- A route is only considered **migrated** once its contract lives here.
- Schemas are the source of truth; server DTOs and client types are *inferred* from them
  (`z.infer<typeof schema>`), never hand-duplicated.

## Consumption (dev)

Both apps resolve `@trek/shared` to this package's TypeScript source:

- **Server** (`tsx`): via `paths` in `server/tsconfig.json`.
- **Client** (`vite`): via `resolve.alias` in `client/vite.config.ts` (+ `paths` for the type-checker).

> Production packaging (Docker / workspace wiring) is introduced in card **F2**, when the
> server first depends on this package at runtime. Until then prod builds are untouched.

## Not yet here

The canonical **error envelope** is finalised in card **F5** (it must match TREK's current
Express error responses byte-for-byte), so it is deliberately not invented in F1.

## i18n (UI strings & API errors)

All user-visible strings live in `src/i18n/{locale}/{domain}.ts`. English (`en/`) is the
source of truth; every other locale must expose the **same keys** (see `npm run i18n:parity:strict`).

### API error keys

- The server returns `{ error: 'domain.key' }` — never a full English sentence (except
  passthrough messages from third-party APIs such as Google Places).
- The client resolves these via `getTranslatedApiErrorMessage(t, err, 'domain.fallbackKey')`
  in [`client/src/utils/apiError.ts`](../client/src/utils/apiError.ts).
- Password policy and auth flows use the `auth.*` domain (e.g. `auth.passwordWeak`).

### Adding a new key

1. Add the English string to `src/i18n/en/{domain}.ts`.
2. Copy the key to every other locale directory (same file name). Use English as a placeholder
   if no translation is available yet; `zh/` should be translated for Chinese UI.
3. Register new domain files in each locale's `index.ts`.
4. Run `npm run i18n:parity:strict` before committing.

