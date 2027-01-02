import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as c from "../lib/club";
import * as s from "../lib/store";
import { days, planEnd, stateOf, tally, weekday, type ClubPlan } from "../lib/club-rules";
import { addDays, today } from "../lib/rules";
import { scan } from "../app/gate/[token]/actions";
const phones: string[] = [], from = "test-" + key(); // a new address each run, so repeated runs don't lock each other out
after(async () => { if (phones.length) await sql`delete from club_people where phone in ${sql(phones)}`; await finish(); });
const phone = () => { const p = "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"); phones.push(p); return p; };
const joined = async (name = "Ravi Kumar") => { const p = phone(), token = await c.join({ name, phone: p, password: "correct-horse" }); return { phone: p, token, me: (await c.personBy(token))! }; };
const plan = (x: Partial<ClubPlan> = {}): ClubPlan => ({ fee: 3000, starts: "2027-01-01", ends: "2027-01-30", rest: [], counted_from: "2027-01-01", before: 0, ...x });
const adds = (p: ClubPlan, t: ReturnType<typeof tally>) => { assert.equal(t.cut + t.usedMoney + t.left, p.fee); assert.ok(t.cut >= 0 && t.usedMoney >= 0 && t.left >= 0); };

test("the fee is split by day, and a missed day is cut only when it is over", () => {
  const p = plan(), first = tally(p, new Set(), "2027-01-01");
  assert.deepEqual([first.perDay, first.cut, first.left], [100, 0, 3000]);
  assert.equal(stateOf(p, new Set(), "2027-01-01", "2027-01-01"), "today");
  const t = tally(p, new Set(["2027-01-02", "2027-01-04"]), "2027-01-05");
  assert.deepEqual([t.cut, t.usedMoney, t.left, t.visits, t.perVisit, t.nextVisit, t.streak], [200, 200, 2600, 2, 1500, 1000, 1]); adds(p, t);
  const end = tally(p, new Set(["2027-01-02"]), "2027-02-10"); assert.deepEqual([end.over, end.left, end.cut, end.usedMoney], [true, 0, 2900, 100]);
  const wait = tally(p, new Set(), "2026-12-20"); assert.deepEqual([wait.early, wait.cut, wait.left], [true, 0, 3000]);
});
test("rest days cost nothing, and a visit on one still counts as a visit", () => {
  const p = plan({ rest: [0] }), sunday = days(p.starts, p.ends).find((d) => weekday(d) === 0)!, t = tally(p, new Set([sunday]), addDays(p.ends, 1));
  assert.equal(t.total, 26); assert.equal(t.missed, 26); assert.deepEqual([t.visits, t.used], [1, 0]); adds(p, t);
  assert.equal(stateOf(p, new Set(), sunday, "2027-02-01"), "rest");
});
test("days before joining use the number given, and every odd amount still adds up", () => {
  const t = tally(plan({ counted_from: "2027-01-11", before: 4 }), new Set(["2027-01-11"]), "2027-01-11"); assert.deepEqual([t.used, t.missed, t.visits, t.streak], [5, 6, 5, 1]);
  for (const fee of [100, 101, 999, 6999, 500000]) for (const n of [0, 1, 7, 29, 40]) { const p = plan({ fee, ends: "2027-12-31", rest: [0, 3] }); adds(p, tally(p, new Set(days(p.starts, p.ends).filter((_, i) => i % 3 === 0)), addDays(p.starts, n * 9))); }
});
test("plans of some months end the day before, also at the end of a short month", () => { assert.deepEqual([planEnd("2027-01-01", 1), planEnd("2027-01-31", 1), planEnd("2027-01-15", 12), planEnd("2027-11-30", 3)], ["2027-01-31", "2027-02-27", "2028-01-14", "2028-02-28"]); });

