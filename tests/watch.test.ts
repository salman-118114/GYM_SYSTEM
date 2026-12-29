import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { inGym, sql } from "../lib/db";
import * as s from "../lib/store";
import { addDays, slowingDown, type Member, type Rhythm } from "../lib/rules";
import { alertsFrom, getNight, moneyAlerts, nightText, paidAfterReminder } from "../lib/watch";
after(finish);
const day = "2026-12-20", BILLER = undefined;
type G = Awaited<ReturnType<typeof newGym>>;
const add = (g: G, name: string, paid = 1500, on = day, discount: s.Discount = null) => g.db((tx) => s.addMember(tx, on, { key: key(), name, phone: "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"), planId: g.monthly.id, expectPrice: 1500, paid, mode: "Cash", discount }, BILLER));
const m = (id: string, x: Partial<Member> = {}) => ({ id, name: id, ends: "2027-02-01", joined_on: "2026-10-01", seen_on: "2026-12-19", freeze_from: null, freeze_to: null, due: 0, ...x }) as Member;
const full = { before: 28, lately: 14 }, came = (id: string, before: number, lately: number) => ({ member_id: id, before, lately });

test("only regulars who come half as often or less are listed, biggest drop first", () => {
  const members = ["steady", "half", "gone", "rare", "over", "edge"].map((x) => m(x, x === "over" ? { ends: "2026-12-10" } : {})), r: Rhythm = { opened: full, away: [], visits: [came("steady", 20, 9), came("half", 12, 3), came("gone", 24, 0), came("rare", 7, 0), came("over", 20, 0), came("edge", 20, 6)] };
  const got = slowingDown(members, r, day, 7); assert.equal(got.ready, true);
  assert.deepEqual(got.rows.map((x) => [x.member.id, x.days, x.usual]), [["gone", 0, 12], ["half", 3, 6]]);
});
test("frozen and absent members, holidays and new gyms don't raise false alarms", () => {
  const visits = [came("a", 24, 2)], one = (x: Partial<Rhythm>, who = m("a")) => slowingDown([who], { opened: full, away: [], visits, ...x }, day, 7);
  assert.equal(one({}).rows.length, 1); assert.equal(one({ away: ["a"] }).rows.length, 0, "was on a freeze");
  assert.equal(one({}, m("a", { seen_on: "2026-12-08" })).rows.length, 0, "already on the absent list");
  assert.equal(one({ opened: { before: 28, lately: 7 }, visits: [came("a", 14, 1)] }).rows.length, 1); assert.equal(one({ opened: { before: 28, lately: 7 }, visits: [came("a", 14, 2)] }).rows.length, 0, "the gym was shut for a week");
  assert.deepEqual(one({ opened: { before: 10, lately: 14 } }), { ready: false, rows: [] }); assert.equal(one({ opened: { before: 28, lately: 3 } }).ready, false);
});
test("visits are counted once a day, in Indian time, without today", async () => {
  const g = await newGym(), id = await add(g, "Asha Rao", 1500, "2026-11-01");
  const scan = (at: string, result = "good") => inGym(g.gymId, (tx) => tx`insert into checkins (gym_id, member_id, at, result) values (${g.gymId}, ${id}, ${new Date(at)}, ${result})`);
  // Two scans on 1 Dec, one just after midnight on 6 Dec in India (still the 5th in UTC), one refused, one today and one too old.
  for (const [at, r] of [["2026-12-01T01:00:00Z"], ["2026-12-01T12:00:00Z"], ["2026-12-05T19:00:00Z"], ["2026-12-10T05:00:00Z", "expired"], ["2026-12-20T05:00:00Z"], ["2026-11-07T10:00:00Z"]] as [string, string?][]) await scan(at, r);
  const r = await g.db((tx) => s.getRhythm(tx, day)); assert.deepEqual(r.visits, [came(id, 1, 1)]); assert.deepEqual(r.opened, { before: 1, lately: 1 });
  const other = await newGym(); assert.deepEqual((await other.db((tx) => s.getRhythm(tx, day))).visits, [], "another gym's visits stay hidden");
});
test("money alerts: cash that doesn't match and big discounts, for a week", async () => {
  const g = await newGym(); await add(g, "Big Cut", 1200, day, { price: 1200, reason: "Student" }); await add(g, "Small Cut", 1300, day, { price: 1300, reason: "Student" });
  await g.db((tx) => s.closeDay(tx, day, { counted: 2300, leave: 0, reason: "Gave change", expect: 2500 }));
  const got = await g.db((tx) => moneyAlerts(tx, day, 20)); assert.equal(got.length, 2);
  assert.ok(got.some((x) => x.title === "Cash was ₹200 short" && x.text.includes("Gave change"))); assert.ok(got.some((x) => x.title === "₹300 off for Big Cut" && x.text.startsWith("20% off")));
  assert.equal((await g.db((tx) => moneyAlerts(tx, addDays(day, 6), 20))).length, 2); assert.equal((await g.db((tx) => moneyAlerts(tx, addDays(day, 7), 20))).length, 0);
  const c = { day, opening: 0, cash_in: 500, cash_out: 100, leave: 0, reason: "" }; assert.equal(alertsFrom([{ ...c, counted: 400 }], [], day, 20).length, 0);
  assert.notEqual(alertsFrom([{ ...c, counted: 390 }], [], day, 20)[0].key, alertsFrom([{ ...c, counted: 380 }], [], day, 20)[0].key, "a new count is a new alert");
});
test("only money that follows a reminder counts as brought in", async () => {
  const g = await newGym(), due = await add(g, "Due Paid", 500), quiet = await add(g, "Not Reminded", 500), ended = await add(g, "Came Back", 1500, addDays(day, -35)), later = addDays(day, 3), sum = () => g.db((tx) => paidAfterReminder(tx, "2026-12-01", "2027-01-01"));
  assert.deepEqual(await sum(), { amount: 0, members: 0 });
  await g.db((tx) => s.markReminded(tx, day, due, "due")); await g.db((tx) => s.markReminded(tx, day, due, "due")); await g.db((tx) => s.markReminded(tx, day, ended, "ended"));
  assert.deepEqual(await sum(), { amount: 0, members: 0 }, "money paid before the reminder doesn't count");
  for (const id of [due, quiet]) { const x = (await g.db((tx) => s.getMember(tx, id)))!; const [ms] = await inGym(g.gymId, (tx) => tx`select id from memberships where member_id = ${id}`); await inGym(g.gymId, (tx) => tx`insert into payments (gym_id, member_id, membership_id, amount, mode, paid_on) values (${g.gymId}, ${id}, ${ms.id}, ${x.due}, 'UPI', ${later})`); }
  assert.deepEqual(await sum(), { amount: 1000, members: 1 });
  await g.db((tx) => s.renew(tx, later, { key: key(), memberId: ended, planId: g.monthly.id, expectPrice: 1500, expectUntil: addDays(later, 30), paid: 1500, mode: "UPI", discount: null }, BILLER));
  assert.deepEqual(await sum(), { amount: 2500, members: 2 });
  await sql`update reminder_log set sent_on = ${addDays(later, -15)} where gym_id = ${g.gymId}`; assert.deepEqual(await sum(), { amount: 0, members: 0 }, "15 days is too late");
});
test("the night report is ready only after closing, and adds up", async () => {
  const g = await newGym(); await add(g, "Asha Rao", 1000); await add(g, "Ends Soon", 1500, addDays(day, -29));
  assert.equal(await g.db((tx) => getNight(tx, day)), null); const d = await g.db((tx) => s.getDrawer(tx, day));
  await g.db((tx) => s.closeDay(tx, day, { counted: d.expected - 50, leave: 0, reason: "Tea", expect: d.expected }));
  const text = nightText("Iron", (await g.db((tx) => getNight(tx, day)))!);
  for (const line of ["Collected: ₹1,000 (Cash ₹1,000)", "Cash drawer: ₹50 short (Tea)", "Joined: 1, renewed: 0", "Still to collect: ₹500 from 1 member", "Plans ending tomorrow: Ends Soon", "Came in: 0 members"]) assert.ok(text.includes(line), `${line}\n---\n${text}`);
  assert.equal(await g.db((tx) => getNight(tx, addDays(day, 1))), null, "yesterday's closing isn't tonight's report");
});
