// The daily Club reminder. It is sent at the hour the person chose, only on a gym day, and only if they haven't gone yet.
import { sql } from "./db";
import { alertHost, push } from "./alerts";
import { hashToken } from "./codes";
import { daysWent, planOf, type Person } from "./club";
import { stateOf, tally } from "./club-rules";
import { crewOf } from "./crew";
import { addDays, dayOf, minuteOf, minuteText, rupees } from "./rules";
import { Stop } from "./store";

const hourOf = (at: Date) => Math.floor(minuteOf(at) / 60);
type Who = Pick<Person, "id" | "member_id">;

export async function remindMe(personId: string, token: string, endpoint: string, hour: number, now = new Date()) {
  if (!Number.isInteger(hour) || hour < 5 || hour > 22) throw new Stop("Choose a time from 5 am to 10 pm.");
  if (!alertHost(endpoint)) throw new Stop("This browser can't get reminders. Try Chrome.");
  await sql.begin(async (tx) => {
    await tx`insert into club_devices (endpoint, person_id, session) values (${endpoint}, ${personId}, ${hashToken(token)}) on conflict (endpoint) do update set person_id = excluded.person_id, session = excluded.session`;
    await tx`delete from club_notes where endpoint = ${endpoint} and person_id <> ${personId}`;
    await tx`delete from club_devices where person_id = ${personId} and endpoint not in (select endpoint from club_devices where person_id = ${personId} order by (endpoint = ${endpoint}) desc, created_at desc limit 5)`;
    // A time that has already passed starts tomorrow.
    await tx`update club_people set remind_hour = ${hour}, reminded_on = ${hourOf(now) >= hour ? dayOf(now) : null} where id = ${personId}`;
  });
}
export const dropDevice = (personId: string, endpoint: string) => sql`delete from club_devices where person_id = ${personId} and endpoint = ${endpoint}`;
// The chosen hour, if this phone gets reminders.
export const reminderAt = async (personId: string, endpoint: string) => ((await sql`select p.remind_hour from club_devices d join club_people p on p.id = d.person_id where d.endpoint = ${endpoint} and p.id = ${personId}`)[0]?.remind_hour ?? null) as number | null;

// The words, and whether they're worth a reminder today.
export async function reminder(p: Who, day: string): Promise<{ due: boolean; title: string; body: string }> {
  const plan = await planOf(p.id); if (!plan) return { due: false, title: "Racklane Club", body: "Add your gym fee to see what each day is worth." };
  const { went } = await daysWent(p), s = stateOf(plan, went, day, day);
  if (s === "today") {
    const mates = (await crewOf(p.id, day))?.mates ?? [], others = mates.filter((m) => !m.me && m.now === "went").map((m) => m.name), mine = mates.find((m) => m.me)?.going;
    return { due: true, title: `${rupees(tally(plan, went, day).perDay)} is cut at midnight`, body: mine?.day === day ? `You said you'd go at ${minuteText(mine.at)}.` : others.length ? `${others[0]}${others.length > 1 ? ` and ${others.length - 1} more` : ""} from your crew already went. Your turn.` : "You haven't gone to the gym today." };
  }
  if (day > plan.ends) return { due: plan.ends === addDays(day, -1), title: "Your gym plan is over", body: "Did you renew? Add your new plan." };
  return { due: false, title: "Racklane Club", body: s === "went" ? "You went today. Nothing is cut." : s === "rest" ? "Today is your rest day. Nothing is cut." : "Your plan hasn't started yet." };
}
// Runs every minute. If the app was down at the chosen hour, the reminder still goes out in the next hour, but never later.
export async function sendReminders(now = new Date()) {
  const day = dayOf(now), hour = hourOf(now);
  const rows = await sql<Who[]>`with due as (update club_people p set reminded_on = ${day} where remind_hour in (${hour}, ${hour - 1}) and reminded_on is distinct from ${day} and exists (select 1 from club_devices d where d.person_id = p.id) returning id, member_id, member_code)
    select due.id, m.id as member_id from due left join members m on m.id = due.member_id and m.code = due.member_code`;
  let sent = 0;
  for (let i = 0; i < rows.length; i += 10) await Promise.all(rows.slice(i, i + 10).map(async (p) => {
    try { if ((await reminder(p, day)).due) sent += await pushTo(p.id); } catch (e) { console.error("Club reminder:", (e as Error).message); }
  }));
  return sent;
}
// Alerts from friends. At night nothing rings; people see it when they open the Club. Returns how many people were reached.
export type Note = { to: string; title: string; body: string };
export async function tell(notes: Note[], now = new Date()) {
  const h = hourOf(now); if (h < 5 || h > 22) return 0;
  const got = await Promise.all(notes.map(async (n) => {
    const rows = await sql`insert into club_notes (endpoint, person_id, title, body) select d.endpoint, d.person_id, ${n.title}, ${n.body} from club_devices d join club_sessions s on s.token_hash = d.session where d.person_id = ${n.to} and s.expires_at > now() returning endpoint`;
    return (await Promise.all(rows.map((r) => reach(n.to, r.endpoint)))).some(Boolean);
  }));
  return got.filter(Boolean).length;
}
// The phone asks for its words here. Each alert picks up one, oldest first. With none waiting, it was the daily reminder.
export async function words(p: Who, endpoint: string, day: string) {
  await sql`delete from club_notes where at < now() - interval '4 hours'`;
  const [n] = await sql<{ title: string; body: string }[]>`delete from club_notes where id = (select id from club_notes where endpoint = ${endpoint} and person_id = ${p.id} order by id limit 1 for update skip locked) returning title, body`;
  return n ? { ...n, tab: "crew" } : { ...(await reminder(p, day)), tab: "" };
}
// Sends to one phone. A phone that turned alerts off is forgotten; when turning them on, so is one we can't reach at all.
export async function reach(personId: string, endpoint: string, first = false) {
  const got = await push(endpoint); if (got !== "sent" && (first || got === "gone")) await dropDevice(personId, endpoint);
  return got === "sent";
}
export async function pushTo(personId: string) {
  const to = await sql`select d.endpoint from club_devices d join club_sessions s on s.token_hash = d.session where d.person_id = ${personId} and s.expires_at > now()`;
  const got = await Promise.all(to.map(async ({ endpoint }) => { const r = await push(endpoint); if (r === "gone") await dropDevice(personId, endpoint); return r === "sent"; }));
  return got.filter(Boolean).length;
}
