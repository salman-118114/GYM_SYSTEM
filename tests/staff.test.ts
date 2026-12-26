import "./fake";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { inGym, sql } from "../lib/db";
import * as s from "../lib/store";
import * as a from "../lib/accounts";
import * as st from "../lib/staff";
import * as al from "../lib/alerts";
import { createPublicKey, verify } from "node:crypto";
import { seal, unseal } from "../lib/secret";
import { addDays, today } from "../lib/rules";
after(finish);
const premium = (id: string) => a.setPlan(id, "premium", addDays(today(), 60));
const HERE = `staff-test-${Date.now()}`; // its own visitor, so sign-in limits from other tests do not count here
const phone = () => "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const gymOf = async (id: string) => (await sql<a.Gym[]>`select * from gyms where id = ${id}`)[0];

test("clearing the scanned-twice alert keeps the scans, and a new scan brings it back", async () => {
  const g = await newGym(), rules = { graceDays: 0, repeatScanHours: 2 }, t0 = new Date(), at = (min: number) => new Date(t0.getTime() + min * 6e4), day = "2026-12-10", base = new Date("2026-12-10T06:00:00Z"), t = (min: number) => new Date(base.getTime() + min * 6e4); void at;
  const id = await g.db((tx) => s.addMember(tx, day, { key: key(), name: "Neha Joshi", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 1500, mode: "UPI", discount: null }));
  const scan = (min: number) => g.db((tx) => s.checkIn(tx, { id }, rules, t(min), day)), alert = async () => s.scannedTwice(await g.db((tx) => s.getVisits(tx, day)));
  await scan(0); assert.equal((await alert()).length, 0);
  await scan(10); await scan(20); assert.equal((await alert())[0].again.length, 2);
  await g.db((tx) => s.clearScans(tx, id, t(10))); assert.equal((await alert())[0].again.length, 1, "a scan the owner hadn't seen stays");
  await g.db((tx) => s.clearScans(tx, id, t(20))); assert.equal((await alert()).length, 0);
  assert.equal((await g.db((tx) => s.getVisits(tx, day))).length, 3, "the scans stay in the records");
  await scan(20.5); assert.equal((await alert())[0].again.length, 1, "scanning again brings it back, even within a minute");
  const other = await newGym("Other"); await other.db((tx) => s.clearScans(tx, id, t(99))); assert.equal((await alert()).length, 1, "another gym can't clear it");
  await assert.rejects(g.db((tx) => s.clearScans(tx, "x", t(1))), /can't be found/);
});
test("staff sign in with their number, only while they're switched on and the gym is on Premium", async () => {
  const g = await newGym(), p = phone(); await premium(g.gymId);
  await assert.rejects(st.saveStaff(g.gymId, { name: "R", phone: p, password: "front-desk-1", rights: [] }), /name/);
  await assert.rejects(st.saveStaff(g.gymId, { name: "Ravi", phone: "123", password: "front-desk-1", rights: [] }), /10-digit/);
  await assert.rejects(st.saveStaff(g.gymId, { name: "Ravi", phone: p, password: "short", rights: [] }), /8 characters/);
  await st.saveStaff(g.gymId, { name: "Ravi K", phone: "+91 " + p, password: "front-desk-1", rights: ["pay", "owner", "settings"] });
  const [row] = await st.getStaff(g.gymId); assert.deepEqual([...row.rights], ["pay"], "only real permissions are kept"); assert.ok(!("password_hash" in row));
  await assert.rejects(st.saveStaff(g.gymId, { name: "Copy", phone: p, password: "front-desk-1", rights: [] }), /already signs in/);
  const me = await a.signIn(p, "front-desk-1", HERE, g.slug); assert.equal(me.staffId, row.id); assert.equal(me.ownerId, null);
  const { token } = await a.openSession("staff", null, me.gymId, me.staffId), session = (await a.readSession(token))!; assert.equal(session.staff!.name, "Ravi K"); assert.equal(session.gym.id, g.gymId);
  assert.equal(await a.isAdminToken(token), false);
  await st.setStaffActive(g.gymId, row.id, false); assert.equal(await a.readSession(token), null, "signed out at once"); await assert.rejects(a.signIn(p, "front-desk-1", HERE), /switched off/); await assert.rejects(a.signIn(p, "wrong-pass", HERE), /isn't right/);
  await st.setStaffActive(g.gymId, row.id, true); const t2 = (await a.openSession("staff", null, me.gymId, me.staffId)).token; assert.ok(await a.readSession(t2));
  await a.setPlan(g.gymId, "basic", addDays(today(), 60)); assert.equal(await a.readSession(t2), null, "off on Basic"); await assert.rejects(a.signIn(p, "front-desk-1", HERE), /plan right now/);
  await premium(g.gymId); await a.changePassword({ staffId: row.id }, "front-desk-1", "my-own-secret", "keep"); await a.signIn(p, "my-own-secret", HERE); assert.equal(await a.readSession(t2), null);
  const B = await newGym("B gym"); await premium(B.gymId); await assert.rejects(st.setStaffActive(B.gymId, row.id, false), /can't be found/); await assert.rejects(st.saveStaff(B.gymId, { id: row.id, name: "Hack", phone: p, password: "", rights: [] }), /can't be found/);
  await assert.rejects(g.db((tx) => tx`select * from staff`), /permission denied/);
});
test("one number at two gyms, and owners with their mobile number", async () => {
  const A = await newGym("A gym"), B = await newGym("B gym"), p = phone(); await premium(A.gymId); await premium(B.gymId);
  for (const g of [A, B]) await st.saveStaff(g.gymId, { name: "Sana", phone: p, password: "same-password", rights: [] });
  assert.equal((await a.signIn(p, "same-password", HERE, A.slug)).gymId, A.gymId); assert.equal((await a.signIn(p, "same-password", HERE, B.slug)).gymId, B.gymId);
  assert.equal((await a.signIn(A.phone, "correct-horse", HERE)).ownerId !== null, true);
  await st.saveStaff(B.gymId, { name: "Owner of A", phone: A.phone, password: "correct-horse", rights: [] });
  assert.ok((await a.signIn(A.phone, "correct-horse", HERE, A.slug)).ownerId); assert.ok((await a.signIn(A.phone, "correct-horse", HERE, B.slug)).staffId);
});
test("who saved it is kept with the payment, discount and expense", async () => {
  const g = await newGym(), day = today();
  const id = await inGym(g.gymId, (tx) => s.addMember(tx, day, { key: key(), name: "Neha Joshi", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 500, mode: "Cash", discount: { price: 1200, reason: "Student" } }), "Ravi K");
  await inGym(g.gymId, (tx) => s.addExpense(tx, day, ["Rent"], { key: key(), type: "Rent", note: "", amount: 100, mode: "Cash" }), "Asha Rao");
  await g.db((tx) => s.collectDue(tx, day, { key: key(), memberId: id, amount: 100, mode: "UPI", expect: 700 }));
  const h = await g.db((tx) => s.memberHistory(tx, id)); assert.deepEqual(h.paid.map((p) => p.saved_by), [null, "Ravi K"]); assert.equal(h.sold[0].saved_by, "Ravi K");
  assert.equal((await g.db((tx) => s.getExpenses(tx, day, "9999-01-01")))[0].saved_by, "Asha Rao");
});
test("the website question comes after 3 days, then weekly, and stops for good", async () => {
  const g = await newGym(), days = async () => { const at = (await gymOf(g.gymId)).ask_site_at; return at && Math.round((at.getTime() - Date.now()) / 864e5); };
  assert.equal(await days(), 3); await a.answerSite(g.gymId, true); assert.equal(await days(), 7); await a.answerSite(g.gymId, false); assert.equal(await days(), null);
});
test("a request reaches our devices without any names in it, and dead devices are dropped", async () => {
  const seen: { to: string; auth: string; body: unknown }[] = [], before = globalThis.fetch, mark = `${Date.now()}`, dead = `https://push.example/dead-${mark}`, live = `https://push.example/live-${mark}`;
  await assert.rejects(al.addDevice("http://push.example/x"), /can't get alerts/); await assert.rejects(al.addDevice("nonsense"), /can't get alerts/);
  await al.addDevice(live); await al.addDevice(live); await al.addDevice(dead);
  globalThis.fetch = (async (to: string, init: RequestInit) => { seen.push({ to, auth: (init.headers as Record<string, string>).Authorization, body: init.body }); return new Response(null, { status: to === dead ? 410 : 201 }); }) as typeof fetch;
  const g = await newGym();
  try {
    await a.addRequest("premium", { gymId: g.gymId, name: "Asha Rao", phone: g.phone, gymName: "QA", note: "first" });
    for (let i = 0; i < 100 && (await sql`select 1 from admin_devices where endpoint = ${dead}`).length; i++) await new Promise((r) => setTimeout(r, 20));
    const mine = seen.filter((x) => x.to === live); assert.equal(mine.length, 1); assert.equal(mine[0].body, undefined);
    const [, head, body, sig, pub] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(mine[0].auth)!, raw = Buffer.from(pub, "base64url"), k = await al.alertKey(); assert.equal(pub, k); assert.equal(raw.length, 65);
    const open = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") } }); assert.ok(verify("sha256", Buffer.from(`${head}.${body}`), { key: open, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"))); assert.equal(JSON.parse(Buffer.from(body, "base64url").toString()).aud, "https://push.example");
    assert.equal((await sql`select 1 from admin_devices where endpoint = ${dead}`).length, 0); assert.equal((await sql`select 1 from admin_devices where endpoint = ${live}`).length, 1);
    await a.addRequest("premium", { gymId: g.gymId, name: "Asha Rao", phone: g.phone, gymName: "QA", note: "second" }); const rows = await sql`select note from requests where gym_id = ${g.gymId}`; assert.deepEqual(rows.map((r) => r.note), ["second"], "asking again updates the same line");
    await new Promise((r) => setTimeout(r, 100));
  } finally { globalThis.fetch = before; await al.removeDevice(live); await al.removeDevice(dead); }
  await assert.rejects(g.db((tx) => tx`select * from server_keys`), /permission denied/); await assert.rejects(g.db((tx) => tx`select * from admin_devices`), /permission denied/);
});
test("saved keys are locked", () => { const x = seal("secret-key"); assert.ok(!x.includes("secret")); assert.equal(unseal(x), "secret-key"); assert.notEqual(seal("secret-key"), x); assert.throws(() => unseal(x.slice(0, -3) + "AAA")); });
