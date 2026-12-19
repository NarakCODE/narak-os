# ADR-0004: Dedicated Telegram Capture Bot and Default Timezone

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
Mobile capture must take under ~10 seconds without fighting mobile browser cold starts, and `daily_logs` must be uniquely keyed by the owner's local calendar date (`YYYY-MM-DD`) to prevent timezone-drift duplicates.

## Decision
- Use a **dedicated BotFather bot** via `grammY` webhook mode on Hono (`POST /api/webhooks/telegram`) strictly accepting text, URLs, and optional photos/documents (persisted to R2).
- Guard the webhook with both `X-Telegram-Bot-Api-Secret-Token` validation and an explicit Telegram numeric sender ID allowlist (`TELEGRAM_ALLOWED_USER_IDS`).
- Default owner timezone to `Asia/Phnom_Penh` (editable in Settings; used for `daily_logs.log_date`, `Today` date boundary, and rollover).

## Consequences
- Clean separation of bot logs, tokens, and permissions from any other personal bots.
- Voice-note transcription/storage is out of scope for v1.0.
- Live Telegram webhook setup is scheduled for Milestone 4; Milestone 1 only establishes schema and config boundaries.
