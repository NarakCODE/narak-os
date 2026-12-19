# ADR-0007: Canonical Structural FKs with entity_links Union Backlinks

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
The schema includes both structural foreign keys (`tasks.project_id`, `notes.project_id`, `tasks.parent_task_id`, `notes.parent_note_id`, `inbox_items.target_*`) and a generic `entity_links` join table. Duplicating structural edges in `entity_links` creates sync drift risk.

## Decision
- Structural foreign keys remain the **single source of truth** for hierarchy, project membership, and triage origin.
- `entity_links` stores strictly **cross-cutting references**: inline `[[` mentions (`relation = 'mention'`) and explicit manual links (`relation = 'reference'`, etc.).
- Backlinks queries union incoming `entity_links` rows with relevant structural foreign keys at query time.
- Daily Log Top 3 stays exclusively in `daily_logs.top_three_task_ids`.

## Consequences
- Zero dual-write drift between FKs and `entity_links`.
- Rewriting a note's `content_json` only reconciles that note's `relation = 'mention'` edges.
