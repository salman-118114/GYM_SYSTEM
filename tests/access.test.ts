import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as s from "../lib/store";
import * as a from "../lib/accounts";
import { access, csv } from "../lib/rules";
import { contrast, STYLES, themeVars } from "../lib/theme";
after(finish);
const HERE = `access-test-${Date.now()}`; // its own visitor, so sign-in limits from other runs do not count here
const DAY = "2026-12-10";

test("one gym can't see or touch another gym's records", async () => {
  const A = await newGym("Alpha Gym"), B = await newGym("Beta Gym");
  const id = await A.db((tx) => s.addMember(tx, DAY, { key: key(), name: "Neha Joshi", phone: "9876543210", planId: A.monthly.id, expectPrice: 1500, paid: 0, mode: "", discount: null }));
  const code = (await A.db((tx) => s.getMember(tx, id)))!.code;
  assert.equal(await B.db((tx) => s.getMember(tx, id)), undefined);
  assert.equal((await B.db((tx) => s.checkIn(tx, { code }, { graceDays: 0, repeatScanHours: 2 }))).outcome, "unknown");
  await assert.rejects(B.db((tx) => s.editMember(tx, id, "Changed", "9876543210")), /can't be found/);
  await assert.rejects(B.db((tx) => s.collectDue(tx, DAY, { key: key(), memberId: id, amount: 100, mode: "UPI", expect: 1500 })), /can't be found/);
  await assert.rejects(B.db((tx) => s.addMember(tx, DAY, { key: key(), name: "Sam", phone: "9876543210", planId: A.monthly.id, expectPrice: 1500, paid: 0, mode: "", discount: null })), /Choose a plan/);
  await assert.rejects(B.db((tx) => tx`insert into expenses (gym_id, spent_on, type, amount, mode) values (${A.gymId}, ${DAY}, 'Rent', 1, 'UPI')`), /row-level security/);
  for (const t of ["members", "memberships", "payments", "checkins", "plans", "expenses", "images"]) {
    const rows = await B.db((tx) => tx`select gym_id from ${tx(t)}`);
    assert.ok(rows.every((r) => r.gym_id === B.gymId), t);
  }
  for (const t of ["gyms", "owners", "sessions", "requests"]) await assert.rejects(B.db((tx) => tx`select * from ${tx(t)}`), /permission denied/, t);
  // Every table that carries a gym id must be protected, including any added later.
  const open = await sql`select c.relname from pg_class c join pg_attribute t on t.attrelid = c.oid and t.attname = 'gym_id' where c.relkind = 'r' and not c.relrowsecurity and c.relname not in ('owners', 'sessions', 'requests')`;
  assert.deepEqual(open.map((r) => r.relname), []);
});
test("registering: same names get different links, one trial per email and phone", async () => {
  const one = await newGym("Zed’s Fitness 24"), two = await newGym("Zed’s Fitness 24"), hindi = await newGym("शक्ति जिम");
  assert.match(one.slug, /^zeds-fitness-24/); assert.notEqual(one.slug, two.slug); assert.match(hindi.slug, /^gym/);
  const again = { owner: "X Y", phone: one.phone, email: "new@example.test", password: "correct-horse", gym: "Other", area: "Nagole", city: "Hyderabad", opens: "05:30", closes: "22:00", style: "iron", color: "#123456", logo: null };
  await assert.rejects(a.registerGym(again), /mobile number already/);
  await assert.rejects(a.registerGym({ ...again, phone: "9000000001", email: one.email.toUpperCase() }), /email already/);
  await assert.rejects(a.registerGym({ ...again, phone: "9000000001", logo: "data:image/svg+xml;base64,PHN2Zz4=" }), /PNG/);
  await assert.rejects(a.registerGym({ ...again, phone: "9000000001", logo: "data:image/png;base64,PHN2Zz4=" }), /PNG/);
});
test("sign in, sessions, password change and reset", async () => {
  const g = await newGym();
  await assert.rejects(a.signIn(g.email, "wrong-password", HERE), /isn't right/);
  const me = await a.signIn(g.email.toUpperCase(), "correct-horse", HERE);
  assert.equal(me.slug, g.slug);
  const { token } = await a.openSession("owner", me.ownerId, me.gymId);
  const session = (await a.readSession(token))!;
  assert.equal(session.gym.id, g.gymId);
  assert.equal(await a.isAdminToken(token), false);
  assert.equal(await a.readSession("made-up"), null);
  const other = await a.openSession("owner", me.ownerId, me.gymId);
  await a.changePassword({ ownerId: me.ownerId! }, "correct-horse", "battery-staple", session.tokenHash);
  assert.equal(await a.readSession(other.token), null, "other devices are signed out");
  const reset = await a.makeReset(g.gymId);
  assert.equal(await a.readSession(reset), null, "a reset link is not a sign-in");
  await a.useReset(reset, "third-password");
  await assert.rejects(a.useReset(reset, "fourth-password"), /used/);
  assert.equal(await a.readSession(token), null);
  await a.signIn(g.email, "third-password", HERE);
  for (let i = 0; i < 8; i++) await a.signIn(g.email, "nope-nope", HERE).catch(() => {});
  await assert.rejects(a.signIn(g.email, "third-password", HERE), /Too many/);
});
test("owner PIN locks after five wrong tries", async () => {
  const g = await newGym();
  await assert.rejects(a.setPin(g.gymId, "12"), /4 to 6/);
  await a.setPin(g.gymId, "4821");
  const [gym] = await sql<a.Gym[]>`select * from gyms where id = ${g.gymId}`;
  await a.checkPin(gym, "4821");
  for (let i = 0; i < 5; i++) await assert.rejects(a.checkPin(gym, "0000"));
  await assert.rejects(a.checkPin(gym, "4821"), /Too many/);
});
test("trial, activation, pause and website rules", async () => {
  const now = new Date("2026-12-10T10:00:00Z"), ends = (h: number) => ({ plan: "trial" as const, paused: false, trial_ends_at: new Date(now.getTime() + h * 36e5) });
  assert.deepEqual([access(ends(1), now).canWrite, access(ends(1), now).daysLeft], [true, 1]);
  assert.equal(access(ends(0), now).canWrite, false);
  assert.equal(access({ ...ends(-99), plan: "basic" }, now).canWrite, true);
  assert.equal(access({ ...ends(9), paused: true }, now).canWrite, false);
  const g = await newGym(), read = async () => (await sql<a.Gym[]>`select * from gyms where id = ${g.gymId}`)[0];
  assert.equal(access(await read()).daysLeft, 7);
  await assert.rejects(a.setSite(g.gymId, true), /Basic plan/);
  await sql`update gyms set trial_ends_at = now() - interval '3 days' where id = ${g.gymId}`;
  await a.extendTrial(g.gymId, 3);
  assert.equal(access(await read()).daysLeft, 3, "an ended trial is extended from today");
  await assert.rejects(a.setPlan(g.gymId, "gold", "2030-01-01")); await assert.rejects(a.setPlan(g.gymId, "basic", "2020-01-01"));
});
test("text is readable in every style with difficult colours, and exports are safe", () => {
  for (const style of Object.keys(STYLES)) for (const color of ["#ffff00", "#000000", "#ffffff", "#0000ff", "#7f7f7f", "#f5b301", "#e4002b"]) {
    const v = themeVars(style, color), ok = (x: string, y: string) => assert.ok(contrast(v[x], v[y]) >= 4.5, `${style} ${color} ${x} on ${y}`);
    ok("--on-accent", "--accent");
    for (const bg of ["--bg", "--surface", "--raised"]) for (const t of ["--accent-text", "--text", "--muted"]) ok(t, bg);
    for (const bg of ["--bg", "--surface", "--raised"]) for (const t of ["--good", "--warn", "--bad"]) ok(t, bg);
  }
  assert.match(csv([["=1+1", 5, 'a"b']]), /"'=1\+1","5","a""b"/);
});