test("joining and signing in refuse wrong details, and lock after too many tries", async () => {
  const a = await joined("ravi kumar"); assert.equal(a.me.name, "Ravi Kumar"); assert.match(a.me.code, /^[A-Z0-9]{12}$/);
  await assert.rejects(c.join({ name: "Ravi", phone: "+91 " + a.phone, password: "another-one" }), /already in the Club/);
  await assert.rejects(c.join({ name: "Ravi", phone: "123", password: "another-one" }), /10-digit/); await assert.rejects(c.join({ name: "Ravi", phone: "9876543210", password: "short" }), /8 characters/);
  assert.ok(await c.personBy(await c.enter(a.phone, "correct-horse", from)));
  await c.leave(a.token); assert.equal(await c.personBy(a.token), null);
  for (let i = 0; i < 8; i++) await assert.rejects(c.enter(a.phone, "wrong-password", from), /isn't right/);
  await assert.rejects(c.enter(a.phone, "correct-horse", from), /Too many tries/);
});
test("a plan is checked, and correcting it keeps the days already counted", async () => {
  const { me } = await joined(), day = "2027-03-10", f = { fee: 3000, starts: "2027-03-01", ends: "2027-03-30", rest: [], before: 3, fresh: true };
  for (const [x, why] of [[{ fee: 50 }, /₹100/], [{ fee: NaN }, /₹100/], [{ ends: "2027-02-01" }, /before the start/], [{ starts: "2027-02-31" }, /start and end/], [{ before: 10 }, /0 to 9/], [{ before: -1 }, /0 to 9/], [{ rest: [0, 1, 2, 3, 4, 5, 6] }, /no gym days/], [{ ends: "2031-01-01" }, /3 years/]] as const) await assert.rejects(c.savePlan(me.id, { ...f, ...x, rest: [...((x as unknown as { rest?: number[] }).rest ?? [])] }, day), why);
  await assert.rejects(c.mark(me.id, "today", true, day), /isn't in your plan/);
  await c.savePlan(me.id, f, day); await assert.rejects(c.mark(me.id, "yesterday", true, day), /isn't in your plan/, "days before joining can't be tapped");
  await c.mark(me.id, "today", true, day); await c.mark(me.id, "today", true, day); await c.mark(me.id, "yesterday", true, "2027-03-12");
  await c.savePlan(me.id, { ...f, fee: 6000, fresh: false }, "2027-03-12");
  const p = await c.planOf(me.id), { went } = await c.daysWent(me), t = tally(p, went, "2027-03-12");
  assert.equal(p.counted_from, day); assert.deepEqual([t.visits, t.used, t.missed, t.perDay], [5, 5, 6, 200]);
  await c.mark(me.id, "today", false, day); assert.equal((await c.daysWent(me)).went.size, 1);
  await assert.rejects(c.mark(me.id, "today", true, "2027-04-01"), /isn't in your plan/);
});
test("a Club QR opens a gate only with that gym's own pass, and the scan counts as a visit", async () => {
  const g = await newGym(), other = await newGym("Other Gym"), id = await g.db((tx) => s.addMember(tx, today(), { key: key(), name: "Rohit Verma", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 1500, mode: "UPI", discount: null }));
  const [{ gate_token: gate }] = await sql`select gate_token from gyms where id = ${g.gymId}`, [{ gate_token: gate2 }] = await sql`select gate_token from gyms where id = ${other.gymId}`, [{ code }] = await sql`select code from members where id = ${id}`;
  const a = await joined("Rohit Verma"), b = await joined("Someone Else"), qr = `https://racklane.spartalabs.in/c/${a.me.code}`;
  assert.deepEqual(await scan(gate, qr), { outcome: "club", first: "Rohit", mark: "RV" }); assert.equal((await sql`select 1 from checkins where member_id = ${id}`).length, 0);
  await assert.rejects(c.addPass(a.me.id, "https://x.test/p/NOSUCHCODE12"), /isn't a gym pass/); await assert.rejects(c.addPass(a.me.id, qr), /isn't a gym pass/);
  await c.addPass(a.me.id, `https://racklane.spartalabs.in/p/${code}`); await assert.rejects(c.addPass(b.me.id, code), /already added/);
  const known = await c.fromGym(id); assert.deepEqual([known?.fee, known?.starts, known?.before], [1500, today(), 0]);
  assert.equal((await scan(gate2, qr)).outcome, "club", "another gym's gate doesn't let them in");
  assert.equal((await scan(gate, qr.replace(/[^a-z0-9]/gi, ""))).outcome, "good", "a USB scanner drops the slashes"); assert.equal((await scan(gate, code)).outcome, "repeat");
  const me = (await c.personBy(a.token))!; assert.equal(me.gym, "Test Gym"); assert.deepEqual([...(await c.daysWent(me)).gate], [today()]);
  // The gym gives a new pass: the old link stops working, and the real member can add the new one.
  await g.db((tx) => s.replaceCode(tx, id)); assert.equal((await scan(gate, qr)).outcome, "club"); assert.equal((await c.personBy(a.token))!.gym, null);
  const [{ code: fresh }] = await sql`select code from members where id = ${id}`; await c.addPass(b.me.id, fresh); assert.equal((await c.personBy(b.token))!.gym, "Test Gym");
});
test("a gym's own role can't read the Club, a password link works once, and deleting removes everything", async () => {
  const g = await newGym(), a = await joined();
  for (const t of ["club_people", "club_plans", "club_visits", "club_sessions"]) await assert.rejects(g.db((tx) => tx`select * from ${tx(t)}`), /permission denied/);
  const link = await c.resetLink(a.phone); assert.equal(await c.personBy(link), null, "a password link is not a sign-in");
  await c.useClubReset(link, "brand-new-pass"); assert.equal(await c.personBy(a.token), null); await assert.rejects(c.useClubReset(link, "brand-new-pass"), /used or is too old/);
  assert.ok(await c.enter(a.phone, "brand-new-pass", from)); await assert.rejects(c.resetLink("9000000001"), /Nobody/);
  await c.savePlan(a.me.id, { fee: 1000, starts: today(), ends: addDays(today(), 29), rest: [], before: 0, fresh: true }); await c.mark(a.me.id, "today", true); await c.removePerson(a.me.id);
  assert.equal((await sql`select 1 from club_plans where person_id = ${a.me.id} union all select 1 from club_visits where person_id = ${a.me.id}`).length, 0); assert.equal(await c.publicPerson(a.me.code), undefined);
});
