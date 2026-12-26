# Backend Technical Scope: `apps/api` (Personal OS v1.0)

| Field | Value |
| :--- | :--- |
| **Package Path** | `apps/api` (within `pnpm` + Turborepo monorepo) |
| **Runtime** | Cloudflare Workers + Hono (TypeScript, Fetch-standard Web APIs) |
| **Database Layer** | Neon Free (PostgreSQL 16+) via `@neondatabase/serverless` + Drizzle ORM (`packages/db`) |
| **Auth** | Better Auth (single-owner locked, OAuth or Passkey primary) |
| **Storage & Capture** | Cloudflare R2 (presigned URLs) + `grammY` Telegram bot webhook |
| **Budget Ceiling** | \$0/month (Workers Free 10 ms CPU budget, Neon Free 100 CU-hr/mo, R2 10 GB) |
| **Status** | Ready to Scaffold (Milestone 1) |

> **Superseded in part by [ADR-0009](0009-multi-workspace-tenancy.md).** Content endpoints now belong under `/api/workspaces/:workspaceId`, are scoped by `workspace_id`, and are authorized by membership instead of the single-owner gate.

---

## 1. Scope Boundaries

Keeping `apps/api` thin, stateless, and strictly focused on HTTP orchestration, auth, domain rules, and third-party webhooks makes it straightforward to deploy on Cloudflare Workers now—and easier to adapt if you move to a VPS with Rocicorp Zero later.

| Location | Owns | Does Not Own |
| :--- | :--- | :--- |
| **`apps/api`** | Hono routing, middleware pipeline, Better Auth instance, request validation, domain services (triage, recurrence, rollover, link diffing, bootstrap), R2 presigning, Telegram webhook, JSON/Markdown export | React UI components, CSS/tokens, client cache logic, long-running background workers or cron pollers |
| **`packages/db`** | Drizzle table schemas, SQL migrations, indexes, `tsvector` setup, seed scripts, offline backup/export helper | HTTP status codes, CORS, Cloudflare `env` bindings |
| **`packages/shared`** | Shared `drizzle-zod` DTO schemas, enums, UUIDv7/ULID generator, fractional `sort_key` helpers, timezone date utilities, shared API response/error types | Database driver imports, Node-only APIs |
| **Deferred (v1.1+)** | MCP server (`/api/mcp`), `pgvector` semantic search, read-only ICS calendar proxy, Zero `query`/`mutate` endpoints, multi-user RBAC, email ingestion, automated Sunday Telegram digests | — |

---

## 2. Directory Layout

