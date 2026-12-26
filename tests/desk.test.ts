import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as s from "../lib/store";
import * as b from "../lib/bills";
import * as e from "../lib/enquiries";
import { addDays, canRenew, daysLeft, followLists, gstIn, gstinProblem, isFrozen, planLeft, statusOf, yearOf } from "../lib/rules";
after(finish);
const day = "2026-12-10", rules = { graceDays: 0, repeatScanHours: 2 }, REASONS = ["Travelling"];
const at = (d: string) => new Date(`${d}T06:00:00Z`);
const GYM: b.Biller = { name: "Iron", legal: "", address: "Nagole, Hyderabad", phone: "9876500000", gstin: "" }, GST: b.Biller = { ...GYM, legal: "Iron Fitness Pvt Ltd", gstin: "27AAPFU0939F1ZV" };
async function member(g: Awaited<ReturnType<typeof newGym>>, biller?: b.Biller, paid = 1500, on = day, discount: s.Discount = null) {
  const k = key(), id = await g.db((tx) => s.addMember(tx, on, { key: k, name: "Asha Rao", phone: "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"), planId: g.monthly.id, expectPrice: 1500, paid, mode: "UPI", discount }, biller));
  return { id, k, me: async () => (await g.db((tx) => s.getMember(tx, id)))! };
}
const freeze = (g: Awaited<ReturnType<typeof newGym>>, m: { id: string; me: () => Promise<{ ends: string }> }, from: string, days: number, on = day, most = 30) => m.me().then((x) => g.db((tx) => s.freezePlan(tx, on, most, REASONS, { key: key(), memberId: m.id, from, days, reason: "Travelling", expectEnds: x.ends })));

