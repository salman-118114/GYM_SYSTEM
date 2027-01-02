// What friends in a crew can do for each other: push someone who hasn't gone, and say when they're going.
// The functions return the alerts to send, so a slow phone never holds up the change itself.
import { sql } from "./db";
import { allowed } from "./accounts";
import { crewOf, type Mate } from "./crew";
import { tell, type Note } from "./remind";
import { addDays, dayOf, firstName, minuteOf, minuteText } from "./rules";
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

// Runs every minute by day. Whoever pushed someone hears that it worked, whether the visit was tapped or seen at a gym's gate.
export async function thankPushers(now = new Date()): Promise<Note[]> {
  const m = minuteOf(now), day = dayOf(now); if (m < 300 || m >= 1380) return [];
  const rows = await sql`update club_pushes x set thanked = true from club_people t left join members g on g.id = t.member_id and g.code = t.member_code
    where x.day = ${day} and not x.thanked and t.id = x.to_id and (exists (select 1 from club_visits v where v.person_id = t.id and v.day = ${day})
      or exists (select 1 from checkins c where c.member_id = g.id and c.result in ('good', 'warn') and (c.at at time zone 'Asia/Kolkata')::date = ${day}))
      and (select crew_id from club_crew_people where person_id = x.from_id) = (select crew_id from club_crew_people where person_id = x.to_id) returning x.from_id, t.name`;
  return rows.map((r) => ({ to: r.from_id, title: `Your push worked. ${firstName(r.name)} went!`, body: "That visit is thanks to you." }));
}
// Once a day per crew, in the morning, so there's time to act. Each run of missed days is told once, and never while the person has said they're going.
export async function rescues(now = new Date()): Promise<Note[]> {
  const m = minuteOf(now), day = dayOf(now), notes: Note[] = []; if (m < 540 || m >= 1260) return [];
  const crews = await sql`update club_crews c set checked_on = ${day} where checked_on is distinct from ${day} and (select count(*) from club_crew_people p where p.crew_id = c.id) > 1 returning (select person_id from club_crew_people p where p.crew_id = c.id order by joined_at limit 1) as person_id`;
  for (const { person_id } of crews) try {
    const away: Mate[] = [], mates = (await crewOf(person_id, day, m))?.mates ?? [];
    for (const x of mates) if (x.away && x.now === "today" && !(x.going && !x.going.past)) { const [fresh] = await sql`insert into club_rescues (person_id, since) values (${x.id}, ${x.away.since}) on conflict (person_id) do update set since = excluded.since where club_rescues.since <> excluded.since returning 1`; if (fresh) away.push(x); }
    for (const to of mates) { const who = away.filter((x) => x.id !== to.id); if (who.length) notes.push({ to: to.id, title: who.length > 1 ? `${who.length} friends need a push` : `${who[0].name} missed ${who[0].away!.missed} gym days in a row`, body: who.length > 1 ? `Bring ${who.map((x) => x.name).join(" and ")} back.` : "Send a push and bring your friend back." }); }
  } catch (e) { console.error("Crew rescue:", (e as Error).message); }
  return notes;
}
export const friendsJob = async (now = new Date()) => { await tell([...(await thankPushers(now)), ...(await rescues(now))], now); };