```text
apps/api/
  package.json
  tsconfig.json
  wrangler.jsonc                  # Route config, compatibility_date, non-secret vars
  .dev.vars.example               # Local Wrangler secret template (git-ignored .dev.vars)
  src/
    index.ts                      # Worker default export (fetch handler)
    app.ts                        # Hono app assembly, middleware registration, route mounting
    env.ts                        # Typed Cloudflare Bindings + Env schema validation
    middleware/
      request-id.ts               # Correlation ID + lightweight structured request logging
      security.ts                 # Security headers + strict CORS allowlist
      auth.ts                     # Better Auth session resolver + single-owner gate
      body-limit.ts               # Payload caps per route class
      error-handler.ts            # Global onError + notFound JSON error mapper
    routes/
      health.ts                   # GET /api/health
      auth.ts                     # ALL /api/auth/*
      bootstrap.ts                # GET /api/bootstrap
      settings.ts                 # GET/PATCH /api/settings (timezone, review checklist, flags)
      inbox.ts                    # /api/inbox (+ triage)
      tasks.ts                    # /api/tasks (+ rollover)
      areas.ts                    # /api/areas
      projects.ts                 # /api/projects (+ overview/rollup)
      daily-logs.ts               # /api/daily-logs
      notes.ts                    # /api/notes
      links.ts                    # /api/links
      tags.ts                     # /api/tags
      search.ts                   # /api/search
      uploads.ts                  # /api/uploads (presign, confirm, download url, delete)
      trash.ts                    # /api/trash (list, restore, purge)
      export.ts                   # /api/export (json, markdown)
      webhooks/
        telegram.ts               # POST /api/webhooks/telegram
    services/
      bootstrap.service.ts        # Batched cold-start workspace loader
      inbox.service.ts            # Capture + atomic triage conversion
      tasks.service.ts            # CRUD, recurrence spawn, rollover, subtask guard
      projects.service.ts         # Progress rollup + 7-day stalled flag
      notes.service.ts            # Save pipeline, content_text extraction, mention link diff
      links.service.ts            # Bidirectional backlinks + soft-delete filtering
      search.service.ts           # Postgres tsvector query builder
      uploads.service.ts          # Key scoping, MIME/size checks, R2 lifecycle
      export.service.ts           # Portable JSON + Markdown snapshot builder
      trash.service.ts            # 30-day soft-delete recovery & hard purge
    integrations/
      auth.ts                     # Per-request Better Auth factory (bound to c.env)
      db.ts                       # Per-request Drizzle + neon-http factory (bound to c.env)
      r2.ts                       # Lightweight Web Crypto S3 presigner (e.g., aws4fetch)
      telegram.ts                 # grammY webhook handler + media mirror helper
    lib/
      errors.ts                   # Typed AppError class + error code enum
      response.ts                 # Standard JSON ok/list/error helpers
      dates.ts                    # Local YYYY-MM-DD math honoring user timezone
      sort.ts                     # Server validation wrapper for fractional sort_key
      crypto.ts                   # Constant-time secret token comparison
  tests/
    services/                     # Pure Vitest unit tests (recurrence, dates, link diff)
    routes/                       # Hono app.request() contract tests with mocked bindings
```

---

## 3. Bindings & Secrets (`src/env.ts`)

Because Cloudflare Workers pass configuration through `c.env` rather than global module-level `process.env`, every integration (`db`, `auth`, `r2`, `telegram`) is initialized from `c.env` inside the request lifecycle.

| Variable | Storage Type | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `ALLOWED_ORIGINS` | Wrangler `vars` | Yes | Comma-separated origin allowlist (e.g., `https://os.yourdomain.com`) |
| `BETTER_AUTH_URL` | Wrangler `vars` | Yes | Canonical API/app origin used for OAuth callbacks & cookies |
| `DEFAULT_TIMEZONE` | Wrangler `vars` | Yes | Fallback timezone (`Asia/Phnom_Penh`) before user settings exist |
| `MAX_UPLOAD_BYTES` | Wrangler `vars` | Yes | Single-file cap (default `15728640` / 15 MB) |
| `DATABASE_URL` | `wrangler secret` | Yes | Neon pooled/HTTP connection string |
| `BETTER_AUTH_SECRET` | `wrangler secret` | Yes | High-entropy session signing secret |
| `OWNER_EMAIL` | `wrangler secret` | Yes | Single-owner email allowlist enforced on user creation and requests |
| `OAUTH_CLIENT_ID` / `SECRET` | `wrangler secret` | Yes | GitHub or Google OAuth credentials (preferred over password hashing) |
| `R2_ACCOUNT_ID` | `wrangler secret` | Yes | Cloudflare account ID for S3-compatible R2 endpoint |
| `R2_ACCESS_KEY_ID` / `SECRET` | `wrangler secret` | Yes | Scoped R2 API token restricted strictly to the Personal OS bucket |
| `R2_BUCKET_NAME` | Wrangler `vars` | Yes | Private R2 bucket name |
| `TELEGRAM_BOT_TOKEN` | `wrangler secret` | Yes | Dedicated BotFather capture bot token |
| `TELEGRAM_WEBHOOK_SECRET` | `wrangler secret` | Yes | Matched against `X-Telegram-Bot-Api-Secret-Token` |
| `TELEGRAM_OWNER_ID` | `wrangler secret` | Yes | Numeric Telegram sender allowlist (all other senders dropped) |
| `APP_ENV` | Wrangler `vars` | Yes | `development` / `production` (controls secure cookies & debug logs) |

---

## 4. Middleware Pipeline & Request Lifecycle

