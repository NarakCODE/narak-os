# ADR-0001: Single Cloudflare Worker with Static Assets

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
The draft PRD paired Cloudflare Pages (`apps/web`) with a separate Cloudflare Worker (`apps/api`). On default `*.pages.dev` + `*.workers.dev` hosts, cookies are cross-site and break smoothly on iOS Safari PWAs without first purchasing and routing a custom domain. Cloudflare also recommends Workers with Static Assets over Pages for new full-stack applications.

## Decision
Deploy a single Cloudflare Worker using **Workers Static Assets**:
- `apps/web` builds the Vite + React 19 SPA to `apps/web/dist`.
- `apps/api/wrangler.jsonc` serves `../web/dist` as static assets with `not_found_handling: "single-page-application"` and `run_worker_first: ["/api/*"]`.
- Only `/api/*` requests invoke the Hono Worker; static assets stay free and unmetered.

## Consequences
- Same-origin cookies (`SameSite=Lax`) work out of the box on both `*.workers.dev` and any future custom domain (`os.yourdomain.com`).
- One deploy pipeline instead of two; `apps/web` and `apps/api` remain cleanly separated in the Turborepo monorepo.
- Direct access to Workers bindings (R2, secrets, future crons/queues) without Pages Functions limitations.
- Requires building `apps/web` before deploying `apps/api` (handled by Turborepo `dependsOn`).
