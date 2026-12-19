# ADR-0006: Domain Invariants — Recurrence, Subtasks, Triage, Today View

- **Status**: Accepted
- **Date**: 2026-12-19

## Context
Several MVP behavioral edge cases were underspecified in the draft PRD: recurrence anchoring, subtask cascading, blocked tasks in Today View, Top 3 rollover, and Inbox row retention after triage.

## Decision
- **Recurrence**: Fixed cadence anchored to `scheduled_date` (or `due_date` if unscheduled). On completion, spawn the next occurrence inside the same atomic batch/transaction, skipping missed past intervals to the next future slot.
- **Subtasks**: 1-level `parent_task_id`. Subtasks are independent — completing or deleting a parent does not auto-close or cascade-delete subtasks.
- **Today View & Rollover**: Tasks with `status = 'blocked'` appear inside a collapsed **Blocked** group on Today View. Rollover sets `scheduled_date = today` on unfinished overdue tasks while preserving `due_date` untouched.
- **Top 3**: Daily Log `top_three_task_ids` holds up to 3 task UUIDs for that `log_date`. Deleted/missing targets are hidden gracefully; unfinished Top 3 slots do not auto-carry to the next day.
- **Inbox Triage**: Triaged `inbox_items` remain as immutable audit records (`triaged_at`, `triaged_action`, `target_type`, `target_id`). Deleting the target leaves the audit row intact, displaying "Deleted".

## Consequences
- Deadlines (`due_date`) stay honest during rollover.
- Every triage action keeps a clear audit trail without orphan cascades.
- Recurrence never floods the overdue list after a missed week.
