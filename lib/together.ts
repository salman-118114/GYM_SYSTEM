// What friends in a crew can do for each other: push someone who hasn't gone, and say when they're going.
// The functions return the alerts to send, so a slow phone never holds up the change itself.
import { sql } from "./db";
import { allowed } from "./accounts";
import { crewOf, type Mate } from "./crew";
import { tell, type Note } from "./remind";
import { addDays, dayOf, minuteOf, minuteText } from "./rules";
import { Stop } from "./store";

const inCrew = async (me: string, now: Date) => { const c = await crewOf(me, dayOf(now), minuteOf(now)); if (!c) throw new Stop("You're not in a crew any more."); return { ...c, self: c.mates.find((m) => m.me)! }; };
const mateIn = (mates: Mate[], id: string) => { const m = mates.find((x) => x.id === id && !x.me); if (!m) throw new Stop("This person isn't in your crew any more."); return m; };
export const whenText = (day: string, at: number, today: string) => `${day === today ? "" : "tomorrow "}at ${minuteText(at)}`;

// Once a day per friend, and only while it can still help. Returns whether a phone was reached.
export async function pushMate(me: string, mateId: string, now = new Date()) {
  const { mates, self } = await inCrew(me, now), m = mateIn(mates, mateId);
  if (m.push === "done") throw new Stop(`You already pushed ${m.name} today.`);
  if (m.push !== "can") throw new Stop(m.now === "went" ? `${m.name} already went today.` : m.going ? `${m.name} is already going ${whenText(m.going.day, m.going.at, dayOf(now))}.` : `${m.name} doesn't have a gym day today.`);
  const [fresh] = await sql`insert into club_pushes (from_id, to_id, day) values (${me}, ${m.id}, ${dayOf(now)}) on conflict do nothing returning 1`;
  if (!fresh) throw new Stop(`You already pushed ${m.name} today.`);
  return (await tell([{ to: m.id, title: `${self.name} is waiting for you`, body: "You haven't gone to the gym today. Tell your crew when you're going." }], now)) > 0;
}
// People who had said "I'm in" keep their own time, and are told that their friend's changed.
async function letGo(me: string, name: string, mates: Mate[], words: string): Promise<Note[]> {
  const rows = await sql`update club_going set with_id = null where with_id = ${me} returning person_id`;
  return rows.filter((r) => mates.some((m) => m.id === r.person_id)).map((r) => ({ to: r.person_id, title: `${name} ${words}`, body: "Open the Club to change your own time." }));
}
export async function setGoing(me: string, when: "today" | "tomorrow", at: number, now = new Date()): Promise<Note[]> {
  const today = dayOf(now), day = when === "tomorrow" ? addDays(today, 1) : today;
  if (!Number.isInteger(at) || at < 300 || at > 1380 || at % 30) throw new Stop("Choose a time from 5 am to 11 pm.");
  if (day === today && at < minuteOf(now) - 15) throw new Stop("That time is already over. Choose a later one.");
  const { mates, self } = await inCrew(me, now); if (day === today && self.now === "went") throw new Stop("You already went today. Choose tomorrow.");
  if (!(await allowed(`club-going:${me}`, 20, 60))) throw new Stop("Too many changes. Please wait an hour.");
  if (self.going?.day === day && self.going.at === at && !self.going.withId) return [];
  await sql`insert into club_going (person_id, day, at) values (${me}, ${day}, ${at}) on conflict (person_id) do update set day = excluded.day, at = excluded.at, with_id = null`;
  const text = whenText(day, at, today), moved = await letGo(me, self.name, mates, `is now going ${text}`), told = new Set(moved.map((n) => n.to));
  // The whole crew hears about it twice in 12 hours at most, however often the time changes.
  if (!(await allowed(`club-going-crew:${me}`, 2, 720))) return moved;
  return [...moved, ...mates.filter((m) => !m.me && !told.has(m.id) && !(day === today && m.now === "went")).map((m) => ({ to: m.id, title: `${self.name} is going ${text}`, body: "Are you in?" }))];
}
export async function joinGoing(me: string, mateId: string, now = new Date()): Promise<Note[]> {
  const today = dayOf(now), { mates, self } = await inCrew(me, now), m = mateIn(mates, mateId), lead = mates.find((x) => x.id === m.going?.withId && x.going) ?? m, g = lead.going;
  if (!g || g.past) throw new Stop(`${lead.name} isn't going then any more.`);
  if (lead.me || (self.going?.withId === lead.id && self.going.day === g.day && self.going.at === g.at)) return [];
  if (g.day === today && self.now === "went") throw new Stop("You already went today.");
  if (!(await allowed(`club-going:${me}`, 20, 60))) throw new Stop("Too many changes. Please wait an hour.");
  // Only if the friend's time is still the one on the screen.
  const [ok] = await sql`insert into club_going (person_id, day, at, with_id) select ${me}, day, at, person_id from club_going where person_id = ${lead.id} and day = ${g.day} and at = ${g.at} on conflict (person_id) do update set day = excluded.day, at = excluded.at, with_id = excluded.with_id returning 1`;
  if (!ok) throw new Stop(`${lead.name} just changed the time. Please look again.`);
  const text = whenText(g.day, g.at, today), moved = (await letGo(me, self.name, mates, `is now going ${text}`)).filter((n) => n.to !== lead.id);
  return (await allowed(`club-in:${me}:${lead.id}`, 2, 720)) ? [{ to: lead.id, title: `${self.name} is in`, body: `You're going together ${text}.` }, ...moved] : moved;
}
export async function notGoing(me: string, now = new Date()): Promise<Note[]> {
  const { mates, self } = await inCrew(me, now), g = self.going; await sql`delete from club_going where person_id = ${me}`;
  const notes = await letGo(me, self.name, mates, "isn't going any more"); if (!g || g.past) return [];
  return g.withId && mates.some((m) => m.id === g.withId) ? [...notes, { to: g.withId, title: `${self.name} isn't going any more`, body: `You're still down for ${minuteText(g.at)}.` }] : notes;
}
