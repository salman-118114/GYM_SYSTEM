// Racklane Club: accounts, plans and visits of people who train. Kept apart from every gym's own data.
import { cache } from "react";
import { cookies } from "next/headers";
import { sql } from "./db";
import { allowed, forgive } from "./accounts";
import { checkSecret, hashSecret, hashToken, newCode, newToken } from "./codes";
import { addDays, clean, cleanPhone, daysBetween, isDay, nameProblem, passwordProblem, personName, phoneProblem, today } from "./rules";
import { gymDays, type ClubPlan } from "./club-rules";
import { Stop } from "./store";

export type Person = { id: string; name: string; phone: string; code: string; gym: string | null; member_id: string | null };
const DAYS = 180;
async function open(personId: string, kind: "in" | "reset", length: number) {
  const token = newToken();
  await sql`delete from club_sessions where expires_at < now()`;
  await sql`insert into club_sessions (token_hash, person_id, kind, expires_at) values (${hashToken(token)}, ${personId}, ${kind}, now() + ${length + " days"}::interval)`;
  return token;
}
export async function join(f: { name: string; phone: string; password: string }, byFriend = false) {
  const name = personName(f.name), phone = cleanPhone(f.phone), bad = nameProblem(name) || phoneProblem(phone) || passwordProblem(String(f.password ?? ""));
  if (bad) throw new Stop(bad);
  const [p] = await sql`insert into club_people (name, phone, password_hash, code, by_friend) values (${name}, ${phone}, ${await hashSecret(f.password)}, ${newCode()}, ${byFriend}) on conflict (phone) do nothing returning id`;
  if (!p) throw new Stop("This mobile number is already in the Club. Sign in instead.");
  return open(p.id, "in", DAYS);
}
export async function enter(phoneTyped: string, password: string, from: string) {
  const phone = cleanPhone(phoneTyped);
  if (!(await allowed(`club:${phone.slice(0, 20)}`, 8, 15)) || !(await allowed(`club-from:${from}`, 40, 15))) throw new Stop("Too many tries. Please wait 15 minutes.");
  const [p] = await sql`select id, password_hash from club_people where phone = ${phone}`;
  if (!(await checkSecret(String(password).slice(0, 200), p?.password_hash))) throw new Stop("The mobile number or password isn't right.");
  await forgive(`club:${phone}`);
  return open(p.id, "in", DAYS);
}
export const leave = (token: string) => sql`delete from club_sessions where token_hash = ${hashToken(token)}`;
// A pass that was replaced no longer has the saved code, so it is treated as not added.
export async function personBy(token: string): Promise<Person | null> {
  const [p] = await sql<Person[]>`select p.id, p.name, p.phone, p.code, g.name as gym, m.id as member_id from club_sessions s join club_people p on p.id = s.person_id
    left join members m on m.id = p.member_id and m.code = p.member_code left join gyms g on g.id = m.gym_id where s.token_hash = ${hashToken(token)} and s.kind = 'in' and s.expires_at > now()`;
  return p ?? null;
}
export const clubToken = async () => (await cookies()).get("club")?.value;
export const keepIn = async (token: string) => { (await cookies()).set("club", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400 }); };
export const currentPerson = cache(async () => { const t = await clubToken(); return t ? personBy(t) : null; });