test("a freeze moves the end date, holds the days left, and hides the member from reminders", async () => {
  const g = await newGym(), m = await member(g), ends = addDays(day, 30);
  assert.equal(await freeze(g, m, "2026-12-15", 10), addDays(ends, 10));
  const x = await m.me(); assert.equal(x.ends, addDays(ends, 10)); assert.deepEqual([x.freeze_from, x.freeze_to], ["2026-12-15", "2026-12-25"]);
  assert.equal(isFrozen(x, "2026-12-14"), false); assert.equal(isFrozen(x, "2026-12-15"), true); assert.equal(isFrozen(x, "2026-12-24"), true); assert.equal(isFrozen(x, "2026-12-25"), false);
  assert.equal(daysLeft(x, "2026-12-15"), daysLeft(x, "2026-12-24"), "the days stand still"); assert.equal(daysLeft(x, "2026-12-25"), 25);
  assert.equal(statusOf(x, "2026-12-20", 0).text, "Frozen until 25 Dec"); assert.ok(planLeft(x, "2026-12-20", [{ id: x.plan_id, days: 30 }]) < 1);
  assert.equal(followLists([x], "2026-12-24", 7).absent.length, 0); assert.equal(followLists([x], "2026-12-26", 7).absent.length, 0, "back for a day isn't absent"); assert.equal(followLists([x], "2027-01-02", 7).absent.length, 1);
  assert.equal((await g.db((tx) => s.memberHistory(tx, m.id))).sold[0].ends, x.ends);
});
test("coming back early ends the freeze at the gate, and only the days away are added", async () => {
  const g = await newGym(), m = await member(g), ends = addDays(day, 30); await freeze(g, m, "2026-12-12", 20);
  const r = await g.db((tx) => s.checkIn(tx, { id: m.id }, rules, at("2026-12-17"), "2026-12-17"));
  assert.equal(r.outcome, "good"); assert.equal(r.unfroze, true);
  const x = await m.me(); assert.equal(x.ends, addDays(ends, 5)); assert.equal(isFrozen(x, "2026-12-17"), false);
  assert.equal((await g.db((tx) => s.checkIn(tx, { id: m.id }, rules, at("2026-12-18"), "2026-12-18"))).unfroze, undefined);
  assert.equal(await g.db((tx) => s.endFreeze(tx, "2026-12-18", m.id)), false, "nothing left to end");
  // The 5 days used count towards the most allowed, the 15 not used don't.
  assert.equal(await g.db((tx) => s.freezeUsed(tx, m.id)), 5); await assert.rejects(freeze(g, m, "2026-12-19", 26, "2026-12-18"), /1 to 25/); await freeze(g, m, "2026-12-19", 25, "2026-12-18"); assert.equal((await m.me()).ends, addDays(ends, 30));
});
test("a freeze that hasn't started can be cancelled and leaves nothing behind", async () => {
  const g = await newGym(), m = await member(g), before = await m.me(); await freeze(g, m, "2026-12-20", 7);
  await assert.rejects(freeze(g, m, "2027-01-01", 3), /already has a freeze/);
  assert.equal(await g.db((tx) => s.endFreeze(tx, day, m.id)), true); const x = await m.me();
  assert.equal(x.ends, before.ends); assert.equal(x.freeze_from, null); assert.equal((await g.db((tx) => s.memberHistory(tx, m.id))).freezes.length, 0);
});
test("freezes that don't make sense are refused", async () => {
  const g = await newGym(), m = await member(g);
  await assert.rejects(freeze(g, m, addDays(day, -1), 5), /Start today/); await assert.rejects(freeze(g, m, addDays(day, 31), 5), /Start today/); await assert.rejects(freeze(g, m, "nope", 5), /Start today/);
  for (const n of [0, -3, 1.5, 31, NaN]) await assert.rejects(freeze(g, m, day, n), /number of days/, String(n));
  await assert.rejects(freeze(g, m, day, 5, day, 0), /switched off/);
  await g.db((tx) => s.checkIn(tx, { id: m.id }, rules, at(day), day)); await assert.rejects(freeze(g, m, day, 5), /already come in today/);
  const late = addDays(day, 40); await assert.rejects(freeze(g, m, late, 5, late), /plan ends before/);
  await assert.rejects(g.db((tx) => s.freezePlan(tx, day, 30, REASONS, { key: key(), memberId: m.id, from: addDays(day, 1), days: 5, reason: "", expectEnds: addDays(day, 30) })), /reason/);
  await assert.rejects(g.db((tx) => s.freezePlan(tx, day, 30, REASONS, { key: key(), memberId: m.id, from: addDays(day, 1), days: 5, reason: "Travelling", expectEnds: day })), /just changed/);
  const other = await newGym("Other"); await assert.rejects(other.db((tx) => s.endFreeze(tx, day, m.id)), /can't be found/);
  assert.equal((await m.me()).ends, addDays(day, 30));
});
test("a frozen plan can't be renewed until it runs again, and the new plan keeps the extra days", async () => {
  const g = await newGym(), m = await member(g), last = addDays(day, 28); await freeze(g, m, last, 3, last);
  assert.equal(canRenew(await m.me(), last), false);
  await assert.rejects(g.db(async (tx) => s.renew(tx, last, { key: key(), memberId: m.id, planId: g.monthly.id, paid: 1500, mode: "UPI", discount: null, expectPrice: 1500, expectUntil: addDays(day, 63) })), /just changed/);
  const back = addDays(day, 31); await g.db((tx) => s.renew(tx, back, { key: key(), memberId: m.id, planId: g.monthly.id, paid: 1500, mode: "UPI", discount: null, expectPrice: 1500, expectUntil: addDays(day, 63) }));
  assert.equal((await m.me()).ends, addDays(day, 63)); assert.equal(await g.db((tx) => s.freezeUsed(tx, m.id)), 0, "a new plan starts with its own allowance");
  const f = await g.db((tx) => s.monthFigures(tx, "2027-01", "2027-01-31")); assert.equal(f.ended, 0);
});

async function trainer(g: Awaited<ReturnType<typeof newGym>>) { await g.db((tx) => s.savePlans(tx, [{ name: "PT 1 month", days: 30, price: 5000 }], "training")); return (await g.db(s.getPackages))[0]; }
const sell = (g: Awaited<ReturnType<typeof newGym>>, id: string, pt: s.Plan, more: Partial<s.Training> = {}, on = day, biller?: b.Biller) => g.db((tx) => s.sellTraining(tx, on, ["Ravi", "Sana"], { key: key(), memberId: id, planId: pt.id, trainer: "Ravi", paid: 5000, mode: "Cash", discount: null, expectPrice: 5000, expectUntil: addDays(on, 30), ...more }, biller));
test("personal training has its own end date and never opens the gate", async () => {
  const g = await newGym(), pt = await trainer(g), m = await member(g), on = addDays(day, 20);
  assert.equal((await g.db(s.getPlans)).length, 4, "packages stay out of the gym plans"); assert.equal((await g.db(s.getPackages)).length, 1);
  await sell(g, m.id, pt, { paid: 2000 }, on); const x = await m.me();
  assert.equal(x.ends, addDays(day, 30)); assert.equal(x.plan_name, "Monthly"); assert.deepEqual([x.pt_plan, x.pt_trainer, x.pt_ends, x.due], ["PT 1 month", "Ravi", addDays(on, 30), 3000]);
  assert.equal((await g.db((tx) => s.checkIn(tx, { id: m.id }, rules, at(addDays(day, 35)), addDays(day, 35)))).outcome, "bad");
  const f = await g.db((tx) => s.monthFigures(tx, "2026-12", "2027-02-20")); assert.deepEqual([f.joined, f.renewed, f.collected], [1, 0, 3500]); assert.equal((await g.db((tx) => s.monthFigures(tx, "2027-01", "2027-02-20"))).ended, 1);
  assert.deepEqual(await g.db((tx) => s.paidByTrainer(tx, "2026-12-01", "2027-01-01")), [["Ravi", 2000]]);
  assert.equal(await g.db((tx) => s.collectDue(tx, on, { key: key(), memberId: m.id, amount: 3000, mode: "UPI", expect: 3000 })), 0);
  assert.deepEqual(await g.db((tx) => s.paidByTrainer(tx, "2026-12-01", "2027-01-01")), [["Ravi", 5000]]);
});
test("personal training is refused when it doesn't fit", async () => {
  const g = await newGym(), pt = await trainer(g), m = await member(g);
  await assert.rejects(sell(g, m.id, pt, { trainer: "Nobody" }), /trainer/); await assert.rejects(sell(g, m.id, pt, { planId: g.monthly.id }), /package/); await assert.rejects(sell(g, m.id, pt, { expectPrice: 1 }), /just changed/); await assert.rejects(sell(g, m.id, pt, { paid: 6000 }), /up to/);
  await assert.rejects(g.db((tx) => s.addMember(tx, day, { key: key(), name: "Neha", phone: "9876512345", planId: pt.id, expectPrice: 5000, paid: 0, mode: "UPI", discount: null })), /Choose a plan/);
  await assert.rejects(sell(g, m.id, pt, {}, addDays(day, 31)), /Renew the gym plan first/);
  await sell(g, m.id, pt); await assert.rejects(sell(g, m.id, pt), /just changed/, "not twice at once");
  await g.db((tx) => s.savePlans(tx, [], "training")); assert.equal((await g.db(s.getPackages)).length, 0); assert.equal((await g.db(s.getPlans)).length, 4, "removing packages leaves the gym plans"); await assert.rejects(g.db((tx) => s.savePlans(tx, [])), /at least one/);
});
test("a freeze holds personal training too, and coming back early gives both the right days", async () => {
  const g = await newGym(), pt = await trainer(g), m = await member(g); await sell(g, m.id, pt); await freeze(g, m, addDays(day, 2), 10);
  assert.equal((await m.me()).pt_ends, addDays(day, 40)); await assert.rejects(sell(g, m.id, pt, {}, addDays(day, 3)), /frozen/);
  await g.db((tx) => s.endFreeze(tx, addDays(day, 6), m.id)); const x = await m.me(); assert.deepEqual([x.ends, x.pt_ends], [addDays(day, 34), addDays(day, 34)]);
});

test("receipts are numbered in order, and a retry gives the same one", async () => {
  const g = await newGym(), m = await member(g, GYM, 500), [r] = await g.db((tx) => b.memberBills(tx, m.id));
  assert.equal(b.billNo(r), "R-0001"); assert.deepEqual([r.kind, r.total, r.paid, r.balance, r.cgst], ["receipt", 500, 500, 1000, 0]); assert.match(r.lines[0].what, /^Part payment for Monthly plan, until 9 January 2027$/);
  const k = key(), collect = () => g.db((tx) => s.collectDue(tx, day, { key: k, memberId: m.id, amount: 1000, mode: "Cash", expect: 1000 }, GYM)); await collect(); await collect();
  const all = await g.db((tx) => b.memberBills(tx, m.id)); assert.equal(all.length, 2); assert.equal(b.billNo(all[0]), "R-0002"); assert.equal((await g.db((tx) => b.billByKey(tx, k)))!.id, all[0].id);
  assert.equal((await g.db((tx) => s.memberHistory(tx, m.id))).paid.filter((p) => p.bill_id).length, 2);
  await member(g, GYM, 0); const [{ n }] = await sql`select count(*)::int as n from bills where gym_id = ${g.gymId}`; assert.equal(n, 2, "nothing paid, nothing to receipt");
  await assert.rejects(member(g, GYM, 9999)); const x = await member(g, GYM); assert.equal(b.billNo((await g.db((tx) => b.memberBills(tx, x.id)))[0]), "R-0003", "a refused form uses no number");
});
test("many people paying at the same moment each get their own number", async () => {
  const g = await newGym(); await Promise.all(Array.from({ length: 8 }, () => member(g, GST)));
  const rows = await sql`select no from bills where gym_id = ${g.gymId} order by no`; assert.deepEqual(rows.map((r) => r.no), [1, 2, 3, 4, 5, 6, 7, 8]);
});
test("a gym with a GST number gives a tax bill for the full price, and a plain receipt for the balance", async () => {
  const g = await newGym(), m = await member(g, GST, 500, day, { price: 1050, reason: "Student" }), [i] = await g.db((tx) => b.memberBills(tx, m.id));
  assert.equal(b.billNo(i), "INV/26-27/0001"); assert.deepEqual([i.kind, i.off, i.total, i.paid, i.balance, i.cgst, i.sgst], ["invoice", 450, 1050, 500, 550, 2500, 2500]); assert.equal(i.gym.legal, "Iron Fitness Pvt Ltd");
  await g.db((tx) => s.collectDue(tx, day, { key: key(), memberId: m.id, amount: 550, mode: "UPI", expect: 550 }, GST)); const [r] = await g.db((tx) => b.memberBills(tx, m.id)); assert.deepEqual([r.kind, b.billNo(r), r.cgst], ["receipt", "R-0001", 0], "tax isn't charged twice");
  const next = await member(g, GST, 0, "2027-04-01"); assert.equal(b.billNo((await g.db((tx) => b.memberBills(tx, next.id)))[0]), "INV/27-28/0001", "numbers start again each financial year");
  assert.equal((await g.db((tx) => b.taxBills(tx, "2026-12-01", "2027-01-01"))).length, 1);
  assert.ok((await b.findBill(i.code))?.id === i.id); assert.equal(await b.findBill("nope"), undefined); assert.equal(await b.findBill("AAAAAAAAAAAAAAAA"), undefined);
  await assert.rejects(g.db((tx) => tx`update bills set total = 1 where id = ${i.id}`), /permission denied/); await assert.rejects(g.db((tx) => tx`delete from bills where id = ${i.id}`), /permission denied/);
  const other = await newGym("Other"); assert.equal((await other.db((tx) => b.memberBills(tx, m.id))).length, 0);
});
test("GST numbers and sums are checked", () => {
  assert.equal(gstinProblem("27AAPFU0939F1ZV"), ""); for (const x of ["27AAPFU0939F1ZX", "27AAPFU0939F1Z", "99AAPFU0939F1ZV", "", "27aapfu0939f1zv"]) assert.notEqual(gstinProblem(x), "", x);
  assert.equal(gstIn(1050), 2500); for (const p of [1, 999, 1499, 1500, 12001]) { const t = gstIn(p); assert.ok(Math.abs((p * 100 - 2 * t) * 0.025 - t) <= 1, String(p)); }
  assert.deepEqual(["2027-03-31", "2027-04-01", "2099-12-01"].map(yearOf), ["26-27", "27-28", "99-00"]);
});

test("an enquiry is followed up, then closes itself when they join", async () => {
  const g = await newGym(), f = { key: key(), name: "meera pillai", phone: "98765 11111", source: "Walk-in", note: "Evenings", followOn: addDays(day, 2) }, list = () => g.db((tx) => e.getEnquiries(tx, day));
  await g.db((tx) => e.saveEnquiry(tx, day, f)); await g.db((tx) => e.saveEnquiry(tx, day, f)); const [x] = await list(); assert.deepEqual([(await list()).length, x.name, x.phone, x.status], [1, "Meera Pillai", "9876511111", "open"]);
  await assert.rejects(g.db((tx) => e.saveEnquiry(tx, day, { ...f, key: key() })), /already on your list/);
  assert.equal(await g.db((tx) => e.toCall(tx, day)), 0); assert.equal(await g.db((tx) => e.toCall(tx, addDays(day, 3))), 1, "a missed day still counts");
  await g.db((tx) => e.followLater(tx, day, x.id, { followOn: day, note: "Call after 6" })); assert.equal((await list())[0].note, "Call after 6");
  const id = await g.db((tx) => s.addMember(tx, day, { key: key(), name: "Meera Pillai", phone: "9876511111", planId: g.monthly.id, expectPrice: 1500, paid: 0, mode: "UPI", discount: null }));
  const [done] = await list(); assert.deepEqual([done.status, done.member_id, done.follow_on], ["joined", id, null]); assert.deepEqual({ ...(await g.db((tx) => e.enquiryFigures(tx, "2026-12-01", "2027-01-01"))) }, { asked: 1, joined: 1 });
  await assert.rejects(g.db((tx) => e.saveEnquiry(tx, day, { ...f, key: key() })), /belongs to Meera Pillai/);
});
test("enquiries can be closed with a reason, opened again, and bad ones are refused", async () => {
  const g = await newGym(), ok = { key: key(), name: "Imran", phone: "9876522222", source: "Instagram", note: "", followOn: day }, save = (x: object) => g.db((tx) => e.saveEnquiry(tx, day, { ...ok, key: key(), ...x }));
  await assert.rejects(save({ name: "" }), /name/); await assert.rejects(save({ phone: "12" }), /10-digit/); await assert.rejects(save({ source: "Billboard" }), /came to you/); for (const d of ["", addDays(day, -1), addDays(day, 400)]) await assert.rejects(save({ followOn: d }), /day to follow/);
  await save({}); const id = (await g.db((tx) => e.getEnquiries(tx, day)))[0].id; await assert.rejects(g.db((tx) => e.closeEnquiry(tx, day, id, "")), /why/);
  await g.db((tx) => e.closeEnquiry(tx, day, id, "Too far")); await assert.rejects(g.db((tx) => e.followLater(tx, day, id, { followOn: day, note: "" })), /can't be found/); await g.db((tx) => e.reopenEnquiry(tx, day, id)); assert.equal((await g.db((tx) => e.getEnquiry(tx, id)))?.status, "open");
  const other = await newGym("Other"); await assert.rejects(other.db((tx) => e.closeEnquiry(tx, day, id, "Too far")), /can't be found/); assert.equal((await other.db((tx) => e.getEnquiries(tx, day))).length, 0);
});
