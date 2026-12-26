import { PHONE, PHONE2, wa } from "./fake";
import { createHmac } from "node:crypto";
import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as s from "../lib/store";
import * as a from "../lib/accounts";
import * as w from "../lib/whatsapp";
import { GET, POST } from "../app/api/whatsapp/route";
import { START_SETTINGS, addDays, today } from "../lib/rules";
after(finish);
const day = today(), noon = new Date(`${day}T12:00:00+05:30`), gymOf = async (id: string) => (await sql<a.Gym[]>`select * from gyms where id = ${id}`)[0];
const ALL = { joined: true, receipt: true, due: true, expiring: true, absent: true, agreed: true };
beforeEach(() => { wa.sent = []; wa.reply = null; wa.down = false; });
let turn = 0;
async function ready(approved = true) {
  await sql`update connections set wa_phone_id = null where wa_phone_id in ${sql([PHONE, PHONE2])}`;
  const g = await newGym(`Zen Gym ${++turn}`); await a.setPlan(g.gymId, "premium", addDays(today(), 60)); wa.templates.clear(); await w.connectWhatsApp(g.gymId, { phoneId: PHONE, accountId: "777001", token: "gym-token" });
  if (approved) { for (const k of wa.templates.keys()) wa.templates.set(k, "APPROVED"); await w.askApproval(g.gymId); }
  await sql`update gyms set settings = ${sql.json({ ...START_SETTINGS, auto: ALL } as never)} where id = ${g.gymId}`;
  const join = (name: string, phone: string, paid = 1500, on = day) => g.db((tx) => s.addMember(tx, on, { key: key(), name, phone, planId: g.monthly.id, expectPrice: 1500, paid, mode: "UPI", discount: null }));
  return { ...g, join, gym: await gymOf(g.gymId), rows: () => sql`select * from messages where gym_id = ${g.gymId} order by created_at, kind`, send: (at = noon) => w.sendWaiting(at, g.gymId) };
}
test("connecting checks the number, asks for approval, and only approved wordings are used", async () => {
  const g = await ready(false); assert.equal(wa.templates.size, 5); assert.equal(g.gym.wa_number, "+91 90000 00001"); assert.deepEqual(g.gym.wa_ready, []);
  const id = await g.join("Asha Rao", "9876543210"); await g.db((tx) => w.queueWelcome(tx, g.gym, id, noon)); assert.equal((await g.rows()).length, 0);
  assert.ok(!(await sql`select wa_token from connections where gym_id = ${g.gymId}`)[0].wa_token.includes("gym-token"));
  const b = await newGym(); await assert.rejects(w.connectWhatsApp(b.gymId, { phoneId: PHONE2, accountId: "777001", token: "t" }), /Premium/); await a.setPlan(b.gymId, "premium", addDays(today(), 60));
  await assert.rejects(w.connectWhatsApp(b.gymId, { phoneId: PHONE, accountId: "777001", token: "t" }), /Another gym/); await assert.rejects(w.connectWhatsApp(b.gymId, { phoneId: "999999", accountId: "777001", token: "t" }), /doesn't belong/); await assert.rejects(w.connectWhatsApp(b.gymId, { phoneId: PHONE2, accountId: "777001", token: "" }), /token/);
  for (const k of w.KINDS) { const t = w.WORDINGS[k].text; assert.ok(!/^\{\{|\}\}$/.test(t), k); assert.equal(new Set(t.match(/\{\{\d\}\}/g)).size, w.WORDINGS[k].example.length, k); }
});
test("welcome and receipt go out once, with the member's own pass", async () => {
  const g = await ready(), id = await g.join("Asha Rao", "9876543210", 1000), code = (await sql`select code from members where id = ${id}`)[0].code, ref = key();
  for (let i = 0; i < 3; i++) await g.db(async (tx) => { await w.queueWelcome(tx, g.gym, id, noon); await w.queueReceipt(tx, g.gym, id, ref, 1000, "UPI", noon); });
  await Promise.all([g.send(), g.send(), g.send()]); assert.equal(wa.sent.length, 2); const hi = wa.sent.find((m) => m.template.name === "racklane_welcome_v1");
  assert.equal(hi.to, "+919876543210"); assert.ok(hi.from.includes(PHONE)); assert.equal(hi.template.components[0].parameters[0].text, "Asha"); assert.deepEqual(hi.template.components[1], { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] });
  await g.send(); assert.equal(wa.sent.length, 2);
});
test("at night a welcome waits until morning", async () => {
  const g = await ready(), id = await g.join("Asha Rao", "9876543210"), late = new Date(`${day}T23:00:00+05:30`); await g.db((tx) => w.queueWelcome(tx, g.gym, id, late)); await g.send(late); assert.equal(wa.sent.length, 0); assert.equal((await g.rows())[0].send_after.toISOString(), new Date(`${addDays(day, 1)}T06:00:00+05:30`).toISOString());
});
test("reminders: only in the daytime, once each, and never to old balances or people already reminded", async () => {
  const g = await ready(), at = (n: number) => addDays(day, -n);
  const due = await g.join("Due Now", "9876543211", 500, at(4)), old = await g.join("Old Due", "9876543212", 500, at(20)), hand = await g.join("By Hand", "9876543213", 500, at(4)), ends = await g.join("Ends Soon", "9876543214"), off = await g.join("Said Stop", "9876543215", 500, at(4)), none = await g.join("No Phone", "9876543216", 500, at(4)), away = await g.join("Away Long", "9876543217", 1500, at(9));
  await sql`update memberships set ends = ${addDays(day, 2)} where member_id = ${ends}`; await sql`update members set whatsapp_off = true where id = ${off}`; await sql`update members set phone = '' where id = ${none}`; await g.db((tx) => s.markReminded(tx, day, hand, "due"));
  for (const id of [due, old, hand, off, none]) await g.db((tx) => s.checkIn(tx, { id }, { graceDays: 0, repeatScanHours: 2 }));
  assert.equal(await w.queueReminders(g.gym, new Date(`${day}T08:00:00+05:30`)), 0); assert.equal(await w.queueReminders(g.gym, new Date(`${day}T19:30:00+05:30`)), 0);
  await w.queueReminders(g.gym, noon); await w.queueReminders(g.gym, noon); await sql`delete from reminders where gym_id = ${g.gymId}`; await sql`update members set phone = '9876543299' where id = ${hand}`; await g.db((tx) => s.markReminded(tx, day, hand, "due")); await w.queueReminders(g.gym, noon);
  assert.deepEqual((await g.rows()).map((r) => [r.kind, r.member_id]).sort(), [["absent", away], ["due", due], ["expiring", ends]].sort()); await g.send(); assert.equal(wa.sent.length, 3);
});
test("a reminder isn't sent if they pay, come in, ask to stop, or the gym leaves Premium while it waits", async () => {
  const g = await ready(), id = await g.join("Due Now", "9876543211", 500, addDays(day, -4)); await g.db((tx) => s.checkIn(tx, { id }, { graceDays: 0, repeatScanHours: 2 })); await w.queueReminders(g.gym, noon);
  await g.db((tx) => s.collectDue(tx, day, { key: key(), memberId: id, amount: 1000, mode: "Cash", expect: 1000 })); await g.send(); assert.equal(wa.sent.length, 0); assert.match((await g.rows())[0].problem, /already paid/);
  const id2 = await g.join("Asha Rao", "9876543210"); await g.db((tx) => w.queueWelcome(tx, g.gym, id2, noon)); await a.setPlan(g.gymId, "basic", addDays(today(), 60)); await g.send(); assert.equal(wa.sent.length, 0);
});
test("failures: busy is tried again, a wrong number isn't, and an unclear one is never sent twice", async () => {
  const g = await ready(), one = async (phone: string) => { const id = await g.join("Asha Rao", phone); await g.db((tx) => w.queueWelcome(tx, g.gym, id, noon)); return async () => (await sql`select * from messages where member_id = ${id}`)[0]; }, fail = (code: number, status = 400) => () => ({ status, body: { error: { code, message: "x" } } });
  const busy = await one("9876543221"); wa.reply = fail(130429); await g.send(); assert.equal((await busy()).status, "waiting"); wa.reply = null; await g.send(); assert.equal(wa.sent.length, 0, "not straight away"); await g.send(new Date(noon.getTime() + 6 * 6e4)); assert.equal(wa.sent.length, 1);
  const bad = await one("9876543222"); wa.reply = fail(131026); await g.send(); assert.equal((await bad()).status, "failed"); assert.match((await bad()).problem, /isn't on WhatsApp/);
  const account = await one("9876543223"); wa.reply = fail(190, 401); await g.send(); assert.equal((await account()).status, "waiting"); assert.match((await gymOf(g.gymId)).wa_problem!, /connecting again/); wa.reply = null; await g.send(new Date(noon.getTime() + 61 * 6e4)); assert.equal((await gymOf(g.gymId)).wa_problem, null);
  const odd = await one("9876543224"); await sql`update messages set status = 'sending', claimed_at = now() - interval '1 hour' where id = ${(await odd()).id}`; wa.sent = []; await g.send(); assert.equal((await odd()).status, "failed"); assert.equal(wa.sent.length, 0);
  const gone = await one("9876543225"); wa.reply = () => ({ status: 502, body: "" }); await g.send(); assert.equal((await gone()).status, "failed", "no clear answer, so not sent again");
});
test("what WhatsApp tells us is checked, and STOP is respected", async () => {
  const g = await ready(), id = await g.join("Asha Rao", "9876543210"); await g.db((tx) => w.queueWelcome(tx, g.gym, id, noon)); await g.send(); const [{ wa_id }] = await g.rows();
  const tell = (value: object, secret = "app-secret") => { const body = JSON.stringify({ entry: [{ id: "777001", changes: [{ field: "messages", value: { metadata: { phone_number_id: PHONE }, ...value } }] }] }); return POST(new Request("http://x/api/whatsapp", { method: "POST", body, headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", secret).update(body).digest("hex") } })); }, status = async () => (await g.rows())[0].status;
  assert.equal((await tell({ statuses: [{ id: wa_id, status: "read" }] }, "someone-else")).status, 401); assert.equal(await status(), "sent"); assert.equal((await POST(new Request("http://x", { method: "POST", body: "{}" }))).status, 401);
  assert.equal((await tell({ statuses: [{ id: wa_id, status: "read" }] })).status, 200); await tell({ statuses: [{ id: wa_id, status: "delivered" }] }); assert.equal(await status(), "read");
  const off = async () => (await sql`select whatsapp_off from members where id = ${id}`)[0].whatsapp_off; await tell({ messages: [{ from: "919876543210", type: "text", text: { body: "please stop by at 5" } }] }); assert.equal(await off(), false); await tell({ messages: [{ from: "919876543210", type: "text", text: { body: " Stop. " } }] }); assert.equal(await off(), true); await tell({ messages: [{ from: "919876543210", type: "text", text: { body: "START" } }] }); assert.equal(await off(), false);
  const hello = (t: string) => GET(new Request(`http://x/api/whatsapp?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`)); assert.equal(await hello("verify-me").text(), "42"); assert.equal(hello("wrong").status, 403);
});