export const planOf = async (personId: string) => (await sql<(ClubPlan & { id: string })[]>`select id, fee, starts, ends, rest, counted_from, before from club_plans where person_id = ${personId} order by created_at desc limit 1`)[0];
// The days this person went: the ones they tapped, and the ones their gym's gate saw. `moved` are rest days with a finished walk, run or workout.
export async function daysWent(p: Pick<Person, "id" | "member_id">) {
  const [rows, moves] = await Promise.all([sql<{ day: string; gate: boolean }[]>`select day, false as gate from club_visits where person_id = ${p.id}
    union all select distinct (at at time zone 'Asia/Kolkata')::date, true from checkins where member_id = ${p.member_id} and result in ('good', 'warn')`,
    sql`select day from club_moves where person_id = ${p.id} and done_at is not null`]);
  return { moved: new Set(moves.map((r) => r.day as string)), went: new Set(rows.map((r) => r.day)), gate: new Set(rows.filter((r) => r.gate).map((r) => r.day)) };
}
export type PlanForm = { fee: number; starts: string; ends: string; rest: number[]; before: number; fresh: boolean };
export async function savePlan(personId: string, f: PlanForm, day = today()) {
  if (!Number.isInteger(f.fee) || f.fee < 100 || f.fee > 500000) throw new Stop("Enter what you paid, from ₹100 to ₹5,00,000.");
  if (!isDay(f.starts) || !isDay(f.ends)) throw new Stop("Choose the start and end dates.");
  if (f.ends < f.starts) throw new Stop("The end date is before the start date.");
  if (daysBetween(f.starts, f.ends) > 1100) throw new Stop("A plan can be up to 3 years long.");
  if (f.starts < addDays(day, -1100) || f.starts > addDays(day, 366)) throw new Stop("Check the start date.");
  const rest = [...new Set(Array.isArray(f.rest) ? f.rest : [])].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (!gymDays({ ...f, rest })) throw new Stop("Your rest days leave no gym days in this plan.");
  await sql.begin(async (tx) => {
    await tx`select id from club_people where id = ${personId} for update`;
    const [old] = f.fresh ? [] : await tx`select id, counted_from from club_plans where person_id = ${personId} order by created_at desc limit 1`;
    // Correcting a plan keeps the days already counted.
    const from = [old?.counted_from ?? day, f.starts].sort().at(-1)!, most = Math.min(daysBetween(f.starts, from), daysBetween(f.starts, f.ends) + 1);
    const before = most > 0 ? f.before : 0;
    if (!Number.isInteger(before) || before < 0 || before > most) throw new Stop(`Days you already went must be from 0 to ${most}.`);
    if (old) await tx`update club_plans set fee = ${f.fee}, starts = ${f.starts}, ends = ${f.ends}, rest = ${rest}, counted_from = ${from}, before = ${before} where id = ${old.id}`;
    else await tx`insert into club_plans (person_id, fee, starts, ends, rest, counted_from, before) values (${personId}, ${f.fee}, ${f.starts}, ${f.ends}, ${rest}, ${from}, ${before})`;
  });
}
// Only today and yesterday can be marked, so the count stays honest.
export async function mark(personId: string, when: "today" | "yesterday", went: boolean, now = today()) {
  const day = when === "yesterday" ? addDays(now, -1) : now, p = await planOf(personId);
  if (!p || day < p.counted_from || day > p.ends) throw new Stop("This day isn't in your plan.");
  if (went) await sql`insert into club_visits (person_id, day) values (${personId}, ${day}) on conflict do nothing`;
  else await sql`delete from club_visits where person_id = ${personId} and day = ${day}`;
}

