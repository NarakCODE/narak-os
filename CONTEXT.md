# Personal OS — Domain Context

Keyboard-first, invite-only app for one or more independent workspaces (installable PWA) running on Cloudflare Workers Static Assets, Hono, Neon Free (PostgreSQL + Drizzle ORM), and Cloudflare R2, designed to stay upgradeable to Rocicorp Zero.

## Architecture Decisions
- [ADR-0001: Single Cloudflare Worker with Static Assets](docs/adr/0001-cloudflare-workers-static-assets.md)
- [ADR-0002: Keep Cloudflare R2 for Attachments and Backups](docs/adr/0002-cloudflare-r2-storage-and-backups.md)
- [ADR-0003: Better Auth with GitHub OAuth and Optional Passkeys](docs/adr/0003-better-auth-github-oauth-passkeys.md)
- [ADR-0004: Dedicated Telegram Capture Bot and Default Timezone](docs/adr/0004-telegram-capture-and-timezone.md)
- [ADR-0005: Offline Scope — Read Cache + Inbox Quick-Add Queue Only](docs/adr/0005-offline-scope-inbox-queue-only.md)
- [ADR-0006: Domain Invariants — Recurrence, Subtasks, Triage, Today View](docs/adr/0006-domain-invariants-recurrence-triage-today.md)
- [ADR-0007: Canonical Structural FKs with entity_links Union Backlinks](docs/adr/0007-entity-links-vs-structural-fks.md)
- [ADR-0008: UUIDv7 Primary Keys, OWNER_EMAIL Lock, and aws4fetch](docs/adr/0008-uuidv7-owner-lock-and-r2-presigning.md)
- [ADR-0009: Multi-Workspace Tenancy](docs/adr/0009-multi-workspace-tenancy.md)

## Glossary
- **Workspace**: Isolated tenant that owns all content, addressed by an immutable ID in the API and a readable slug in URLs (`/w/<slug>`). An account can belong to several.
- **Membership**: An account's role in one workspace: `owner` (exactly one), `admin`, or `member`.
- **Invitation**: Single-use, 7-day link bound to an email address. An open one also lets that address register.
- **Area**: Ongoing sphere of responsibility without an end date (e.g., Engineering, Content, Operations, Personal Admin), unique by slug within a workspace. Owns zero or more Projects.
- **Project**: Finite outcome inside an Area with `status` (`backlog`, `active`, `paused`, `completed`, `archived`), `health` (`on_track`, `at_risk`, `off_track`), and optional `target_date`. Marked **stalled** when `active` with no task or note updates in >7 days.
- **Inbox Item**: Raw, low-friction capture, private to its author within a workspace, (`content` required; optional URL/attachment) with `source` (`web`, `pwa`, `telegram`, `api`). Untriaged until processed via Triage.
- **Triage**: One-click disposition converting an Inbox Item into a Task, Note entry, Project task, or Archive/Delete.
- **Task**: Actionable unit with `status` (`todo`, `in_progress`, `blocked`, `done`, `canceled`), `priority` (`none`, `low`, `medium`, `high`, `urgent`), optional `due_date` (hard deadline), optional `scheduled_date` (intended execution day), optional 1-level `parent_task_id`, fractional `sort_key`, and optional `recurrence_rule`.
- **Rollover**: Bulk action moving unfinished past-due tasks to `scheduled_date = today` without modifying `due_date`.
- **Daily Log**: One record per local calendar date (`log_date` as SQL `DATE`, unique per user and workspace, private to its author), holding `top_three_task_ids`, `morning_intention`, `shutdown_summary`, and BlockNote rich body (`content_json` + `content_text`).
- **Note**: Rich-text BlockNote page supporting optional nesting (`parent_note_id`), pinning, inline `[[` mentions, `content_json` (editor fidelity) + `content_text` (search/export projection), and `search_vector` (`tsvector`).
- **Backlink**: Incoming reference to a Task, Project, or Note surfaced via `entity_links` (and structural links per pending Round 2 ADR).
- **Attachment**: Metadata record pointing to a private Cloudflare R2 object (`r2_key`); never streamed through the Worker.
- **Today View**: Primary route (`/`) combining Top 3, overdue/due-today tasks, untriaged Inbox count, active projects strip, and today's Daily Log.
- **Zero-Ready**: Schema invariant requiring client-generated time-ordered string IDs, pure relational PostgreSQL tables (no DB views for synced reads), and thin UI repository hooks.

## Delivery Scope
- **Current pass**: Milestone 1 foundation end-to-end (monorepo, design tokens, DB schema + initial migration, Better Auth, `/api/bootstrap`, web shell).
- **Deferred (v1.0)**: M2 (Inbox/Tasks/Projects), M3 (Today/Daily Log/Notes/Cmd+K), M4 (PWA offline, Telegram webhook live setup, backups & export).
- **Multi-workspace (P0)**: Workspaces, roles, invitations, and switching are in place (ADR-0009). Audit history, workspace deletion, guest access, and billing are deferred.
- **Non-goals (v1.0)**: Real-time CRDT multiplayer, `zero-cache` server, Life OS modules (finance/health/habits/CRM/travel), native app-store binaries, two-way calendar sync.

## Local Tooling Constraint
Scripts and workspace tooling must stay cross-platform (developed on macOS here and compatible with Windows + Node.js v20.19+/v22+/v24 + `pnpm`).
