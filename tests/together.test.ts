import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish } from "./help";
import { sql } from "../lib/db";
import * as c from "../lib/club";
import * as w from "../lib/crew";
import * as r from "../lib/remind";
import * as go from "../lib/together";
import { minuteOf, minuteText } from "../lib/rules";
const phones: string[] = [], real = globalThis.fetch;
after(async () => { globalThis.fetch = real; if (phones.length) for (const { id } of await sql`select id from club_people where phone in ${sql(phones)}`) await c.removePerson(id); await finish(); });
const DAY = "2027-03-10", at = (time: string, day = DAY) => new Date(`${day}T${time}:00+05:30`), noon = at("12:00");
async function crew(...names: string[]) {
  const all = []; for (const name of names) { const phone = "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"); phones.push(phone); const token = await c.join({ name, phone, password: "correct-horse" }), me = (await c.personBy(token))!; await c.savePlan(me.id, { fee: 3000, starts: "2027-03-01", ends: "2027-03-30", rest: [0], before: 0, fresh: true }, "2027-03-01"); all.push({ ...me, token }); }
  await w.startCrew(all[0].id, "Test crew"); const { code } = (await w.crewOf(all[0].id))!; for (const p of all.slice(1)) await w.joinCrew(p.id, code);
  return all;
}
const seen = async (by: string, of: string, now = noon, day = DAY) => (await w.crewOf(by, day, minuteOf(now)))!.mates.find((m) => m.id === of)!;
const brief = (n: r.Note[], who: { id: string; name: string }[]) => n.map((x) => `${who.find((p) => p.id === x.to)!.name}: ${x.title}`).sort();

