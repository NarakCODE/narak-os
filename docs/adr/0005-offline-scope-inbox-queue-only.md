# ADR-0005: Offline Scope — Read Cache + Inbox Quick-Add Queue Only

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
PRD `FR-NOT-5` referenced an `Offline — queued` auto-save state for BlockNote notes, whereas Section 10 scoped offline writes strictly to a quick-add retry queue. Queuing rich-text BlockNote JSON and arbitrary task mutations offline introduces multi-field conflict resolution complexity inappropriate for v1.0.

## Decision
- Persist the last-known TanStack Query cache in `IndexedDB` so opening the PWA offline still renders recent data.
- Queue **only quick-add Inbox captures** (`POST /api/inbox`) in an offline retry queue (client-generated UUIDv7 guarantees idempotency).
- Notes and Tasks display an explicit offline read-only warning when disconnected instead of silently queuing edits.

## Consequences
- Zero silent overwrite bugs across BlockNote rich text or task status transitions.
- Supersedes the `Offline — queued` note-editor indicator from PRD draft `FR-NOT-5`.
- Revisit full offline mutations only if moving to Rocicorp Zero (`zero-cache`) in v2.0.
