import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import * as s from "../lib/store";
import { addDays, followLists, statusOf } from "../lib/rules";
after(finish);
const DAY = "2026-12-10";
type G = Awaited<ReturnType<typeof newGym>>;
const join = (g: G, over: Partial<s.NewMember> = {}, day = DAY) => g.db((tx) => s.addMember(tx, day, { key: key(), name: "Rohit Verma", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 1500, mode: "UPI", discount: null, ...over }));
const get = (g: G, id: string) => g.db((tx) => s.getMember(tx, id)).then((m) => m!);

test("part payment, collecting in pieces, and never more than is owed", async () => {
  const g = await newGym(), id = await join(g, { paid: 500, mode: "Cash" });
  assert.equal((await get(g, id)).due, 1000);
  assert.equal((await get(g, id)).ends, "2027-01-09");
  const pay = (amount: number, expect: number, k = key()) => g.db((tx) => s.collectDue(tx, DAY, { key: k, memberId: id, amount, mode: "UPI", expect }));
  await assert.rejects(pay(1001, 1000), /up to ₹1,000/);
  await assert.rejects(pay(0, 1000), /from ₹1/);
  await assert.rejects(pay(-5, 1000));
  await assert.rejects(pay(400.5, 1000));
  await assert.rejects(pay(400, 900), /just changed/);
  assert.equal(await pay(400, 1000), 600);
  assert.equal(await pay(600, 600), 0);
  await assert.rejects(pay(1, 0), /just changed/);
});
test("the same form saved twice, even at the same moment, takes money once", async () => {
  const g = await newGym(), id = await join(g, { paid: 0, mode: "" }), k = key();
  const pay = () => g.db((tx) => s.collectDue(tx, DAY, { key: k, memberId: id, amount: 700, mode: "UPI", expect: 1500 }));
  await Promise.all([pay(), pay(), pay()]);
  assert.equal((await get(g, id)).due, 800);
  const twice = key(); await join(g, { key: twice });
  await assert.rejects(join(g, { key: twice }), /already saved/);
  assert.equal((await g.db((tx) => s.getMembers(tx))).length, 2);
});
test("two people collecting the same dues at once: only one succeeds", async () => {
  const g = await newGym(), id = await join(g, { paid: 0 });
  const r = await Promise.allSettled([1, 2].map(() => g.db((tx) => s.collectDue(tx, DAY, { key: key(), memberId: id, amount: 1500, mode: "Cash", expect: 1500 }))));
  assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await g.db((tx) => s.monthFigures(tx, "2026-12", DAY))).collected, 1500);
});
test("renewals: early adds days, late starts today, too early is refused, plan can change", async () => {
  const g = await newGym(), id = await join(g);
  const renew = (day: string, until: string, plan = g.monthly, paid = plan.price) => g.db((tx) => s.renew(tx, day, { key: key(), memberId: id, planId: plan.id, paid, mode: "UPI", discount: null, expectPrice: plan.price, expectUntil: until }));
  await assert.rejects(renew("2027-01-01", "2027-02-08"), /just changed/); // 8 days left
  await renew("2027-01-05", "2027-02-08");
  assert.equal((await get(g, id)).ends, "2027-02-08");
  await renew("2027-03-01", "2027-05-30", g.quarterly, 3000);
  const m = await get(g, id);
  assert.deepEqual([m.ends, m.plan_name, m.due], ["2027-05-30", "Quarterly", 1000]);
});
test("discounts need a reason and a lower price", async () => {
  const g = await newGym();
  await assert.rejects(join(g, { discount: { price: 1200, reason: "" }, paid: 1200 }), /reason/);
  await assert.rejects(join(g, { discount: { price: 1500, reason: "Student" } }), /less than/);
  await assert.rejects(join(g, { discount: { price: 1200, reason: "Student" }, paid: 1500 }), /up to ₹1,200/);
  const id = await join(g, { discount: { price: 1200, reason: "Student" }, paid: 1000 });
  assert.equal((await get(g, id)).due, 200);
  assert.equal((await g.db((tx) => s.getDiscounts(tx, "2026-12-01", "2027-01-01")))[0].discount_reason, "Student");
});
test("imported members keep their dates and dues, and add no income", async () => {
  const g = await newGym();
  const [id] = await g.db((tx) => s.importMembers(tx, DAY, key(), [{ name: "Fatima Khan", phone: "", plan: "monthly", ends: "2026-12-05", due: 300 }]));
  const m = await get(g, id);
  assert.deepEqual([m.ends, m.due], ["2026-12-05", 300]);
  const f = await g.db((tx) => s.monthFigures(tx, "2026-12", DAY));
  assert.deepEqual([f.collected, f.joined, f.ended], [0, 0, 1]);
  await assert.rejects(g.db((tx) => s.importMembers(tx, DAY, key(), [{ name: "A", phone: "", plan: "Monthly", ends: "2026-12-05", due: 0 }, { name: "B", phone: "12", plan: "Monthly", ends: "2026-12-05", due: 0 }])), /Row 2/);
  assert.equal((await g.db((tx) => s.getMembers(tx))).length, 1, "a bad row saves nothing");
});
test("cash drawer carries over days that were not closed", async () => {
  const g = await newGym();
  await join(g, { mode: "Cash" });
  await g.db((tx) => s.closeDay(tx, DAY, { counted: 1500, leave: 500, reason: "", expect: 1500 }));
  await join(g, { mode: "Cash" }, "2026-12-11");
  await g.db((tx) => s.addExpense(tx, "2026-12-12", ["Supplies"], { key: key(), type: "Supplies", note: "Water", amount: 200, mode: "Cash" }));
  const d = await g.db((tx) => s.getDrawer(tx, "2026-12-12"));
  assert.equal(d.expected, 1800);
  await assert.rejects(g.db((tx) => s.closeDay(tx, "2026-12-12", { counted: 1700, leave: 0, reason: "", expect: 1800 })), /what happened/);
  await assert.rejects(g.db((tx) => s.closeDay(tx, "2026-12-12", { counted: 1700, leave: 0, reason: "Not known", expect: 1500 })), /Cash changed/);
  await g.db((tx) => s.closeDay(tx, "2026-12-12", { counted: 1700, leave: 0, reason: "Not known", expect: 1800 }));
});
test("payments can't be changed or removed by the app", async () => {
  const g = await newGym(); await join(g);
  await assert.rejects(g.db((tx) => tx`update payments set amount = 1`), /permission denied/);
  await assert.rejects(g.db((tx) => tx`delete from payments`), /permission denied/);
});
test("check-in results", async () => {
  const g = await newGym(), rules = { graceDays: 0, repeatScanHours: 2 }, at = (t: string) => new Date(`${t}+05:30`);
  const paid = await join(g), owes = await join(g, { paid: 0 });
  const scan = async (id: string, t: string) => { const m = await get(g, id); return (await g.db((tx) => s.checkIn(tx, { code: m.code.toLowerCase() }, rules, at(t)))).outcome; };
  assert.equal(await scan(paid, "2026-12-11T00:10:00"), "good");
  assert.equal((await get(g, paid)).seen_on, "2026-12-11", "just after midnight in India counts as the new day");
  assert.equal(await scan(paid, "2026-12-11T01:00:00"), "repeat");
  assert.equal(await scan(paid, "2026-12-11T01:05:00"), "repeat");
  assert.equal(await scan(paid, "2026-12-11T06:00:00"), "good");
  assert.equal(await scan(owes, "2026-12-11T06:00:00"), "warn");
  assert.equal(await scan(paid, "2027-01-09T23:50:00"), "warn", "last day still works");
  assert.equal(await scan(paid, "2027-01-10T06:00:00"), "bad");
  assert.equal((await g.db((tx) => s.checkIn(tx, { code: "NOPE" }, rules))).outcome, "unknown");
  assert.equal((await g.db((tx) => s.getVisits(tx, "2026-12-11"))).length, 5, "each second scan is kept");
  assert.equal(await scan(owes, "2026-12-11T06:30:00"), "repeat"); assert.equal(await scan(owes, "2026-12-11T06:30:40"), "repeat");
  const visits = await g.db((tx) => s.getVisits(tx, "2026-12-11")), twice = s.scannedTwice(visits), t = (d?: Date) => d?.toISOString();
  assert.equal(visits.length, 6, "holding the QR up again within a minute is one line");
  assert.deepEqual(twice.map((x) => [x.id, t(x.first), x.again.map(t)]), [[owes, t(at("2026-12-11T06:00:00")), [t(at("2026-12-11T06:30:40"))]], [paid, t(at("2026-12-11T00:10:00")), [t(at("2026-12-11T01:00:00")), t(at("2026-12-11T01:05:00"))]]]);
  assert.deepEqual(s.scannedTwice(await g.db((tx) => s.getVisits(tx, "2027-01-10"))), [], "an ended plan is not a second scan");
});
test("lists and status", () => {
  const m = (ends: string, due = 0, seen_on: string | null = DAY) => ({ id: ends, name: "A", phone: "", code: "", joined_on: "2026-11-01", plan_id: "", plan_name: "", ends, due, due_since: due ? "2026-12-01" : null, seen_on, whatsapp_off: false, freeze_from: null, freeze_to: null, pt_plan_id: null, pt_plan: null, pt_trainer: null, pt_ends: null });
  const l = followLists([m("2026-12-10"), m("2026-12-17"), m("2026-12-18"), m("2026-12-09"), m("2027-06-01", 100, "2026-12-03"), m("2027-07-01", 0, null)], DAY, 7);
  assert.deepEqual([l.expiring.length, l.ended.length, l.due[0].days, l.absent.length], [2, 1, 9, 2]);
  assert.equal(statusOf(m("2026-12-08"), DAY, 3).kind, "warn");
  assert.equal(statusOf(m("2026-12-06"), DAY, 3).kind, "bad");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});
