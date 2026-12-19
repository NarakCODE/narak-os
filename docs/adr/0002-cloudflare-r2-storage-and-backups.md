# ADR-0002: Keep Cloudflare R2 for Attachments and Backups

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
PRD Goal 5 asked for "no required credit card at signup," while the architecture also selected Cloudflare R2 for private attachments (10 GB free, $0 egress) and encrypted off-site `pg_dump` backups. Cloudflare requires a payment method on file to activate R2 even when usage remains within the free tier.

## Decision
Keep **Cloudflare R2** as the single object store for note/inbox attachments and scheduled encrypted `pg_dump` backups, superseding the strict "no credit card at signup" constraint with a **strict $0/month spend target**:
- Configure Cloudflare billing notification alerts to warn before approaching free-tier thresholds.
- Keep the R2 bucket private; clients PUT/GET directly via short-lived presigned URLs (capped at 15 MB per attachment; client-side image compression before upload).
- Use lightweight presigning compatible with Cloudflare Workers (avoiding heavy Node-centric S3 SDK bundles).

## Consequences
- Preserves full attachment previews, Telegram media capture, and 30-snapshot encrypted DB backups off Neon's 6-hour restore window.
- Requires a payment method on file at Cloudflare R2 activation; invoice stays $0.00 while within free tier (10 GB storage, Class A/B ops limits, $0 egress).