Executed in strict order inside `src/app.ts`:

1. **Request ID & Logging:** Assigns `X-Request-Id` (`crypto.randomUUID()`), logs `{ requestId, method, path, status, durationMs }` without request bodies, tokens, or note contents.
2. **Security Headers & CORS:** Sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on API responses; applies strict CORS matching `ALLOWED_ORIGINS` with `credentials: true` (no wildcard `*` with cookies).
3. **Body Size Guard:** Caps JSON payloads (e.g., `256 KB` for tasks/inbox/settings, `2 MB` for BlockNote `content_json` saves on `/api/notes` and `/api/daily-logs`).
4. **Public Route Split:**
   * `GET /api/health` (shallow liveness check—does **not** ping Neon, preventing unintended wake-ups)
   * `ALL /api/auth/*` (delegated straight to Better Auth)
   * `POST /api/webhooks/telegram` (protected by secret header + owner Telegram ID instead of browser cookies)
5. **Auth & Single-Owner Gate (`requireOwner`):** Verifies Better Auth session cookie, checks `session.user.email === env.OWNER_EMAIL` (case-insensitive), injects `c.set("userId", ...)` and `c.set("timezone", ...)`. Rejects invalid/missing sessions with `401` and mismatched emails with `403`.
6. **Validation Layer:** Parses path params, query strings, and JSON bodies using shared Zod schemas from `packages/shared`.
7. **Service Execution & Global Error Handler:** Catches `AppError`, `ZodError`, and unexpected DB failures, mapping them to clean JSON responses without leaking SQL text or stack traces in production.

---

## 5. API Contract Standards

### Response Envelopes

* **Single resource / mutation:** `{ "data": { ... } }`
* **List / collection:** `{ "data": [ ... ], "meta": { "nextCursor": null, "total": 42 } }`
* **Error shape:**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid task payload",
    "requestId": "req_01j...",
    "fieldErrors": {
      "title": ["Required"]
    }
  }
}
```

### Standard Error Codes

| HTTP Status | `error.code` | Typical Trigger |
| :---: | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Failed Zod check, invalid date string, bad `sort_key`, self-parenting |
| `401` | `UNAUTHORIZED` | Missing, expired, or invalid Better Auth session |
| `403` | `FORBIDDEN` | Authenticated email does not match `OWNER_EMAIL` |
| `404` | `NOT_FOUND` | Unknown ID, soft-deleted item accessed outside Trash, non-owner row |
| `409` | `CONFLICT` | Duplicate ID/tag, Inbox item already triaged, parent hierarchy cycle |
| `413` | `PAYLOAD_TOO_LARGE` | Request body or requested R2 upload exceeds cap |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Upload MIME type outside allowlist |
| `500` | `INTERNAL_ERROR` | Unexpected Neon/R2/runtime failure |

### Data & Query Conventions

* **Client-generated IDs:** Mutations accept client-provided UUIDv7/ULID `id` strings (server generates one if omitted). Repeated identical `POST` with an already-existing owner ID returns `409` (or idempotent existing row when `Idempotency-Key` matches, optional).
* **Dates vs. timestamps:** Instants (`created_at`, `updated_at`, `completed_at`, `deleted_at`) are UTC ISO-8601. Calendar dates (`due_date`, `scheduled_date`, `target_date`, `log_date`) are strictly `YYYY-MM-DD` strings interpreted in the user's configured timezone (`Asia/Phnom_Penh` default).
* **Soft-delete default:** Every read excludes `deleted_at IS NOT NULL` unless accessed via `/api/trash`.
* **Ownership scoping:** Every DB query filters explicitly by `user_id = c.var.userId` even in single-owner mode (defense in depth).

---

## 6. Endpoint & Business Logic Scope (v1.0)

### System, Auth & Workspace Boot

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/health` | Returns `{ status: "ok", version, timestamp }`. **Zero DB calls** so health probes don't keep Neon awake. |
| `ALL /api/auth/*` | Better Auth handler (`getAuth(c.env).handler(c.req.raw)`). Blocks new account creation unless email matches `OWNER_EMAIL`. |
| `GET /api/settings` | Returns owner profile, `timezone`, weekly review checklist state, and UI/module flags. |
| `PATCH /api/settings` | Updates `timezone`, review checklist items, or feature flags. |
| `GET /api/bootstrap` | **Primary cold-start endpoint.** Returns active `areas`, active/paused `projects` (with task progress counts & stalled flag), active + today/overdue `tasks`, untriaged `inbox_items` (latest 100), lightweight `notes` metadata (id, title, parent, project, pinned, updated_at — **no** heavy `content_json` bodies), `tags`, and today's `daily_log` (auto-created lazily on first PUT or returned `null` if empty). |

