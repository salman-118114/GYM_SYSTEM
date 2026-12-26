import { payNow, rz } from "./fake";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as s from "../lib/store";
import * as a from "../lib/accounts";
import * as o from "../lib/online";
import * as b from "../lib/bills";
import { addDays, profitOf, today } from "../lib/rules";
after(finish);
const day = today(), gymOf = async (id: string) => (await sql<a.Gym[]>`select * from gyms where id = ${id}`)[0];
async function ready(paid = 500) {
  const g = await newGym(); await a.setPlan(g.gymId, "premium", addDays(today(), 60)); await o.connectPay(await gymOf(g.gymId), "rzp_test_abcdefgh12", "right-secret-123");
  const id = await g.db((tx) => s.addMember(tx, day, { key: key(), name: "Neha Joshi", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid, mode: "UPI", discount: null }));
  return { ...g, id, gym: await gymOf(g.gymId), me: () => g.db((tx) => s.getMember(tx, id)).then((m) => m!), history: () => g.db((tx) => s.memberHistory(tx, id)), last: async () => (await sql<o.PayLink[]>`select * from pay_links where member_id = ${id} order by created_at desc limit 1`)[0] };
}
test("Razorpay keys are checked first, and the secret is locked", async () => {
  const g = await newGym(), gym = await gymOf(g.gymId); await assert.rejects(o.connectPay(gym, "rzp_live_abcdefgh12", "right-secret-123"), /Premium/);
  await a.setPlan(g.gymId, "premium", addDays(today(), 60)); const p = await gymOf(g.gymId);
  await assert.rejects(o.connectPay(p, "wrong", "right-secret-123"), /rzp_live_/); await assert.rejects(o.connectPay(p, "rzp_live_abcdefgh12", "wrong-secret-123"), /didn't accept/); assert.equal((await gymOf(g.gymId)).pay_key, null);
  await o.connectPay(p, "rzp_live_abcdefgh12", "right-secret-123"); assert.ok(!(await sql`select pay_secret from connections where gym_id = ${g.gymId}`)[0].pay_secret.includes("right")); await assert.rejects(g.db((tx) => tx`select * from connections`), /permission denied/);
});
test("dues paid online are saved once, only after Razorpay confirms", async () => {
  const g = await ready(); const url = await o.startPay(g.gym, g.id, { kind: "due" }), l = await g.last(); assert.equal(rz.links.get(l.link_id!).amount, 100000); assert.equal(rz.links.get(l.link_id!).accept_partial, false);
  assert.equal(await o.startPay(g.gym, g.id, { kind: "due" }), url, "the same payment opens the same page");
  assert.equal(await o.checkPay(g.gym, g.id), "open"); assert.equal((await g.me()).due, 1000, "coming back without paying changes nothing");
  const pid = payNow(l.link_id!); assert.deepEqual(await Promise.all(Array.from({ length: 6 }, () => o.checkPay(g.gym, g.id))), Array(6).fill("paid"));
  await o.checkPayments(g.gymId); const h = await g.history(); assert.equal((await g.me()).due, 0); assert.equal(h.paid.length, 2); assert.deepEqual([h.paid[0].amount, h.paid[0].mode], [1000, "Online"]); assert.equal((await g.last()).problem, null);
  assert.equal((await sql`select online_id from payments where member_id = ${g.id} and mode = 'Online'`)[0].online_id, pid);
  await assert.rejects(o.startPay(g.gym, g.id, { kind: "due" }), /just changed/); await assert.rejects(o.startPay(g.gym, g.id, { kind: "renew", planId: g.monthly.id }), /just changed/, "30 days left");
});
test("renewing online adds the days, at today's price", async () => {
  const g = await ready(1500); await sql`update memberships set ends = ${addDays(day, 3)} where member_id = ${g.id}`;
  await assert.rejects(o.startPay(g.gym, g.id, { kind: "renew", planId: "nope" }), /just changed/); await o.startPay(g.gym, g.id, { kind: "renew", planId: g.quarterly.id }); payNow((await g.last()).link_id!);
  await o.checkPayments(g.gymId); const m = await g.me(); assert.equal(m.ends, addDays(day, 93)); assert.equal(m.due, 0); assert.equal(m.plan_name, "Quarterly");
});
test("online payments give one receipt, or a tax bill when a GST gym renews", async () => {
  const bills = (g: Awaited<ReturnType<typeof ready>>) => g.db((tx) => b.memberBills(tx, g.id));
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); payNow((await g.last()).link_id!); await Promise.all([1, 2, 3].map(() => o.checkPay(g.gym, g.id)));
  let all = await bills(g); assert.equal(all.length, 1, "checked three times, one receipt"); assert.deepEqual([all[0].kind, all[0].paid, all[0].mode, all[0].balance], ["receipt", 1000, "Online", 0]); assert.equal((await g.history()).paid[0].bill_id, all[0].id);
  await sql`update gyms set settings = settings || ${sql.json({ bill: { gstin: "27AAPFU0939F1ZV", legalName: "QA Fitness", address: "" } })} where id = ${g.gymId}`; await sql`update memberships set ends = ${addDays(day, 2)} where member_id = ${g.id}`;
  await o.startPay(await gymOf(g.gymId), g.id, { kind: "renew", planId: g.monthly.id }); payNow((await g.last()).link_id!); await o.checkPayments(g.gymId);
  all = await bills(g); assert.equal(all.length, 2); const i = all.find((x) => x.kind === "invoice")!; assert.deepEqual([i.total, i.paid, i.mode, i.cgst, i.sgst], [1500, 1500, "Online", 3571, 3571]);
});
test("paying at the desk and online at the same time never loses money", async () => {
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); const l = await g.last(); payNow(l.link_id!);
  await g.db((tx) => s.collectDue(tx, day, { key: key(), memberId: g.id, amount: 600, mode: "Cash", expect: 1000 })); await o.closeOpen(g.gym, g.id);
  const h = await g.history(); assert.equal(h.paid.reduce((t, p) => t + p.amount, 0), 2100); assert.equal((await g.me()).due, 0); assert.match((await g.last()).problem!, /Refund ₹600/);
  const [p] = await g.db((tx) => o.payProblems(tx)); assert.equal(p.name, "Neha Joshi"); await g.db((tx) => o.clearProblem(tx, p.id)); assert.equal((await g.db((tx) => o.payProblems(tx))).length, 0);
  const r = await ready(1500); await sql`update memberships set ends = ${day} where member_id = ${r.id}`; await o.startPay(r.gym, r.id, { kind: "renew", planId: r.monthly.id }); payNow((await r.last()).link_id!);
  await r.db((tx) => s.renew(tx, day, { key: key(), memberId: r.id, planId: r.monthly.id, paid: 1500, mode: "UPI", discount: null, expectPrice: 1500, expectUntil: addDays(day, 30) })); await o.closeOpen(r.gym, r.id);
  assert.equal((await r.me()).ends, addDays(day, 60)); assert.match((await r.last()).problem!, /already renewed/);
});
test("an unpaid page stops working after the desk takes the money, and late payments still count", async () => {
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); const l = await g.last(); await o.closeOpen(g.gym, g.id); assert.equal(rz.links.get(l.link_id!).status, "cancelled"); assert.equal((await g.last()).status, "closed");
  payNow(l.link_id!); await sql`update pay_links set checked_at = now() - interval '1 hour' where id = ${l.id}`; await o.checkPayments(g.gymId); assert.equal((await g.me()).due, 0);
});
test("what doesn't match Razorpay is never saved, and outages are safe", async () => {
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); const l = await g.last(), real = rz.links.get(l.link_id!); payNow(l.link_id!); real.amount_paid = 100;
  await o.checkPayments(g.gymId); assert.equal((await g.me()).due, 1000); real.amount_paid = real.amount; real.reference_id = "someone-else"; await o.checkPayments(g.gymId); assert.equal((await g.me()).due, 1000); real.reference_id = l.id;
  rz.down = true; try { assert.equal(await o.checkPay(g.gym, g.id), "open"); const x = await ready2(); await assert.rejects(o.startPay(x.gym, x.id, { kind: "due" }), /Nothing was charged/); assert.equal((await x.last()).status, "closed"); } finally { rz.down = false; }
  await o.checkPayments(g.gymId); assert.equal((await g.me()).due, 0);
  async function ready2() { rz.down = false; const r = await ready(); rz.down = true; return r; }
});
test("a payment under way is still saved after going back to Basic, and nobody can start a new one", async () => {
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); await a.setPlan(g.gymId, "basic", addDays(today(), 60)); payNow((await g.last()).link_id!); await o.checkPayments(); assert.equal((await g.me()).due, 0);
  await assert.rejects(o.startPay(await gymOf(g.gymId), g.id, { kind: "due" }), /off at this gym/);
});
test("a refund made in Razorpay is its own line, and the payment stays", async () => {
  const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); const pid = payNow((await g.last()).link_id!); await o.checkPay(g.gym, g.id);
  const at = Math.floor(Date.now() / 1000); rz.refunds = [{ id: `rfnd_${pid}`, payment_id: pid, amount: 40000, status: "processed", created_at: at }, { id: `rfnd_p${pid}`, payment_id: pid, amount: 100, status: "pending", created_at: at }, { id: `rfnd_x${pid}`, payment_id: "pay_elsewhere", amount: 100, status: "processed", created_at: at }];
  await o.checkRefunds(g.gym); await o.checkRefunds(g.gym); const h = await g.history(); assert.deepEqual(h.refunds.map((r) => r.amount), [400]); assert.equal(h.paid.length, 2); assert.equal((await g.me()).due, 0);
  const f = await g.db((tx) => s.monthFigures(tx, day.slice(0, 7), day)); assert.deepEqual([f.collected, f.refunded, profitOf(f)], [1500, 400, 1100]); await assert.rejects(g.db((tx) => tx`delete from refunds`), /permission denied/);
});
test("the front desk can't save a payment as Online", async () => { const g = await ready(); await assert.rejects(g.db((tx) => s.collectDue(tx, day, { key: key(), memberId: g.id, amount: 100, mode: "Online", expect: 1000 })), /how they paid/); });
test("turning it off waits for payments under way", async () => { const g = await ready(); await o.startPay(g.gym, g.id, { kind: "due" }); payNow((await g.last()).link_id!); await o.disconnectPay(g.gym); assert.equal((await g.me()).due, 0); assert.equal((await gymOf(g.gymId)).pay_key, null); });
