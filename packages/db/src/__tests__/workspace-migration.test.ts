import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const sqlFile = (name: string) =>
  readFileSync(new URL(`../../migrations/${name}`, import.meta.url), 'utf8');

const uuid = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const [ANA, BEN] = [uuid(1), uuid(2)];

const CONTENT_TABLES = [
  'areas',
  'projects',
  'tasks',
  'attachments',
  'inbox_items',
  'daily_logs',
  'notes',
  'tags',
  'entity_tags',
  'entity_links',
];

describe('0001_workspaces', () => {
  const pg = new PGlite();
  const workspaceOf = new Map<string, string>();

  beforeAll(async () => {
    await pg.exec(sqlFile('0000_previous_radioactive_man.sql'));
    await pg.exec(`INSERT INTO "user" (id, name, email, created_at) VALUES
      ('${ANA}', 'Ana', 'ana@example.com', '2026-01-01'),
      ('${BEN}', 'Ben', 'ben@example.com', '2026-01-02')`);
    // One full set of linked legacy rows per account.
    for (const [owner, base] of [
      [ANA, 100],
      [BEN, 200],
    ] as const) {
      const id = (n: number) => uuid(base + n);
      await pg.exec(`
        INSERT INTO areas (id, user_id, name, slug, sort_key) VALUES ('${id(1)}', '${owner}', 'Eng', 'eng', 'a0');
        INSERT INTO projects (id, user_id, area_id, title, sort_key) VALUES ('${id(2)}', '${owner}', '${id(1)}', 'P', 'a0');
        INSERT INTO tasks (id, user_id, project_id, title, sort_key) VALUES ('${id(3)}', '${owner}', '${id(2)}', 'T', 'a0');
        INSERT INTO tasks (id, user_id, parent_task_id, title, sort_key) VALUES ('${id(4)}', '${owner}', '${id(3)}', 'Sub', 'a1');
        INSERT INTO attachments (id, user_id, r2_key, filename, mime_type, size_bytes) VALUES ('${id(5)}', '${owner}', 'k${base}', 'f', 'text/plain', 1);
        INSERT INTO inbox_items (id, user_id, content, attachment_id) VALUES ('${id(6)}', '${owner}', 'I', '${id(5)}');
        INSERT INTO daily_logs (id, user_id, log_date) VALUES ('${id(7)}', '${owner}', '2026-01-05');
        INSERT INTO notes (id, user_id, project_id, title) VALUES ('${id(8)}', '${owner}', '${id(2)}', 'N');
        INSERT INTO notes (id, user_id, parent_note_id, title) VALUES ('${id(9)}', '${owner}', '${id(8)}', 'Child');
        INSERT INTO tags (id, user_id, name) VALUES ('${id(10)}', '${owner}', 'tag');
        INSERT INTO entity_tags (tag_id, entity_type, entity_id) VALUES ('${id(10)}', 'task', '${id(3)}');
        INSERT INTO entity_links (id, user_id, source_type, source_id, target_type, target_id) VALUES ('${id(11)}', '${owner}', 'note', '${id(8)}', 'task', '${id(3)}');
      `);
    }
    await pg.exec(sqlFile('0001_workspaces.sql'));
    const { rows } = await pg.query<{ id: string; created_by: string }>(
      'SELECT id, created_by FROM workspaces',
    );
    for (const row of rows) workspaceOf.set(row.created_by, row.id);
  });

  it('gives each account one owned workspace with a unique, valid slug', async () => {
    const { rows } = await pg.query<{ user_id: string; role: string; name: string; slug: string }>(
      `SELECT m.user_id, m.role, w.name, w.slug FROM workspace_memberships m
       JOIN workspaces w ON w.id = m.workspace_id ORDER BY m.user_id`,
    );
    expect(rows).toEqual([
      { user_id: ANA, role: 'owner', name: 'Personal', slug: 'personal' },
      { user_id: BEN, role: 'owner', name: 'Personal', slug: 'personal-000000000002' },
    ]);
  });

  it.each(CONTENT_TABLES)('moves every %s row into its author’s workspace', async (table) => {
    const { rows } = await pg.query<{ workspace_id: string; n: number }>(
      `SELECT workspace_id, count(*)::int AS n FROM ${table} GROUP BY workspace_id`,
    );
    expect(rows.map((r) => r.workspace_id).sort()).toEqual([...workspaceOf.values()].sort());
    expect(new Set(rows.map((r) => r.n)).size).toBe(1);
  });

  it('rejects references into another workspace', async () => {
    const other = (n: number) => uuid(200 + n);
    const mine = (n: number) => uuid(100 + n);
    for (const statement of [
      `UPDATE projects SET area_id = '${other(1)}' WHERE id = '${mine(2)}'`,
      `UPDATE tasks SET project_id = '${other(2)}' WHERE id = '${mine(3)}'`,
      `UPDATE tasks SET parent_task_id = '${other(3)}' WHERE id = '${mine(4)}'`,
      `UPDATE inbox_items SET attachment_id = '${other(5)}' WHERE id = '${mine(6)}'`,
      `UPDATE notes SET project_id = '${other(2)}' WHERE id = '${mine(8)}'`,
      `UPDATE notes SET parent_note_id = '${other(8)}' WHERE id = '${mine(9)}'`,
      `UPDATE entity_tags SET tag_id = '${other(10)}' WHERE tag_id = '${mine(10)}'`,
    ]) {
      await expect(pg.exec(statement), statement).rejects.toThrow(/foreign key/);
    }
  });

  it('keeps rows in their workspace when the thing they reference is deleted', async () => {
    const id = (n: number) => uuid(100 + n);
    await pg.exec(`
      DELETE FROM areas WHERE id = '${id(1)}';
      DELETE FROM projects WHERE id = '${id(2)}';
      DELETE FROM tasks WHERE id = '${id(3)}';
      DELETE FROM attachments WHERE id = '${id(5)}';
      DELETE FROM notes WHERE id = '${id(8)}';
      DELETE FROM tags WHERE id = '${id(10)}';
    `);
    const { rows } = await pg.query(
      `SELECT workspace_id, parent_task_id AS ref FROM tasks WHERE id = '${id(4)}'
       UNION ALL SELECT workspace_id, attachment_id FROM inbox_items WHERE id = '${id(6)}'
       UNION ALL SELECT workspace_id, parent_note_id FROM notes WHERE id = '${id(9)}'`,
    );
    const workspace_id = workspaceOf.get(ANA);
    expect(rows).toEqual(Array(3).fill({ workspace_id, ref: null }));
  });

  it('allows only one Owner and refuses to delete a workspace that has content', async () => {
    const workspaceId = workspaceOf.get(BEN);
    await expect(
      pg.exec(`INSERT INTO workspace_memberships (id, workspace_id, user_id, role)
        VALUES ('${uuid(900)}', '${workspaceId}', '${ANA}', 'owner')`),
    ).rejects.toThrow(/one_owner/);
    await expect(pg.exec(`DELETE FROM workspaces WHERE id = '${workspaceId}'`)).rejects.toThrow(
      /foreign key/,
    );
  });
});