test("a push works once a day, only on someone who can still go", async () => {
  const [ravi, asha, imran] = await crew("Ravi", "Asha", "Imran"), [stranger] = await crew("Stranger");
  await c.mark(imran.id, "today", true, DAY);
  await assert.rejects(go.pushMate(ravi.id, imran.id, noon), /already went/); await assert.rejects(go.pushMate(ravi.id, stranger.id, noon), /isn't in your crew/); await assert.rejects(go.pushMate(ravi.id, ravi.id, noon), /isn't in your crew/); await assert.rejects(go.pushMate(ravi.id, "' or 1=1", noon), /isn't in your crew/);
  await assert.rejects(go.pushMate(ravi.id, asha.id, at("12:00", "2027-03-14")), /doesn't have a gym day/);
  const both = await Promise.allSettled([go.pushMate(ravi.id, asha.id, noon), go.pushMate(ravi.id, asha.id, noon)]); assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
  await assert.rejects(go.pushMate(ravi.id, asha.id, noon), /already pushed/); await go.pushMate(imran.id, asha.id, noon);
  assert.equal((await seen(ravi.id, asha.id)).push, "done"); assert.deepEqual((await w.crewOf(asha.id, DAY))!.waiting, ["Ravi", "Imran"]); assert.deepEqual((await w.crewOf(ravi.id, DAY))!.waiting, []);
  await go.pushMate(ravi.id, asha.id, at("12:00", "2027-03-11")); await w.leaveCrew(ravi.id); assert.deepEqual((await w.crewOf(asha.id, DAY))!.waiting, ["Imran"], "someone who left isn't shown");
});
test("a time is shown to the crew, friends join it, and a change is never made for them", async () => {
  const all = await crew("Ravi", "Asha", "Imran"), [ravi, asha, imran] = all;
  for (const [when, m, why] of [["today", 1111, /5 am to 11 pm/], ["today", 270, /5 am/], ["today", NaN, /5 am/], ["today", 660, /already over/]] as const) await assert.rejects(go.setGoing(ravi.id, when, m, noon), why);
  assert.deepEqual(brief(await go.setGoing(ravi.id, "today", 1110, noon), all), ["Asha: Ravi is going at 6:30 pm", "Imran: Ravi is going at 6:30 pm"]); assert.deepEqual(await go.setGoing(ravi.id, "today", 1110, noon), []);
  assert.equal((await seen(asha.id, ravi.id)).push, "", "no push for someone who is going"); await assert.rejects(go.pushMate(asha.id, ravi.id, noon), /already going at 6:30 pm/); assert.equal((await seen(asha.id, ravi.id, at("19:00"))).push, "can", "the time passed");
  assert.deepEqual(brief(await go.joinGoing(asha.id, ravi.id, noon), all), ["Ravi: Asha is in"]); assert.deepEqual(await go.joinGoing(asha.id, ravi.id, noon), []);
  await go.joinGoing(imran.id, asha.id, noon); assert.equal((await seen(ravi.id, imran.id)).going!.withId, ravi.id, "joining a friend who joined Ravi means going with Ravi");
  assert.deepEqual(brief(await go.setGoing(ravi.id, "tomorrow", 360, noon), all), ["Asha: Ravi is now going tomorrow at 6:00 am", "Imran: Ravi is now going tomorrow at 6:00 am"]);
  assert.deepEqual((await seen(ravi.id, asha.id)).going, { day: DAY, at: 1110, past: false, withId: null }); assert.equal((await seen(asha.id, ravi.id, noon, "2027-03-11")).going!.at, 360); assert.equal((await seen(asha.id, ravi.id, noon, "2027-03-12")).going, null, "old times disappear");
  assert.deepEqual(await go.setGoing(ravi.id, "tomorrow", 390, noon), [], "the crew isn't told again and again");
  await go.joinGoing(asha.id, ravi.id, noon); assert.deepEqual(brief(await go.notGoing(asha.id, noon), all), ["Ravi: Asha isn't going any more"]); await go.joinGoing(asha.id, ravi.id, noon); assert.deepEqual(brief(await go.notGoing(ravi.id, noon), all), ["Asha: Ravi isn't going any more"]); await assert.rejects(go.joinGoing(imran.id, ravi.id, noon), /isn't going then/);
  await c.mark(imran.id, "today", true, DAY); assert.equal((await seen(ravi.id, imran.id)).going, null); await assert.rejects(go.setGoing(imran.id, "today", 1200, noon), /already went/); await go.setGoing(imran.id, "tomorrow", 1200, noon);
  await w.removeMate(ravi.id, imran.id); await assert.rejects(go.setGoing(imran.id, "tomorrow", 1230, noon), /not in a crew/); assert.equal((await sql`select 1 from club_going where person_id = ${imran.id}`).length, 0); assert.equal(minuteText(1110), "6:30 pm"); assert.equal(minuteText(720), "12:00 pm");
});
test("each phone gets its own words once, nothing rings at night, and a stranger's phone gets nothing", async () => {
  const [ravi, asha] = await crew("Ravi", "Asha"), end = (n: string) => `https://fcm.googleapis.com/fcm/send/${n}-${asha.code}`; let calls: string[] = [], status = 201;
  globalThis.fetch = (async (u: string, o: RequestInit) => { calls.push(String(u)); assert.ok(!o.body); return new Response(null, { status }); }) as typeof fetch;
  const second = await c.enter((await sql`select phone from club_people where id = ${asha.id}`)[0].phone, "correct-horse", "test-" + asha.code);
  await r.remindMe(asha.id, asha.token, end("a"), 18, noon); await r.remindMe(asha.id, second, end("b"), 18, noon); await r.remindMe(ravi.id, ravi.token, end("r"), 18, noon);
  assert.equal(await go.pushMate(ravi.id, asha.id, noon), true); assert.deepEqual(calls.sort(), [end("a"), end("b")]);
  await r.tell(await go.setGoing(ravi.id, "today", 1110, noon), noon);
  assert.equal((await r.words(ravi, end("a"), DAY)).title, "₹115 is cut at midnight", "another person can't read them"); for (const p of ["a", "b"]) assert.deepEqual([(await r.words(asha, end(p), DAY)).title, (await r.words(asha, end(p), DAY)).title, (await r.words(asha, end(p), DAY)).title], ["Ravi is waiting for you", "Ravi is going at 6:30 pm", "₹115 is cut at midnight"]);
  assert.equal((await r.reminder(ravi, DAY)).body, "You said you'd go at 6:30 pm.");
  const note = [{ to: asha.id, title: "t", body: "b" }]; calls = []; for (const t of ["23:00", "00:30", "04:59"]) assert.equal(await r.tell(note, at(t)), 0); assert.equal(calls.length, 0); assert.equal(await r.tell(note, at("22:59")), 1);
  await r.remindMe(ravi.id, ravi.token, end("a"), 18, noon); assert.equal((await sql`select 1 from club_notes where endpoint = ${end("a")}`).length, 0, "the phone changed hands, so the words are gone");
  await sql`update club_notes set at = now() - interval '5 hours' where person_id = ${asha.id}`; assert.notEqual((await r.words(asha, end("b"), DAY)).title, "t", "old words are dropped");
  status = 500; assert.equal(await r.tell(note, noon), 0); assert.equal(await r.reminderAt(asha.id, end("b")), 18, "one failed alert doesn't turn reminders off"); status = 410; await r.tell(note, noon); assert.equal(await r.reminderAt(asha.id, end("b")), null);
});
