// Crews: up to 8 friends who see each other's gym days. Never anyone's fee, mobile number or gym.
import { sql } from "./db";
import { allowed } from "./accounts";
import { newCode } from "./codes";
import { daysWent, planOf, type Person } from "./club";
import { awayFor, stateOf, tally, weekOf, type DayState } from "./club-rules";
import { addDays, clean, firstName, minuteOf, today } from "./rules";
import { Stop } from "./store";

export const CREW_MOST = 8;
export type Going = { day: string; at: number; past: boolean; withId: string | null };
// `push`: "can" while it may still help, "done" when you already did it today, "worked" when they went after it.
export type Mate = { going: Going | null; push: "" | "can" | "done" | "worked"; promise: number; away: { missed: number; since: string } | null; id: string; name: string; me: boolean; now: DayState | "none"; week: (DayState | "none")[]; went: number; missed: number; streak: number };
export type Crew = { name: string; code: string; lead: boolean; waiting: string[]; last: { name: string; me: boolean; done: number; target: number }[]; mates: Mate[]; went: number; missed: number };
const busy = async (id: string) => { if (!(await allowed(`club-crew:${id}`, 20, 60))) throw new Stop("Too many tries. Please wait an hour."); };
const crewId = async (id: string) => (await sql`select crew_id from club_crew_people where person_id = ${id}`)[0]?.crew_id as string | undefined;
export const AWAY = 3; // gym days missed in a row before the crew is told

