// People who asked about joining. Always called inside inGym().
import type { Tx } from "./db";
import { Stop, firstTime, isId } from "./store";
import { SOURCES, addDays, clean, cleanPhone, daysBetween, isDay, nameProblem, personName, phoneProblem } from "./rules";
export type Enquiry = { id: string; name: string; phone: string; source: string; note: string; status: "open" | "joined" | "lost"; follow_on: string | null; lost_reason: string; member_id: string | null; came_on: string; closed_on: string | null; saved_by: string | null };
const GONE = "This enquiry can't be found. Please reload the page.";
const checkDay = (follow: unknown, day: string) => { if (!isDay(follow) || follow < day || daysBetween(day, follow) > 365) throw new Stop("Choose a day to follow up, from today onwards."); return follow; };
export async function saveEnquiry(tx: Tx, day: string, f: { key: string; name: string; phone: string; source: string; note: string; followOn: string }) {
  const name = personName(f.name), phone = cleanPhone(f.phone), problem = nameProblem(name) || phoneProblem(phone);
  if (problem) throw new Stop(problem);
  if (!(SOURCES as readonly string[]).includes(f.source)) throw new Stop("Choose how they came to you.");
  const follow = checkDay(f.followOn, day), [member] = await tx`select name from members where phone = ${phone} limit 1`;
  if (member) throw new Stop(`This number belongs to ${member.name}, who is already in Members.`);
  if (!(await firstTime(tx, f.key))) return;
  const done = await tx`insert into enquiries (gym_id, name, phone, source, note, follow_on, came_on) values (current_setting('app.gym_id')::uuid, ${name}, ${phone}, ${f.source}, ${clean(f.note, 200)}, ${follow}, ${day}) on conflict do nothing returning id`;
  if (!done.length) throw new Stop("An enquiry with this number is already on your list.");
}
// After talking to them: the next day to call, and anything worth remembering.
export async function followLater(tx: Tx, day: string, id: string, f: { followOn: string; note: string }) {
  const follow = checkDay(f.followOn, day);
  if (!isId(id) || !(await tx`update enquiries set follow_on = ${follow}, note = ${clean(f.note, 200)} where id = ${id} and status = 'open' returning id`).length) throw new Stop(GONE);
}
export async function closeEnquiry(tx: Tx, day: string, id: string, reason: string) {
  const why = clean(reason, 60); if (why.length < 3) throw new Stop("Choose why they aren't joining.");
  if (!isId(id) || !(await tx`update enquiries set status = 'lost', follow_on = null, lost_reason = ${why}, closed_on = ${day} where id = ${id} and status = 'open' returning id`).length) throw new Stop(GONE);
}
export async function reopenEnquiry(tx: Tx, day: string, id: string) {
  const [e] = isId(id) ? await tx`select phone from enquiries where id = ${id} and status = 'lost'` : []; if (!e) throw new Stop(GONE);
  if ((await tx`select 1 from enquiries where phone = ${e.phone} and status = 'open'`).length) throw new Stop("An enquiry with this number is already on your list.");
  await tx`update enquiries set status = 'open', follow_on = ${day}, lost_reason = '', closed_on = null where id = ${id}`;
}
const COLS = (tx: Tx) => tx`id, name, phone, source, note, status, follow_on, lost_reason, member_id, came_on, closed_on, saved_by`;
// Everyone still open, and those settled in the last three months.
export const getEnquiries = (tx: Tx, day: string) => tx<Enquiry[]>`select ${COLS(tx)} from enquiries where status = 'open' or closed_on > ${addDays(day, -90)} order by follow_on, closed_on desc, created_at`;
export const allEnquiries = (tx: Tx) => tx<Enquiry[]>`select ${COLS(tx)} from enquiries order by came_on desc, created_at desc`;
export const getEnquiry = async (tx: Tx, id: unknown): Promise<Enquiry | undefined> => (isId(id) ? (await tx<Enquiry[]>`select ${COLS(tx)} from enquiries where id = ${id} and status = 'open'`)[0] : undefined);
export const toCall = async (tx: Tx, day: string) => (await tx`select count(*)::int as n from enquiries where status = 'open' and follow_on <= ${day}`)[0].n as number;
// Of the people who asked in this time, how many have joined so far.
export const enquiryFigures = async (tx: Tx, from: string, before: string) => (await tx<{ asked: number; joined: number }[]>`select count(*)::int as asked, count(*) filter (where status = 'joined')::int as joined from enquiries where came_on >= ${from} and came_on < ${before}`)[0];