### Inbox & Triage

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/inbox` | Lists untriaged items (`?status=untriaged\|triaged\|all`, `?limit=50&cursor=...`). |
| `POST /api/inbox` | Minimal capture (`content` required; optional `url`, `source`, `attachmentId`, client `id`). Extracts first URL safely if `url` omitted. |
| `PATCH /api/inbox/:id` | Edit raw capture text or attached file before triaging. |
| `POST /api/inbox/:id/triage` | Executes one of `to_task`, `to_note`, `append_note`, `to_project`, or `archive`. Marks `triaged_at`, `triaged_action`, `target_type`, `target_id`. Rejects already-triaged items with `409`. |
| `DELETE /api/inbox/:id` | Soft-delete (`deleted_at`). |

### Tasks

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/tasks` | Filter by `view=today\|upcoming\|active\|completed`, `projectId`, `status`, `priority`, `tagId`, `includeSubtasks`. |
| `GET /api/tasks/:id` | Returns task detail, subtasks, and outgoing/incoming `entity_links`. |
| `POST /api/tasks` | Creates task; validates `parent_task_id` exists and is not itself a subtask (enforces 1-level subtask cap). |
| `PATCH /api/tasks/:id` | Partial update (`title`, `description`, `status`, `priority`, `due_date`, `scheduled_date`, `project_id`, `parent_task_id`, `recurrence_rule`, `sort_key`, `tagIds`). Sets/clears `completed_at`; spawns next occurrence on transition into `done` when `recurrence_rule` is present. |
| `POST /api/tasks/rollover` | Bulk-sets `scheduled_date = targetDate` (default user's local today) for overdue unfinished tasks (`taskIds` optional), leaving original `due_date` unchanged. |
| `DELETE /api/tasks/:id` | Soft-delete task (and optionally cascades soft-delete to direct subtasks if `?cascade=true`; otherwise orphans or keeps linked—decide cleanly before scaffold, defaulting to cascading subtasks). |

### Areas & Projects

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/areas` | Returns non-archived Areas ordered by `sort_key`. |
| `POST /api/areas` · `PATCH /api/areas/:id` · `DELETE /api/areas/:id` | CRUD + sort reorder + soft archive (`archived_at`). |
| `GET /api/projects` | Returns Projects with computed `taskStats` (`total`, `done`, `overdue`) and `isStalled` (`status = 'active'` and latest update greater than 7 days ago). |
| `GET /api/projects/:id` | Full project view data: metadata, progress rollup, linked tasks, linked note metadata, and backlinks. |
| `POST /api/projects` · `PATCH /api/projects/:id` · `DELETE /api/projects/:id` | CRUD, health status (`on_track`, `at_risk`, `off_track`), archive/soft-delete. |

### Daily Logs

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/daily-logs` | Month summary (`?month=YYYY-MM`) returning dates that have content (drives calendar dots without shipping bodies). |
| `GET /api/daily-logs/:date` | Validates `YYYY-MM-DD`; returns log for that date (or `null` so read-only browsing doesn't insert empty rows unnecessarily). |
| `PUT /api/daily-logs/:date` | Upsert on `(user_id, log_date)`. Saves `top_three_task_ids` (validated max 3 unique IDs), `morning_intention`, `shutdown_summary`, `content_json`, `content_text`, and syncs any `[[` mention links. |

### Notes, Links, Tags & Search

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `GET /api/notes` | Lightweight tree/list metadata (`id`, `title`, `parent_note_id`, `project_id`, `is_pinned`, `updated_at`) with optional `?projectId=` or `?pinned=true`. |
| `GET /api/notes/:id` | Full note including `content_json`, `content_text`, `tags`, and resolved `backlinks`. |
| `POST /api/notes` | Creates note; validates `parent_note_id`, extracts `content_text` fallback, updates `search_vector`, diffs `entity_links`. |
| `PATCH /api/notes/:id` | Updates title/hierarchy/pin/content; guards against circular `parent_note_id`; refreshes `search_vector` and `mention` links. |
| `DELETE /api/notes/:id` | Soft-delete note (child notes re-parented to deleted note's parent or top-level so tree stays reachable). |
| `GET /api/links` | Query `?type=...&id=...` returns `{ outgoing, incoming }` excluding soft-deleted targets. |
| `POST /api/links` · `DELETE /api/links/:id` | Manual cross-entity links (\`relation = 'related' |
| `GET /api/tags` · `POST /api/tags` · `PATCH /api/tags/:id` · `DELETE /api/tags/:id` | CRUD + tag assignment helper (`PUT /api/tags/assignments` or embedded `tagIds` on entity PATCH). |
| `GET /api/search` | `?q=...&type=all\|task\|project\|note\|daily_log&includeArchived=false`. Runs Postgres `websearch_to_tsquery` + `ts_rank` against `notes.search_vector` and `ILIKE`/indexed matches for titles; returns short snippets (`ts_headline`) capped at 30 results. |

### Attachments (R2), Trash, Export & Webhooks

| Method & Path | Scope / Behavior |
| :--- | :--- |
| `POST /api/uploads/presign` | Validates MIME allowlist (images, PDF, text/Markdown, common archive/doc types) and `sizeBytes` up to 15 MB. Returns `{ attachmentId, r2Key, uploadUrl, expiresIn }`. Creates pending `attachments` row (or creates row on `confirm`—creating pending avoids orphaned keys if upload fails). |
| `POST /api/uploads/confirm` | Verifies object exists in R2 (`HEAD`), records final byte size, marks attachment `ready`, optionally links to `note_id` or `inbox_item_id`. |
| `GET /api/uploads/:id/url` | Issues short-lived presigned GET URL (e.g., 5–15 min TTL) — never exposes the R2 bucket publicly. |
| `DELETE /api/uploads/:id` | Deletes DB row and issues R2 `DeleteObject` (non-blocking cleanup via `waitUntil` or synchronous delete). |
| `GET /api/trash` | Lists soft-deleted `tasks`, `projects`, `notes`, and `inbox_items` inside the 30-day recovery window. |
| `POST /api/trash/restore` | Restores `{ entityType, id }` by clearing `deleted_at` (checks parent still exists; otherwise detaches cleanly). |
| `DELETE /api/trash/purge` | Hard-deletes a specific item or expired items older than 30 days (manual trigger; keeps free tier free of unnecessary background cron load). |
| `GET /api/export/json` | Streams a complete structured JSON dump of all owner tables + attachment manifest (excluding auth secret fields). |
| `GET /api/export/markdown` | Exports notes, daily logs, and project summaries as YAML-frontmatter Markdown bundled in a JSON manifest or lightweight streamed archive (avoids buffering R2 binaries in Worker memory). |
| `POST /api/webhooks/telegram` | Validates `X-Telegram-Bot-Api-Secret-Token` (constant-time) and `from.id === TELEGRAM_OWNER_ID`. Parses text/URL/caption into `inbox_items` (`source = 'telegram'`). If photo/document attached and under cap, mirrors file to R2 in `c.executionCtx.waitUntil(...)` after returning `200 OK` quickly so Telegram doesn't retry. |

### Explicitly Deferred Endpoints (Not Built in v1.0)

| Endpoint | Target Phase | Notes |
| :--- | :--- | :--- |
| `POST /api/mcp` | v1.1 | `@modelcontextprotocol/hono` Streamable HTTP endpoint behind Bearer token |
| `GET /api/search?mode=semantic` | v1.1 | `pgvector` embeddings + similarity search |
| `GET /api/calendar/ics` | v1.1 | Read-only external ICS feed proxy/parser |
| `/api/zero/query`, `/api/zero/mutate` | v2.0 (Optional) | Only if migrating off Neon Free onto an always-on VPS with `zero-cache` |

---

## 7. Key Backend Mechanics & Edge Cases

* **Neon HTTP driver & atomicity:** `@neondatabase/serverless` over HTTP (`drizzle-orm/neon-http`) avoids persistent TCP sockets and generally keeps Worker cold starts low. Note that `neon-http` executes **non-interactive** batches (`db.batch([...])`) rather than interactive `BEGIN ... SELECT ... COMMIT` transactions. Structure atomic writes (inbox triage, recurrence spawn, `entity_links` mention diff) using conditional updates (`WHERE triaged_at IS NULL RETURNING *`) and `db.batch([...])`—or switch only specific paths to Neon's WebSocket driver if interactive locking becomes necessary.
* **Presigning R2 without heavy SDKs:** Avoid bundling the full `@aws-sdk/client-s3` package into Workers Free; use a lightweight Web Crypto S3 signer such as **`aws4fetch`** so bundle size and CPU time stay comfortably low.
* **Recurrence edge cases:** Support `daily`, `weekdays`, `weekly`, and `monthly` (clamping day-of-month like Jan 31 → Feb 28/29). Guard against double-spawning: only create the next task inside `PATCH /api/tasks/:id` when `previous.status !== 'done'` and `next.status === 'done'`.
* **Mention link diffing (`entity_links`):** When saving a Note or Daily Log, scope auto-sync strictly to rows where `source_type`, `source_id`, and `relation = 'mention'`. That way, manually created `related`/`blocks` links are never accidentally wiped when editing note text. Validate that referenced targets exist (and belong to the owner) before inserting.
* **Soft-delete integrity:** Do not hard-delete `entity_links` during soft-delete—instead filter out links pointing to soft-deleted entities on read. If the user restores a note/task from Trash within 30 days, its backlinks come right back intact.
* **Telegram webhook safety:** Return `200 OK` quietly for unauthorized Telegram user IDs (after logging minimal metadata) so Telegram doesn't repeatedly retry blocked senders, while returning `401` strictly when the webhook secret header itself is invalid.
* **Single-owner Better Auth hardening:** Put the owner email check inside Better Auth's user-creation hook (`OWNER_EMAIL` allowlist) so even a leaked OAuth redirect can't register a second account. Stick to OAuth or WebAuthn Passkeys rather than CPU-heavy password hashing (`scrypt`/`bcrypt`) on Workers Free.
* **Zero-ready data hygiene:** Maintain `updated_at` on every mutating path, keep string UUIDv7/ULID primary keys on every table, and avoid Postgres views for entity reads so adding `zero-cache` later requires minimal reshaping.

---

## 8. Free-Tier & Operational Guardrails

| Constraint | Target / Limit | `apps/api` Enforcement |
| :--- | :--- | :--- |
| **Workers Free CPU** | 10 ms CPU/invocation (typical limit) | OAuth/Passkeys only; presigned R2 URLs (no byte proxying); lean JSON payloads; lightweight `aws4fetch` signer; no heavy ZIP compression of attachments inside Workers |
| **Neon Free compute** | 100 CU-hr/mo, sleeps after 5 min idle | Single `/api/bootstrap` call per app boot; zero DB query in `/api/health`; zero server polling crons; parameterized indexed queries |
| **R2 Free storage** | 10 GB total, \$0 egress | 15 MB max file cap; MIME allowlist; delete R2 objects when attachment records are removed |
| **Single-origin cookies** | Smooth desktop + iOS PWA sessions | Route Worker under `os.yourdomain.com/api/*` in prod (`HttpOnly`, `Secure`, `SameSite=Lax`); support CORS credentials cleanly during `localhost` dev |
| **Data safety** | Neon Free has 6-hr instant restore | `/api/export/*` covers app-level dumps; encrypted nightly/weekly `pg_dump` runs externally via GitHub Actions (outside `apps/api`) |

---

## 9. Testing & Verification Scope

* **Unit tests (Vitest — `tests/services/`):**
  * Timezone date boundaries (`Asia/Phnom_Penh` UTC+7 around midnight for `log_date` and rollover).
  * Recurrence math (weekdays skipping Sat/Sun, month-end clamping, double-completion no-op).
  * `[[` mention extractor & `entity_links` diff preserving manual `related` links.
  * Subtask 1-level cap and `parent_note_id` cycle rejection.
  * Constant-time webhook secret check and URL extraction from raw Telegram text.
* **Route contract tests (`app.request()` — `tests/routes/`):**
  * Unauthenticated requests return `401`; non-owner session returns `403`.
  * Invalid Zod payloads return `400` with `fieldErrors`.
  * Double triage of the same Inbox item returns `409`.
  * Rollover updates `scheduled_date` without altering `due_date`.
  * Presign rejects disallowed MIME types and files greater than 15 MB with `415` / `413`.
* **Integration smoke tests (local `wrangler dev` + throwaway Neon branch):**
  * Full OAuth login flow → cookie persistence → `/api/bootstrap` cold start.
  * Upload round-trip: `presign` → direct `PUT` to R2 → `confirm` → `GET` presigned URL → `DELETE`.
  * Simulated Telegram webhook `POST` with valid secret + spoofed sender ID + valid owner ID with photo.
  * Verify `GET /api/health` succeeds with an unreachable/empty `DATABASE_URL` (proves zero Neon wake-up).

---

## 10. Implementation Sequence

1. **Slice 1 — Core Skeleton & Security:** `wrangler.jsonc`, `env.ts`, middleware stack, `errors.ts`, `db.ts`, Better Auth factory with `OWNER_EMAIL` lock, `/api/health`, `/api/auth/*`, `/api/settings`.
   * *Exit check:* Sign in locally via OAuth, confirm non-owner blocked, confirm `/api/health` never touches DB.
2. **Slice 2 — Work Graph & Bootstrap:** `areas`, `projects` (stats + stalled flag), `tasks` (subtasks, recurrence, rollover), `inbox` (capture + atomic triage), `GET /api/bootstrap`.
   * *Exit check:* Create → triage → prioritize → complete recurring task → rollover overdue → reload bootstrap cleanly.
3. **Slice 3 — Knowledge & Discovery:** `daily-logs`, `notes` (hierarchy, `content_text`, `search_vector`, `[[` mention link diff), `links` (backlinks), `tags`, `GET /api/search`.
   * *Exit check:* Save linked notes, confirm Backlinks update without wiping manual links, verify Postgres full-text search ranking and snippets.
4. **Slice 4 — Storage, Capture & Ops:** `uploads` (R2 presign/confirm/get/delete via `aws4fetch`), `webhooks/telegram` (`grammY` + `waitUntil` media mirror), `trash` (30-day restore/purge), `export` (JSON/Markdown), deploy to Cloudflare Workers + run smoke suite.
   * *Exit check:* Telegram text + photo lands in Inbox, attachment round-trips via R2, export downloads cleanly, Neon/Workers dashboards show `$0.00`.

---

## 11. Decisions to Lock Before Scaffolding `apps/api`

1. **Better Auth login provider:** **GitHub OAuth** vs. **Google OAuth** vs. **Passkey** (GitHub OAuth is typically quickest to set up for a solo dev app).
2. **`search_vector` strategy:** PostgreSQL `GENERATED ALWAYS AS ... STORED` column on `notes` (keeps Drizzle writes simpler) vs. explicit `to_tsvector(...)` assignment inside `notes.service.ts`.
3. **Task delete behavior:** Cascade soft-delete to direct subtasks vs. promote subtasks to top-level tasks on parent delete.
4. **Markdown export packaging:** Return a JSON bundle of `{ path, markdown }[]` (zero Worker compression CPU, assembled into a `.zip` in the browser) vs. building a `.zip` server-side.