export async function crewOf(personId: string, day = today(), minute = minuteOf(new Date())): Promise<Crew | null> {
  const id = await crewId(personId); if (!id) return null;
  const week = weekOf(day), before = weekOf(addDays(day, -7)), [[crew], rows, plans, pushes, promises] = await Promise.all([sql`select name, code from club_crews where id = ${id}`, sql<Pick<Person, "id" | "name" | "member_id">[]>`select p.id, p.name, m.id as member_id from club_crew_people c join club_people p on p.id = c.person_id left join members m on m.id = p.member_id and m.code = p.member_code where c.crew_id = ${id} order by c.joined_at`,
    sql`select g.person_id, g.day, g.at, g.with_id from club_going g join club_crew_people c on c.person_id = g.person_id where c.crew_id = ${id} and g.day >= ${day}`,
    sql`select from_id, to_id from club_pushes where day = ${day} and (from_id = ${personId} or to_id = ${personId})`,
    sql`select r.person_id, r.week, r.days from club_promises r join club_crew_people c on c.person_id = r.person_id where c.crew_id = ${id} and r.week in ${sql([week[0], before[0]])}`]);
  if (!crew) return null;
  const last: Crew["last"] = [], mates = await Promise.all(rows.map(async (p): Promise<Mate> => {
    const plan = await planOf(p.id), g = plans.find((x) => x.person_id === p.id);
    const going: Going | null = g ? { day: g.day, at: g.at, past: g.day === day && g.at < minute, withId: rows.some((x) => x.id === g.with_id) ? g.with_id : null } : null;
    const base = { id: p.id, name: firstName(p.name), me: p.id === personId, going, push: "" as Mate["push"], promise: (promises.find((x) => x.person_id === p.id && x.week === week[0])?.days ?? 0) as number, away: null as Mate["away"] };
    if (!plan) return { ...base, now: "none", week: week.map(() => "none"), went: 0, missed: 0, streak: 0 };
    const { went, moved } = await daysWent(p), states = week.map((d) => stateOf(plan, went, d, day, moved)), now = stateOf(plan, went, day, day, moved), away = awayFor(plan, went, day, moved);
    const old = promises.find((x) => x.person_id === p.id && x.week === before[0]); if (old) last.push({ name: base.name, me: base.me, target: old.days, done: before.filter((d) => went.has(d)).length });
    // Someone who already went, or said a time that is still ahead, doesn't need a push.
    const pushed = pushes.some((x) => x.from_id === personId && x.to_id === p.id), push = pushed && now === "went" ? "worked" : base.me || now !== "today" ? "" : pushed ? "done" : going?.day === day && !going.past ? "" : "can";
    return { ...base, push, away: away.missed >= AWAY && (now === "today" || now === "rest") ? away : null, going: now === "went" && going?.day === day ? null : going, now, week: states, went: states.filter((s) => s === "went").length, missed: states.filter((s) => s === "cut").length, streak: tally(plan, went, day).streak };
  }));
  return { name: crew.name, code: crew.code, lead: rows[0]?.id === personId, waiting: mates.filter((m) => pushes.some((x) => x.from_id === m.id && x.to_id === personId)).map((m) => m.name), last, mates, went: mates.reduce((n, m) => n + m.went, 0), missed: mates.reduce((n, m) => n + m.missed, 0) };
}
export async function startCrew(personId: string, typed: string) {
  const name = clean(typed, 60); if (name.length < 2 || name.length > 30) throw new Stop("Give your crew a name, from 2 to 30 letters.");
  await busy(personId);
  await sql.begin(async (tx) => {
    const [c] = await tx`insert into club_crews (name, code) values (${name}, ${newCode()}) returning id`;
    const [ok] = await tx`insert into club_crew_people (person_id, crew_id) values (${personId}, ${c.id}) on conflict do nothing returning crew_id`;
    if (!ok) throw new Stop("You're already in a crew. Leave it first.");
  });
}
export async function joinCrew(personId: string, code: string) {
  await busy(personId);
  await sql.begin(async (tx) => {
    const [c] = await tx`select id from club_crews where code = ${String(code)} for update`;
    if (!c) throw new Stop("This invite no longer works. Ask your friend for a new link.");
    const [mine] = await tx`select crew_id from club_crew_people where person_id = ${personId}`;
    if (mine?.crew_id === c.id) return;
    if (mine) throw new Stop("You're already in a crew. Leave it first.");
    if ((await tx`select 1 from club_crew_people where crew_id = ${c.id}`).length >= CREW_MOST) throw new Stop(`This crew is full. A crew can have ${CREW_MOST} people.`);
    await tx`insert into club_crew_people (person_id, crew_id) values (${personId}, ${c.id})`;
  });
}
export async function leaveCrew(personId: string) {
  const id = await crewId(personId); if (!id) return;
  await sql.begin(async (tx) => {
    await tx`select id from club_crews where id = ${id} for update`;
    await tx`delete from club_crew_people where person_id = ${personId} and crew_id = ${id}`;
    await tx`delete from club_going where person_id = ${personId}`; await tx`update club_going set with_id = null where with_id = ${personId}`;
    await tx`delete from club_crews c where id = ${id} and not exists (select 1 from club_crew_people where crew_id = c.id)`;
  });
}
// The invite link changes too, so the person can't walk back in with the old one.
export async function removeMate(personId: string, mateId: string) {
  const id = await crewId(personId); if (!id) throw new Stop("You're not in a crew.");
  if (!/^[0-9a-f-]{36}$/.test(mateId) || mateId === personId) throw new Stop("This person isn't in your crew.");
  await sql.begin(async (tx) => {
    await tx`select id from club_crews where id = ${id} for update`;
    const [lead] = await tx`select person_id from club_crew_people where crew_id = ${id} order by joined_at limit 1`;
    if (lead?.person_id !== personId) throw new Stop("Only the person who looks after the crew can remove someone.");
    const gone = await tx`delete from club_crew_people where crew_id = ${id} and person_id = ${mateId} returning 1`;
    if (gone.length) { await tx`delete from club_going where person_id = ${mateId}`; await tx`update club_going set with_id = null where with_id = ${mateId}`; }
    if (gone.length) await tx`update club_crews set code = ${newCode()} where id = ${id}`;
  });
}

// What an invite link leads to. Crew codes have 12 capital letters and numbers; a person's own invite has 10 small ones.
export type Invite = { from: string; crew: { name: string; code: string; people: number } | null };
export async function inviteOf(via: unknown): Promise<Invite | null> {
  if (typeof via !== "string") return null;
  if (/^[0-9a-f]{10}$/.test(via)) { const [p] = await sql`select name from club_people where invite = ${via}`; return p ? { from: firstName(p.name), crew: null } : null; }
  if (!/^[A-Z0-9]{12}$/.test(via)) return null;
  const [c] = await sql`select c.name, c.code, count(*)::int as people, (array_agg(p.name order by m.joined_at))[1] as lead from club_crews c join club_crew_people m on m.crew_id = c.id join club_people p on p.id = m.person_id where c.code = ${via} group by c.id`;
  return c ? { from: firstName(c.lead), crew: { name: c.name, code: c.code, people: c.people } } : null;
}
export const inviteCode = async (personId: string) => (await sql`select invite from club_people where id = ${personId}`)[0].invite as string;