// Adding a gym pass needs the pass itself. A mobile number is not enough, because it is never checked here and the Club QR then opens that gym's check-in.
export async function addPass(personId: string, typed: string) {
  if (!(await allowed(`club-pass:${personId}`, 10, 60))) throw new Stop("Too many tries. Please wait an hour.");
  const code = clean(typed, 300).match(/(?:^|\/p\/)([a-z0-9]{12})(?:[/?#].*)?$/i)?.[1].toUpperCase(), [m] = code ? await sql`select id from members where code = ${code}` : [];
  if (!m) throw new Stop("That isn't a gym pass link. Copy the link your gym sent you on WhatsApp.");
  await sql.begin(async (tx) => {
    await tx`select id from members where id = ${m.id} for update`;
    const [other] = await tx`select p.id, p.member_code from club_people p where p.member_id = ${m.id} and p.id <> ${personId}`;
    if (other?.member_code === code) throw new Stop("This pass is already added to another Club account. Ask your gym for a new pass if that wasn't you.");
    if (other) await tx`update club_people set member_id = null, member_code = null where id = ${other.id}`;
    await tx`update club_people set member_id = ${m.id}, member_code = ${code!} where id = ${personId}`;
  });
}
export const dropPass = (personId: string) => sql`update club_people set member_id = null, member_code = null where id = ${personId}`;
// What the gym already knows, to fill the form in for them.
export async function fromGym(memberId: string, day = today()) {
  const [m] = await sql`select price, sold_on, ends, (select max(b.ends) from memberships b where b.member_id = a.member_id and b.kind <> 'training' and b.ends < a.ends) as last from memberships a where member_id = ${memberId} and kind in ('joining', 'renewal') order by ends desc limit 1`;
  if (!m || m.price < 100) return null;
  const next = m.last ? addDays(m.last, 1) : m.sold_on, starts: string = next > m.sold_on ? next : m.sold_on;
  const [{ n }] = await sql`select count(distinct (at at time zone 'Asia/Kolkata')::date)::int as n from checkins where member_id = ${memberId} and result in ('good', 'warn') and (at at time zone 'Asia/Kolkata')::date >= ${starts} and (at at time zone 'Asia/Kolkata')::date < ${day}`;
  return { fee: m.price as number, starts, ends: m.ends as string, before: n as number };
}

// The gate gives us whatever was in the QR: a member's code, or a Club link. USB scanners drop the slashes, so only the last 12 letters matter.
export async function gateCode(read: string, gymId: string): Promise<{ code: string; stranger?: string }> {
  const code = read.slice(0, 300).replace(/[^a-z0-9]/gi, "").slice(-12).toUpperCase();
  const [p] = await sql`select p.name, m.code from club_people p left join members m on m.id = p.member_id and m.code = p.member_code and m.gym_id = ${gymId} where p.code = ${code}`;
  return !p ? { code } : p.code ? { code: p.code } : { code: "", stranger: p.name };
}
export const publicPerson = async (code: string) => (/^[A-Z0-9]{12}$/.test(code) ? (await sql<(Pick<Person, "id" | "name" | "member_id"> & { invite: string })[]>`select p.id, p.name, p.invite, m.id as member_id from club_people p left join members m on m.id = p.member_id and m.code = p.member_code where p.code = ${code}`)[0] : undefined);

// Totals for the admin page, never a name or a fee. A person's fourth week is days 22 to 28, counted from the day they joined.
export type ClubNumbers = { people: number; week: number; fourth: number; fourthOf: number; firstFourth: string | null; friends: number; crews: number; crewPeople: number; reminders: number };
export async function clubNumbers(day = today()): Promise<ClubNumbers> {
  const [n] = await sql<ClubNumbers[]>`with p as (select id, member_id, member_code, by_friend, (created_at at time zone 'Asia/Kolkata')::date as joined from club_people),
    v as (select person_id, day from club_visits union select p.id, (c.at at time zone 'Asia/Kolkata')::date from p join members m on m.id = p.member_id and m.code = p.member_code join checkins c on c.member_id = m.id where c.result in ('good', 'warn'))
    select count(*)::int as people, count(*) filter (where by_friend)::int as friends, count(*) filter (where joined + 28 <= ${day}::date)::int as "fourthOf", min(joined) + 28 as "firstFourth",
      count(*) filter (where exists (select 1 from v where v.person_id = p.id and v.day > ${day}::date - 7 and v.day <= ${day}::date))::int as week,
      count(*) filter (where joined + 28 <= ${day}::date and exists (select 1 from v where v.person_id = p.id and v.day between p.joined + 21 and p.joined + 27))::int as fourth,
      (select count(distinct person_id) from club_devices)::int as reminders, (select count(*) from club_crew_people)::int as "crewPeople",
      (select count(*) from (select 1 from club_crew_people group by crew_id having count(*) > 1) c)::int as crews from p`;
  return n;
}
export async function resetLink(phoneTyped: string) {
  const [p] = await sql`select id from club_people where phone = ${cleanPhone(phoneTyped)}`;
  if (!p) throw new Stop("Nobody in the Club has this mobile number.");
  await sql`delete from club_sessions where person_id = ${p.id} and kind = 'reset'`;
  return open(p.id, "reset", 1);
}
export async function useClubReset(token: string, password: string) {
  if (passwordProblem(password)) throw new Stop(passwordProblem(password));
  const hash = await hashSecret(password), [s] = await sql`delete from club_sessions where token_hash = ${hashToken(String(token))} and kind = 'reset' and expires_at > now() returning person_id`;
  if (!s) throw new Stop("This link has been used or is too old. Ask for a new one.");
  await sql`update club_people set password_hash = ${hash} where id = ${s.person_id}`;
  await sql`delete from club_sessions where person_id = ${s.person_id}`;
}
export async function removePerson(id: string) {
  await sql`delete from club_people where id = ${id}`;
  await sql`delete from club_crews c where not exists (select 1 from club_crew_people m where m.crew_id = c.id)`;
}
