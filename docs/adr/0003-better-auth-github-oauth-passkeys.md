# ADR-0003: Better Auth with GitHub OAuth and Optional Passkeys

- **Status**: Accepted (single-owner lock superseded by [ADR-0009](0009-multi-workspace-tenancy.md))
- **Date**: 2026-12-19

## Context
Cloudflare Workers Free enforces a 10 ms CPU limit per invocation. CPU-bound password hashing (scrypt/bcrypt) risks exceeding that cap, and passkey-only auth with no OAuth provider risks owner lockout if a device is lost.

## Decision
Use **Better Auth** with:
- **GitHub OAuth** as the primary sign-in method (no password hashing CPU spikes; reliable recovery).
- **Optional WebAuthn Passkeys** for fast repeat login on trusted devices.
- Strict single-owner lockdown enforced server-side (details finalized in Round 2).

## Consequences
- Auth routes stay well inside Workers Free CPU limits.
- Public sign-up is closed; unauthorized GitHub accounts are rejected.
- Requires registering a GitHub OAuth App (`CLIENT_ID`, `CLIENT_SECRET`) for production/local OAuth flows.
