// Runs each numbered .sql file once, in order. Safe to run on every start.
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set."); process.exit(1); }
const sql = postgres(url, { max: 1, onnotice() {} });
const dir = new URL("./", import.meta.url);
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7341)`; // two copies starting together take turns
    await tx`create table if not exists migrations (name text primary key, at timestamptz not null default now())`;
    const done = new Set((await tx`select name from migrations`).map((r) => r.name));
    for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await tx.unsafe(await readFile(new URL(name, dir), "utf8"));
      await tx`insert into migrations (name) values (${name})`;
      console.log("Applied", name);
    }
    // Backups leave out the app's restricted role and its permissions, so they are set again on every start.
    await tx.unsafe(`do $$ declare t text; begin
      if not exists (select from pg_roles where rolname = 'gym_app') then create role gym_app nologin; end if;
      execute format('grant gym_app to %I', current_user);
      grant usage on schema public to gym_app;
      for t in select tablename from pg_policies where schemaname = 'public' and policyname = 'own_gym' loop
        execute format('grant select, insert, update, delete on %I to gym_app', t);
      end loop;
      revoke update, delete on payments, memberships, refunds, bills, freeze_days from gym_app;
    end $$`);
  });
} finally { await sql.end(); }
