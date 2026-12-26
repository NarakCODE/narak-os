# ADR-0009: Multi-Workspace Tenancy

- **Status**: Proposed (implements the P0 scope of the Multi-Workspace PRD v0.1; approvals pending)
- **Date**: 2026-12-26
- **Supersedes**: the single-owner lock in ADR-0003 and ADR-0008, and the "Multi-tenancy" non-goal in `CONTEXT.md`

## Context
Accounts need to belong to several independent workspaces without data, members, or permissions mixing. Until now every row was scoped by `user_id` and only `OWNER_EMAIL` could sign in.

## Decision
- **Tenant key**: every content table has a non-null `workspace_id`. References between content rows use composite `(workspace_id, *_id)` foreign keys, so Postgres itself rejects a cross-workspace reference. `user_id` now means author.
- **Authorization**: workspace APIs live under `/api/workspaces/:workspaceId`. `requireWorkspace` reads the membership from the database on every request, and `requirePermission` applies the role matrix in `packages/shared/src/workspaces.ts`. Non-members get the same 404 as for an unknown ID. A test enumerates the router, so new workspace routes are checked for isolation automatically.
- **URLs**: the web app uses `/w/<slug>/…` and calls the API with the immutable ID. Client cache keys start with the workspace ID.
- **Ownership**: exactly one Owner per workspace, enforced by a partial unique index. It moves only by transfer, after which the previous Owner is an Admin. The Owner cannot leave or be removed.
- **Shared and private data**: areas, projects, tasks, notes, and tags are visible to all members. Inbox items and daily logs stay private to their author within the workspace.
- **Registration stays closed**: a new account needs a verified GitHub email that is either `OWNER_EMAIL` or has an open invitation.
- **Invitations**: 256-bit token stored as a SHA-256 hash, single use, 7-day expiry, bound to the invited email. Re-inviting an address replaces its previous link. No email provider is configured, so the inviter shares the link.
- **Transactions**: workspace creation, invitations, and transfers use the Neon WebSocket driver, because `neon-http` has no interactive transactions. Everything else stays on HTTP.
- **Migration**: `0001_workspaces` gives each existing account an owned "Personal" workspace (`/w/personal`) containing all of its rows.

## Consequences
- `/api/bootstrap` is replaced by `/api/session` and `/api/workspaces/:id/bootstrap`. Deploy the migration and the Worker together: the old Worker cannot insert rows after the migration.
- `ON DELETE SET NULL (<column>)` is hand-written in the migration because Drizzle cannot express it. Re-apply it if drizzle-kit regenerates one of those constraints.
- Deleting a workspace that has content is blocked by the database until a retention policy is chosen.
- Deleting a `user` row still cascades to content they authored in shared workspaces. Decide on reassignment before adding account deletion.
- Work that adds Telegram capture, uploads, search, or export must resolve a workspace first. `buildAttachmentKey` already prefixes R2 keys with the workspace ID.

## Open Questions
- Workspace creation is currently unlimited for any signed-in account.
- Notification aggregation, per-workspace integration authorization, and human-readable issue identifiers are undecided; none of those features exist yet.
