import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const schema = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");

test("enables row-level security on every application table", () => {
  for (const table of ["profiles", "user_settings", "app_data", "workspaces", "workspace_members", "reservations"]) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
});

test("keeps profiles, settings, and app data scoped to the signed-in user", () => {
  for (const table of ["profiles", "user_settings", "app_data"]) {
    assert.match(schema, new RegExp(`create policy "[^"]+" on public\\.${table}[\\s\\S]*?auth\\.uid\\(\\)`, "i"));
  }
  assert.match(schema, /revoke all on public\.profiles,[\s\S]*?from anon/i);
});

test("shares reservations only with workspace members and caps workspace membership", () => {
  assert.match(schema, /create policy "reservations_read_workspace"[\s\S]*?is_workspace_member\(workspace_id\)/i);
  assert.match(schema, /create policy "reservations_insert_workspace"[\s\S]*?created_by = \(select auth\.uid\(\)\)/i);
  assert.match(schema, /max_members smallint not null default 5 check \(max_members between 1 and 5\)/i);
  assert.match(schema, /create trigger workspace_members_enforce_limit/i);
});
