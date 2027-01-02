import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, newGym } from "./help";
import { sql } from "../lib/db";
import * as c from "../lib/club";
import * as w from "../lib/crew";
import * as r from "../lib/remind";
import { alertHost } from "../lib/alerts";
import { addDays } from "../lib/rules";
const phones: string[] = [], real = globalThis.fetch;
after(async () => { globalThis.fetch = real; if (phones.length) { const ids = (await sql`select id from club_people where phone in ${sql(phones)}`).map((x) => x.id); for (const id of ids) await c.removePerson(id); } await finish(); });
const joined = async (name: string, friend = false) => { const phone = "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"); phones.push(phone); const token = await c.join({ name, phone, password: "correct-horse" }, friend); return { phone, token, me: (await c.personBy(token))! }; };
const WED = "2027-03-10"; // a Wednesday
const plan = (id: string, x = {}, day = "2027-03-01") => c.savePlan(id, { fee: 3000, starts: "2027-03-01", ends: "2027-03-30", rest: [], before: 0, fresh: true, ...x }, day);

test("a crew shows who went and who missed, and never a fee, number or code", async () => {
  const a = await joined("Ravi Kumar"), b = await joined("Asha Rao"), d = await joined("No Plan");
  await assert.rejects(w.startCrew(a.me.id, " x "), /2 to 30/); await assert.rejects(w.startCrew(a.me.id, "x".repeat(31)), /2 to 30/);
  await w.startCrew(a.me.id, "Morning batch"); await assert.rejects(w.startCrew(a.me.id, "Second"), /already in a crew/);
  const code = (await w.crewOf(a.me.id))!.code; await w.joinCrew(b.me.id, code); await w.joinCrew(b.me.id, code); await w.joinCrew(d.me.id, code);
  await plan(a.me.id); await plan(b.me.id, { fee: 98765, rest: [2] });
  await c.mark(a.me.id, "today", true, "2027-03-08"); await c.mark(a.me.id, "today", true, WED);
  const crew = (await w.crewOf(b.me.id, WED))!, [ravi, asha, none] = crew.mates;
  assert.deepEqual([ravi.name, ravi.now, ravi.went, ravi.missed, ravi.week.join()], ["Ravi", "went", 2, 1, "went,cut,went,next,next,next,next"]);
  assert.deepEqual([asha.me, asha.now, asha.week.slice(0, 3).join()], [true, "today", "cut,rest,today"]); assert.equal(none.now, "none"); assert.deepEqual([crew.went, crew.missed, crew.lead], [2, 2, false]);
  const text = JSON.stringify(crew); for (const secret of ["98765", "3000", a.phone, b.phone, a.me.code, b.me.code, "Kumar"]) assert.ok(!text.includes(secret));
});
test("a crew holds 8 people, also when two join at the same moment, and only its head can remove someone", async () => {
  const all = await Promise.all(Array.from({ length: 10 }, (_, i) => joined(`Person ${"ABCDEFGHIJ"[i]}`))), [lead, ...rest] = all.map((x) => x.me.id);
  await w.startCrew(lead, "Full house"); const { code } = (await w.crewOf(lead))!;
  const tries = await Promise.allSettled(rest.map((id) => w.joinCrew(id, code))); assert.equal(tries.filter((t) => t.status === "fulfilled").length, 7); assert.match(String((tries.find((t) => t.status === "rejected") as PromiseRejectedResult).reason), /full/);
  const inside = rest.filter((_, i) => tries[i].status === "fulfilled"), outside = rest.filter((_, i) => tries[i].status === "rejected");
  await assert.rejects(w.removeMate(inside[0], inside[1]), /looks after/); await assert.rejects(w.removeMate(outside[0], inside[1]), /not in a crew/); await assert.rejects(w.removeMate(lead, lead), /isn't in your crew/);
  await w.removeMate(lead, outside[0]); assert.equal((await w.crewOf(lead))!.code, code, "removing a stranger changes nothing");
  await w.removeMate(lead, inside[0]); assert.equal(await w.crewOf(inside[0]), null); await assert.rejects(w.joinCrew(inside[0], code), /no longer works/, "the old link stopped working");
  await w.leaveCrew(lead); assert.equal((await w.crewOf(inside[1]))!.mates.length, 6); assert.equal((await Promise.all(inside.slice(1).map((id) => w.crewOf(id)))).filter((x) => x!.lead).length, 1, "someone else looks after it now");
  for (const id of inside.slice(1)) await c.removePerson(id); assert.equal((await sql`select 1 from club_crews where name = 'Full house'`).length, 0);
});
test("invite links name who sent them, and wrong ones are ignored", async () => {
  const a = await joined("Ravi Kumar"), code = await w.inviteCode(a.me.id); assert.match(code, /^[0-9a-f]{10}$/); assert.notEqual(code, a.me.code);
  assert.deepEqual(await w.inviteOf(code), { from: "Ravi", crew: null }); await w.startCrew(a.me.id, "Evening"); const crew = (await w.crewOf(a.me.id))!;
  assert.deepEqual(await w.inviteOf(crew.code), { from: "Ravi", crew: { name: "Evening", code: crew.code, people: 1 } });
  for (const bad of [undefined, "", ["x"], a.me.code, "'; drop table", "ffffffffff", "a".repeat(5000)]) assert.equal(await w.inviteOf(bad), null);
});
test("the fourth week, friends and reminders are counted without names", async () => {
  const day = "2020-06-15", before = await c.clubNumbers(day), a = await joined("Goes Still", true), b = await joined("Stopped Going"), d = await joined("Just Joined", true);
  await sql`update club_people set created_at = (${addDays(day, -28)}::date + time '00:10') at time zone 'Asia/Kolkata' where id in ${sql([a.me.id, b.me.id])}`; await sql`update club_people set created_at = (${addDays(day, -27)}::date + time '23:50') at time zone 'Asia/Kolkata' where id = ${d.me.id}`;
  for (const [id, n] of [[a.me.id, 7], [b.me.id, 8], [d.me.id, 1]] as const) await sql`insert into club_visits (person_id, day) values (${id}, ${addDays(day, -n)})`;
  const n = await c.clubNumbers(day); assert.deepEqual([n.friends - before.friends, n.fourthOf - before.fourthOf, n.fourth - before.fourth, n.week - before.week], [2, 2, 1, 1]); // other tests add people today, so this one looks at 2020
  assert.ok(Object.values(n).every((v) => typeof v === "number" || /^\d{4}-/.test(String(v))));
});
test("a reminder goes out once, at the chosen hour, only on a gym day not yet used", async () => {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date())) >= 12 ? 8 : 18; // away from the real hour, so a running copy of the app stays out of it
  const at = (day: string, h: number) => new Date(`${day}T${String(h).padStart(2, "0")}:05:00+05:30`), a = await joined("Ravi Kumar"), b = await joined("Asha Rao"), end = "https://fcm.googleapis.com/fcm/send/test-" + a.me.code, calls: string[] = []; let answer = 201;
  globalThis.fetch = (async (u: string, o: RequestInit) => { calls.push(String(u)); assert.ok(!o.body, "nothing personal is sent"); return new Response(null, { status: answer }); }) as typeof fetch;
  const send = async (day: string, h: number) => { calls.length = 0; await r.sendReminders(at(day, h)); return calls.filter((u) => u === end).length; };
  for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://evil.test/fcm.googleapis.com", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", "nonsense"]) { assert.equal(alertHost(bad), false); await assert.rejects(r.remindMe(a.me.id, a.token, bad, hour), /can't get reminders/); }
  for (const h of [4, 23, 6.5, NaN]) await assert.rejects(r.remindMe(a.me.id, a.token, end, h), /5 am to 10 pm/);
  await plan(a.me.id, { rest: [0] }); await r.remindMe(a.me.id, a.token, end, hour, at("2027-03-09", hour)); assert.equal(await r.reminderAt(a.me.id, end), hour); assert.equal(await r.reminderAt(b.me.id, end), null);
  assert.equal(await send("2027-03-09", hour), 0, "turned on after the hour: starts tomorrow"); assert.equal(await send(WED, hour - 1), 0); assert.equal(await send(WED, hour), 1); assert.equal(await send(WED, hour), 0); assert.equal(await send(WED, hour + 1), 0);
  assert.equal(await send("2027-03-11", hour + 1), 1, "the app was down for an hour"); assert.equal(await send("2027-03-12", hour + 2), 0, "too late is not sent");
  assert.equal(await send("2027-03-14", hour), 0, "a rest day"); await c.mark(a.me.id, "today", true, "2027-03-15"); assert.equal(await send("2027-03-15", hour), 0, "already went");
  assert.equal(await send("2027-03-31", hour), 1, "the plan ended yesterday"); assert.equal(await send("2027-04-01", hour), 0);
  await w.startCrew(a.me.id, "Pair"); await w.joinCrew(b.me.id, (await w.crewOf(a.me.id))!.code); await plan(b.me.id); await c.mark(b.me.id, "today", true, "2027-03-16");
  assert.deepEqual(await r.reminder(a.me, "2027-03-16"), { due: true, title: "₹115 is cut at midnight", body: "Asha from your crew already went. Your turn." });
  // Another person signs in on the same phone: the reminder follows the phone. Signing out ends it.
  await r.remindMe(b.me.id, b.token, end, hour, at("2027-03-16", hour - 1)); assert.equal(await r.reminderAt(a.me.id, end), null); await c.leave(b.token); assert.equal(await r.reminderAt(b.me.id, end), null);
  await r.remindMe(a.me.id, a.token, end, hour, at("2027-03-16", hour - 1)); answer = 410; assert.equal(await send("2027-03-17", hour), 1); assert.equal(await r.reminderAt(a.me.id, end), null, "a phone that turned alerts off is forgotten");
  await r.remindMe(a.me.id, a.token, end, hour); assert.equal(await r.reach(a.me.id, end, true), false); assert.equal(await r.reminderAt(a.me.id, end), null, "never says it is on when the phone can't be reached");
});
test("a gym's own role can't read crews or phones", async () => { const g = await newGym(); for (const t of ["club_crews", "club_crew_people", "club_devices", "club_pushes", "club_going", "club_notes", "club_moves", "club_promises", "club_rescues"]) await assert.rejects(g.db((tx) => tx`select * from ${tx(t)}`), /permission denied/); });
