import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as c from "../lib/club";
import * as s from "../lib/store";
import * as w from "../lib/crew";
import * as mv from "../lib/move";
import * as pr from "../lib/promise";
import * as go from "../lib/together";
import { awayFor, tally, type ClubPlan } from "../lib/club-rules";
import { today } from "../lib/rules";
const phones: string[] = [];
after(async () => { if (phones.length) for (const { id } of await sql`select id from club_people where phone in ${sql(phones)}`) await c.removePerson(id); await finish(); });
const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00+05:30`), plus = (d: Date, min: number) => new Date(+d + min * 6e4);
// 1 March 2027 is a Monday. 26 gym days at Rs 100, Sundays off.
const PLAN = { fee: 2600, starts: "2027-03-01", ends: "2027-03-30", rest: [0], before: 0, fresh: true }, SUN = "2027-03-07", d = (n: number) => `2027-03-${String(n).padStart(2, "0")}`;
async function crew(...names: string[]) {
  const all = []; for (const name of names) { const phone = "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"); phones.push(phone); const me = (await c.personBy(await c.join({ name, phone, password: "correct-horse" })))!; await c.savePlan(me.id, PLAN, d(1)); all.push(me); }
  if (all.length > 1) { await w.startCrew(all[0].id, "Test crew"); const { code } = (await w.crewOf(all[0].id))!; for (const p of all.slice(1)) await w.joinCrew(p.id, code); }
  return all;
}
const visit = async (id: string, ...n: number[]) => { for (const x of n) await c.mark(id, "today", true, d(x)); };
const score = async (p: c.Person, day: string) => { const { went, moved } = await c.daysWent(p); return tally((await c.planOf(p.id))!, went, day, moved); };
const brief = (n: { to: string; title: string }[], who: c.Person[]) => n.filter((x) => who.some((p) => p.id === x.to)).map((x) => `${who.find((p) => p.id === x.to)!.name}: ${x.title}`).sort();

test("a walk, run or workout on a rest day brings back exactly one missed day", async () => {
  const [me] = await crew("Asha"); await visit(me.id, 1, 2, 3);
  await assert.rejects(mv.startMove(me, "walk", at(d(5))), /rest days only/); for (const bad of ["swim", "constructor", "__proto__", ""]) await assert.rejects(mv.startMove(me, bad, at(SUN)), /Choose a walk/);
  assert.equal((await score(me, SUN)).cut, 300); await assert.rejects(mv.finishMove(me.id, at(SUN)), /Start again/);
  await mv.startMove(me, "walk", at(SUN)); await assert.rejects(mv.finishMove(me.id, plus(at(SUN), 29)), /1 more min/); assert.equal((await score(me, SUN)).cut, 300, "an unfinished walk changes nothing");
  await mv.startMove(me, "run", plus(at(SUN), 29)); await assert.rejects(mv.finishMove(me.id, plus(at(SUN), 31)), /13 more min/, "changing to a run starts the clock again");
  await mv.finishMove(me.id, plus(at(SUN), 44)); const t = await score(me, SUN); assert.deepEqual([t.cut, t.won, t.lost, t.missed, t.visits, t.used], [200, 1, 2, 3, 3, 3]); assert.equal(t.cut + t.usedMoney + t.left, 2600);
  await assert.rejects(mv.startMove(me, "walk", at(SUN, "18:00")), /already won/); await assert.rejects(mv.finishMove(me.id, at(SUN, "18:30")), /Start again/); await mv.stopMove(me.id); assert.equal((await score(me, SUN)).won, 1, "stopping can't undo a finished one");
  await mv.startMove(me, "walk", at(d(14), "23:50")); await mv.finishMove(me.id, at(d(15), "00:25")); assert.equal((await score(me, d(15))).won, 2, "started before midnight"); 
  await mv.startMove(me, "walk", at(d(21))); await assert.rejects(mv.finishMove(me.id, at(d(21), "16:30")), /Start again/, "forgotten after 6 hours");
});
test("nothing to win back without a miss, and a gym visit on a rest day counts too", async () => {
  const [me, other] = await crew("Asha", "Ravi"); await visit(me.id, 1, 2, 3, 4, 5, 6); await assert.rejects(mv.startMove(me, "walk", at(SUN)), /nothing to win back/);
  await visit(other.id, 1, 7); const t = await score(other, SUN); assert.deepEqual([t.missed, t.won, t.cut], [5, 1, 400]);
  const p: ClubPlan = { ...PLAN, counted_from: d(1) }, all = new Set(Array.from({ length: 30 }, (_, i) => d(i + 1))); const most = tally(p, new Set([...all].slice(1)), d(30)); assert.deepEqual([most.won, most.cut], [1, 0], "never more than was missed");
});
test("a promise can go up but not down, and only gym visits count", async () => {
  const [me, ravi] = await crew("Asha", "Ravi"), card = async (day: string) => pr.promiseCards(me.id, (await c.planOf(me.id))!, (await c.daysWent(me)).went, day);
  assert.deepEqual(await card(d(1)), [{ which: "this", target: 0, done: 0, least: 1, most: 6 }]); for (const n of [0, 7, 2.5, NaN]) await assert.rejects(pr.setPromise(me, "this", n, d(1)), /up to 6/); await assert.rejects(pr.setPromise(me, "next", 3, d(1)), /on Sunday/);
  await pr.setPromise(me, "this", 5, d(1)); await pr.setPromise(me, "this", 3, d(1)); await assert.rejects(pr.setPromise(me, "this", 2, d(2)), /not down/); await pr.setPromise(me, "this", 4, d(2)); await assert.rejects(pr.setPromise(me, "this", 3, d(2)), /not down/);
  await visit(me.id, 1, 2, 3); assert.equal((await card(d(4)))[0].most, 6); assert.equal((await card(d(6)))[0].most, 4, "only the days that are left"); await assert.rejects(pr.setPromise(me, "this", 5, d(6)), /up to 4/);
  await mv.startMove(me, "walk", at(SUN)); await mv.finishMove(me.id, at(SUN, "11:00")); assert.deepEqual((await card(SUN)).map((x) => [x.which, x.target, x.done]), [["this", 4, 3], ["next", 0, 0]], "a walk is not a gym visit");
  await pr.setPromise(me, "next", 2, SUN); await pr.setPromise(ravi, "next", 6, SUN); const crewNow = (await w.crewOf(ravi.id, d(8)))!; assert.deepEqual(crewNow.last, [{ name: "Asha", me: false, done: 3, target: 4 }]); assert.deepEqual(crewNow.mates.map((m) => m.promise), [2, 6]);
  assert.equal(crewNow.mates[0].week[0], "today"); assert.equal((await w.crewOf(ravi.id, SUN))!.mates[0].now, "won");
});
test("whoever pushed hears once when it worked, by a tap or at a gym's gate", async () => {
  const all = await crew("Ravi", "Asha", "Imran", "Meera"), [ravi, asha, imran, meera] = all, day = d(10), noon = at(day, "12:00");
  await go.pushMate(ravi.id, asha.id, noon); await go.pushMate(imran.id, asha.id, noon); await go.pushMate(ravi.id, meera.id, noon); assert.deepEqual(brief(await go.thankPushers(noon), all), []);
  await c.mark(asha.id, "today", true, day); await w.leaveCrew(imran.id); assert.deepEqual(await go.thankPushers(at(day, "23:30")), [], "nothing at night");
  const two = await Promise.all([go.thankPushers(noon), go.thankPushers(noon)]); assert.deepEqual(brief(two.flat(), all), ["Ravi: Your push worked. Asha went!"]); assert.deepEqual(brief(await go.thankPushers(noon), all), []);
  assert.equal((await w.crewOf(ravi.id, day, 720))!.mates.find((m) => m.id === asha.id)!.push, "worked");
  const g = await newGym(), id = await g.db((tx) => s.addMember(tx, today(), { key: key(), name: "Meera", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 1500, mode: "UPI", discount: null })), [{ code }] = await sql`select code from members where id = ${id}`; await c.addPass(meera.id, code);
  await sql`insert into checkins (gym_id, member_id, result, at) values (${g.gymId}, ${id}, 'good', ${at(day, "18:00")})`; assert.deepEqual(brief(await go.thankPushers(at(day, "18:01")), all), ["Ravi: Your push worked. Meera went!"]);
});
test("a crew is told once when someone misses 3 gym days in a row", async () => {
  const all = await crew("Ravi", "Asha", "Imran"), [ravi, asha, imran] = all, on = async (day: string, time = "10:00") => brief(await go.rescues(at(day, time)), all);
  await visit(ravi.id, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13); await visit(imran.id, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13); await visit(asha.id, 1, 2, 3, 4);
  assert.deepEqual(await on(SUN), []); assert.deepEqual(await on(d(8)), [], "two missed gym days and a Sunday"); assert.deepEqual(await on(d(9), "08:59"), []); await go.setGoing(asha.id, "today", 1110, at(d(9)));
  assert.deepEqual(await on(d(9)), [], "Asha said a time, so nobody is told"); assert.deepEqual(await on(d(10)), ["Imran: Asha missed 4 gym days in a row", "Ravi: Asha missed 4 gym days in a row"]); assert.deepEqual(await on(d(10)), []); assert.deepEqual(await on(d(11)), [], "the same run is told once");
  assert.equal((await w.crewOf(ravi.id, d(11)))!.mates[1].away!.missed, 5); await visit(asha.id, 11); assert.equal((await w.crewOf(ravi.id, d(11)))!.mates[1].away, null);
  assert.deepEqual(await on(d(16)), ["Imran: Asha missed 3 gym days in a row", "Ravi: Asha missed 3 gym days in a row"], "a new run is told again");
  const both = await on(d(18)); assert.deepEqual(both, ["Asha: 2 friends need a push", "Imran: Ravi missed 3 gym days in a row", "Ravi: Imran missed 3 gym days in a row"]);
  const p: ClubPlan = { ...PLAN, counted_from: d(8) }; assert.equal(awayFor(p, new Set(), d(9)).missed, 1, "days before joining don't count"); assert.equal(awayFor(p, new Set(), d(17), new Set([d(14)])).missed, 2, "moving on a rest day ends the run");
});
