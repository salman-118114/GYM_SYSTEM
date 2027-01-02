// On a rest day the gym is often closed. A walk, a light run or a room workout then brings one missed day's money back.
import { sql } from "./db";
import { allowed } from "./accounts";
import { daysWent, planOf, type Person } from "./club";
import { MOVES, stateOf, tally, type MoveKind } from "./club-rules";
import { addDays, dayOf } from "./rules";
import { Stop } from "./store";
type Who = Pick<Person, "id" | "member_id">;
const HOURS = 6; // a move that was never finished is forgotten after this

// The move that is running, with the seconds still to go. One started late at night can be finished after midnight.
export async function moving(personId: string, now = new Date()) {
  const [m] = await sql`select kind, day, started_at from club_moves where person_id = ${personId} and done_at is null and started_at > ${new Date(+now - HOURS * 36e5)} and day >= ${addDays(dayOf(now), -1)} order by day desc limit 1`;
  return m ? { kind: m.kind as MoveKind, day: m.day as string, left: Math.max(0, Math.ceil(MOVES[m.kind as MoveKind].minutes * 60 - (+now - +m.started_at) / 1000)) } : null;
}
export async function startMove(p: Who, kind: string, now = new Date()) {
  if (!Object.hasOwn(MOVES, kind)) throw new Stop("Choose a walk, a light run or a room workout.");
  const day = dayOf(now), plan = await planOf(p.id), { went, moved } = await daysWent(p);
  if (!plan || stateOf(plan, went, day, day) !== "rest") throw new Stop("You can win money back on your rest days only.");
  if (moved.has(day)) throw new Stop("You already won a day back today.");
  if (!tally(plan, went, day, moved).lost) throw new Stop("Nothing is cut, so there's nothing to win back.");
  if (!(await allowed(`club-move:${p.id}`, 20, 60))) throw new Stop("Too many tries. Please wait an hour.");
  await sql`insert into club_moves (person_id, day, kind, started_at) values (${p.id}, ${day}, ${kind}, ${now}) on conflict (person_id, day) do update set kind = excluded.kind, started_at = excluded.started_at where club_moves.done_at is null`;
}
export async function finishMove(personId: string, now = new Date()) {
  const m = await moving(personId, now); if (!m) throw new Stop("This one has ended. Start again.");
  if (m.left > 0) throw new Stop(`Keep going. ${Math.ceil(m.left / 60)} more min.`);
  await sql`update club_moves set done_at = ${now} where person_id = ${personId} and day = ${m.day} and done_at is null`;
}
export const stopMove = (personId: string) => sql`delete from club_moves where person_id = ${personId} and done_at is null`;
