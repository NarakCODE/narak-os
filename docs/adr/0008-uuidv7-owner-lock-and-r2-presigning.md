# ADR-0008: UUIDv7 Primary Keys, OWNER_EMAIL Lock, and aws4fetch

- **Status**: Accepted (single-owner lock superseded by [ADR-0009](0009-multi-workspace-tenancy.md))
- **Date**: 2026-12-19

## Context
Primary keys must be client-generated and time-ordered for optimistic UI and future Rocicorp Zero compatibility. Owner lock must prevent unauthorized GitHub accounts from creating user rows. R2 presigning must stay lightweight inside Cloudflare Workers Free (10 ms CPU cap).

## Decision
- **Primary keys**: Client/app-generated **UUIDv7** stored as native PostgreSQL `uuid` (16 bytes, RFC 9562 time-ordered, rejects malformed IDs at the DB layer). Better Auth is configured with `advanced.database.generateId: () => uuidv7()` so auth tables share the exact same key format.
- **Owner lock**: Better Auth rejects user creation in `databaseHooks.user.create.before` unless `emailVerified === true` and `email.toLowerCase() === env.OWNER_EMAIL.toLowerCase()`.
- **Trash retention**: Soft-deleted records (`deleted_at IS NOT NULL`) remain recoverable for 30 days via a manual purge action in Settings (no polling cron jobs hitting Neon Free compute).
- **R2 presigning**: Use **`aws4fetch`** (WebCrypto-native, minimal bundle) instead of `@aws-sdk/client-s3`.

## Consequences
- Consistent `uuid` foreign keys across domain and auth tables; still compatible with Rocicorp Zero string IDs.
- Hard fail-closed single-owner lockdown even if the Worker URL is discovered publicly.
- Low CPU/bundle footprint on Cloudflare Workers Free; zero background DB wake-ups for trash cleanup.
