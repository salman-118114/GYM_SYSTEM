// Everything that reads or changes a gym's own data. Always called inside inGym(), so it only sees that gym.
import type { Tx } from "./db";
import { newCode } from "./codes";
import { MODES, EXPENSE_MODES, addDays, canRenew, clean, cleanPhone, dayOf, daysBetween, isDay, nameProblem, personName, phoneProblem, renewedUntil, rupees, statusOf, type Member, type Mode, type Settings } from "./rules";

// Thrown for anything staff can fix. The message is shown to them, and nothing is saved.
export class Stop extends Error {}
const need = (problem: string) => { if (problem) throw new Stop(problem); };
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 10_000_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (id: unknown): id is string => typeof id === "string" && UUID.test(id);
const CHANGED = "This record just changed. Nothing was saved, please check and try again.";

// False when this form was already saved, such as after a double tap or a retry on a slow connection.
async function firstTime(tx: Tx, key: string) {
  if (!isId(key)) throw new Stop("Please reload the page and try again.");
  return (await tx`insert into form_keys (gym_id, key) values (current_setting('app.gym_id')::uuid, ${key}) on conflict do nothing returning key`).length > 0;
}

export type Plan = { id: string; name: string; days: number; price: number; active: boolean };
export const getPlans = (tx: Tx) => tx<Plan[]>`select id, name, days, price, active from plans where active order by position, days`;

const memberRows = (tx: Tx, where = tx``) => tx<Member[]>`
  select m.id, m.name, m.phone, m.code, m.joined_on, m.whatsapp_off, s.plan_id, s.plan_name, s.ends,
    coalesce(d.due, 0)::int as due, d.due_since,
    (select (c.at at time zone 'Asia/Kolkata')::date from checkins c where c.member_id = m.id and c.result in ('good', 'warn') order by c.at desc limit 1) as seen_on
  from members m
  join lateral (select plan_id, plan_name, ends from memberships where member_id = m.id order by ends desc, created_at desc limit 1) s on true
  left join lateral (
    select sum(o.owed) as due, min(o.sold_on) as due_since from (
      select ms.sold_on, ms.price - coalesce((select sum(p.amount) from payments p where p.membership_id = ms.id), 0) as owed from memberships ms where ms.member_id = m.id
    ) o where o.owed > 0) d on true
  ${where} order by lower(m.name), m.created_at`;
export const getMembers = (tx: Tx) => memberRows(tx);
export const getMember = async (tx: Tx, id: string): Promise<Member | undefined> => (isId(id) ? (await memberRows(tx, tx`where m.id = ${id}`))[0] : undefined);
// Holds the member while money is saved, so two people can't collect the same dues at once.
export async function lockMember(tx: Tx, id: string) {
  if (!isId(id) || !(await tx`select id from members where id = ${id} for update`).length) throw new Stop("This member can't be found.");
  return (await getMember(tx, id))!;
}

export type Discount = { price: number; reason: string } | null;
const checkDiscount = (full: number, d: Discount) => {
  if (!d) return { price: full, reason: null };
  if (!whole(d.price) || d.price >= full) throw new Stop(`The new price must be less than ${rupees(full)}.`);
  const reason = clean(d.reason, 60);
  if (reason.length < 3) throw new Stop("Choose a reason for the discount.");
  return { price: d.price, reason };
};
const checkPaid = (paid: number, price: number, mode: string) => {
  if (!whole(paid) || paid > price) throw new Stop(`Enter a whole amount up to ${rupees(price)}.`);
  if (paid && !MODES.includes(mode as Mode)) throw new Stop("Choose how they paid.");
};
async function planFor(tx: Tx, id: string) {
  const [plan] = isId(id) ? await tx<Plan[]>`select id, name, days, price, active from plans where id = ${id} and active` : [];
  if (!plan) throw new Stop("Choose a plan.");
  return plan;
}
const GYM = (tx: Tx) => tx`current_setting('app.gym_id')::uuid`;

async function insertMember(tx: Tx, name: string, phone: string, day: string, imported: boolean) {
  const [m] = await tx`insert into members (gym_id, name, phone, code, joined_on, imported) values (${GYM(tx)}, ${name}, ${phone}, ${newCode()}, ${day}, ${imported}) returning id`;
  return m.id as string;
}
async function insertPayment(tx: Tx, memberId: string, membershipId: string, amount: number, mode: string, day: string) {
  if (amount) await tx`insert into payments (gym_id, member_id, membership_id, amount, mode, paid_on) values (${GYM(tx)}, ${memberId}, ${membershipId}, ${amount}, ${mode}, ${day})`;
}

export type NewMember = { key: string; name: string; phone: string; planId: string; expectPrice: number; paid: number; mode: string; discount: Discount };
export async function addMember(tx: Tx, day: string, f: NewMember) {
  const name = personName(f.name), phone = cleanPhone(f.phone);
  need(nameProblem(name)); need(phoneProblem(phone));
  const plan = await planFor(tx, f.planId);
  if (plan.price !== f.expectPrice) throw new Stop("This plan's price just changed. Please reload the page.");
  const { price, reason } = checkDiscount(plan.price, f.discount);
  checkPaid(f.paid, price, f.mode);
  if (!(await firstTime(tx, f.key))) throw new Stop("This member was already saved. You'll find them in Members.");
  const id = await insertMember(tx, name, phone, day, false);
  const [ms] = await tx`insert into memberships (gym_id, member_id, plan_id, plan_name, kind, sold_on, ends, full_price, price, discount_reason)
    values (${GYM(tx)}, ${id}, ${plan.id}, ${plan.name}, 'joining', ${day}, ${addDays(day, plan.days)}, ${plan.price}, ${price}, ${reason}) returning id`;
  await insertPayment(tx, id, ms.id, f.paid, f.mode, day);
  return id;
}

export type OldMember = { name: string; phone: string; plan: string; ends: string; due: number };
// People who were members before the gym started using the app: their end date and dues are kept, and nothing is counted as new income.
export async function importMembers(tx: Tx, day: string, key: string, rows: OldMember[]) {
  if (!Array.isArray(rows) || !rows.length) throw new Stop("There are no members to add.");
  if (rows.length > 2000) throw new Stop("Add up to 2,000 members at a time.");
  const plans = await getPlans(tx), ready = rows.map((r, i) => {
    const name = personName(r.name), phone = cleanPhone(r.phone), plan = plans.find((p) => p.name.toLowerCase() === clean(r.plan).toLowerCase());
    const problem = nameProblem(name) || (phone ? phoneProblem(phone) : "") || (!plan ? "Choose a plan." : "") || (!isDay(r.ends) || Math.abs(daysBetween(day, r.ends)) > 3650 ? "Check the end date." : "") || (!whole(r.due) ? "Check the dues." : "");
    if (problem) throw new Stop(rows.length > 1 ? `Row ${i + 1}: ${problem}` : problem);
    return { name, phone, plan: plan!, ends: r.ends, due: r.due };
  });
  if (!(await firstTime(tx, key))) throw new Stop("These members were already saved.");
  const ids: string[] = [];
  for (const r of ready) {
    const id = await insertMember(tx, r.name, r.phone, day, true);
    await tx`insert into memberships (gym_id, member_id, plan_id, plan_name, kind, sold_on, ends, full_price, price) values (${GYM(tx)}, ${id}, ${r.plan.id}, ${r.plan.name}, 'import', ${day}, ${r.ends}, ${r.due}, ${r.due})`;
    ids.push(id);
  }
  return ids;
}

// `expect` is the amount the screen showed. If it is no longer right, nothing is saved.
export async function collectDue(tx: Tx, day: string, f: { key: string; memberId: string; amount: number; mode: string; expect: number }) {
  const member = await lockMember(tx, f.memberId);
  if (!(await firstTime(tx, f.key))) return member.due;
  if (member.due !== f.expect || !member.due) throw new Stop(CHANGED);
  if (!f.amount) throw new Stop(`Enter a whole amount from ₹1 to ${rupees(member.due)}.`);
  checkPaid(f.amount, member.due, f.mode);
  const open = await tx<{ id: string; owed: number }[]>`select ms.id, (ms.price - coalesce((select sum(p.amount) from payments p where p.membership_id = ms.id), 0))::int as owed from memberships ms where ms.member_id = ${member.id} order by ms.sold_on, ms.created_at`;
  let left = f.amount;
  for (const o of open) { // oldest first
    const part = Math.min(left, Math.max(o.owed, 0));
    await insertPayment(tx, member.id, o.id, part, f.mode, day);
    left -= part;
  }
  if (left) throw new Stop(CHANGED);
  await tx`delete from reminders where member_id = ${member.id}`; // paid, so a later reminder starts fresh
  return member.due - f.amount;
}

export async function renew(tx: Tx, day: string, f: { key: string; memberId: string; planId: string; paid: number; mode: string; discount: Discount; expectPrice: number; expectUntil: string }) {
  const member = await lockMember(tx, f.memberId);
  if (!(await firstTime(tx, f.key))) return { until: member.ends, left: 0 };
  const plan = await planFor(tx, f.planId), until = renewedUntil(member, day, plan.days);
  if (!canRenew(member, day) || plan.price !== f.expectPrice || until !== f.expectUntil) throw new Stop(CHANGED);
  const { price, reason } = checkDiscount(plan.price, f.discount);
  checkPaid(f.paid, price, f.mode);
  const [ms] = await tx`insert into memberships (gym_id, member_id, plan_id, plan_name, kind, sold_on, ends, full_price, price, discount_reason)
    values (${GYM(tx)}, ${member.id}, ${plan.id}, ${plan.name}, 'renewal', ${day}, ${until}, ${plan.price}, ${price}, ${reason}) returning id`;
  await insertPayment(tx, member.id, ms.id, f.paid, f.mode, day);
  await tx`delete from reminders where member_id = ${member.id}`;
  return { until, left: price - f.paid };
}

export async function editMember(tx: Tx, id: string, name: string, phone: string) {
  name = personName(name); phone = cleanPhone(phone);
  need(nameProblem(name)); need(phoneProblem(phone));
  if (!isId(id) || !(await tx`update members set name = ${name}, phone = ${phone} where id = ${id} returning id`).length) throw new Stop("This member can't be found.");
}
export async function replaceCode(tx: Tx, id: string) {
  if (!isId(id) || !(await tx`update members set code = ${newCode()} where id = ${id} returning id`).length) throw new Stop("This member can't be found.");
}

export type Scan = { outcome: "good" | "warn" | "bad" | "repeat" | "unknown"; name?: string; id?: string; lastAt?: Date };
export async function checkIn(tx: Tx, who: { code: string } | { id: string }, rules: Pick<Settings, "graceDays" | "repeatScanHours">, now = new Date(), day = dayOf(now)): Promise<Scan> {
  const [found] = "code" in who
    ? await tx`select id from members where code = ${clean(who.code, 40).toUpperCase()} for update`
    : isId(who.id) ? await tx`select id from members where id = ${who.id} for update` : [];
  if (!found) return { outcome: "unknown" };
  const member = (await getMember(tx, found.id))!, { kind } = statusOf(member, day, rules.graceDays);
  const [last] = await tx`select at from checkins where member_id = ${member.id} and result in ('good', 'warn') order by at desc limit 1`;
  const repeat = kind !== "bad" && last && now.getTime() - last.at.getTime() < rules.repeatScanHours * 36e5;
  const result = kind === "bad" ? "expired" : repeat ? "repeat" : kind;
  // Holding the same code up again should not fill the staff list. Second scans a minute apart are kept, so the owner sees each one.
  const same = repeat || kind === "bad"
    ? await tx`update checkins set at = ${now} where id = (select id from checkins where member_id = ${member.id} order by at desc limit 1) and result = ${result} and cleared_at is null and at > ${new Date(now.getTime() - (repeat ? 6e4 : 6e5))} returning id` : [];
  if (!same.length) await tx`insert into checkins (gym_id, member_id, at, result) values (${GYM(tx)}, ${member.id}, ${now}, ${result})`;
  return { outcome: repeat ? "repeat" : kind, name: member.name, id: member.id, lastAt: last?.at };
}
export type Visit = { id: string; member_id: string; name: string; at: Date; result: string; cleared_at: Date | null };
export const getVisits = (tx: Tx, day: string, limit = 500) => tx<Visit[]>`
  select c.id, c.member_id, m.name, c.at, c.result, c.cleared_at from checkins c join members m on m.id = c.member_id
  where c.at >= (${day}::date::timestamp at time zone 'Asia/Kolkata') and c.at < ((${day}::date + 1)::timestamp at time zone 'Asia/Kolkata') order by c.at desc limit ${limit}`;

// Everyone whose QR was scanned again too soon, latest first, with the check-in it followed. Scans the owner has cleared are left out.
export function scannedTwice(visits: Visit[]) {
  const found = new Map<string, { id: string; name: string; first?: Date; again: Date[] }>();
  for (const v of visits) if (v.result === "repeat" && !v.cleared_at) { const f = found.get(v.member_id) ?? { id: v.member_id, name: v.name, again: [] }; f.again.unshift(v.at); found.set(v.member_id, f); }
  for (const f of found.values()) f.first = visits.find((v) => v.member_id === f.id && (v.result === "good" || v.result === "warn") && v.at <= f.again[0])?.at;
  return [...found.values()];
}
// Clears only the scans the owner has seen. One that comes in later brings the alert back.
export async function clearScans(tx: Tx, id: string, upTo: Date) {
  if (!isId(id) || !(upTo instanceof Date) || Number.isNaN(upTo.getTime())) throw new Stop("This member can't be found.");
  await tx`update checkins set cleared_at = now() where member_id = ${id} and result = 'repeat' and cleared_at is null and at <= ${upTo}`;
}

export async function markReminded(tx: Tx, day: string, id: string, list: string) {
  if (!isId(id) || !["due", "expiring", "ended", "absent"].includes(list)) throw new Stop("This member can't be found.");
  await tx`insert into reminders (gym_id, member_id, list, sent_on) values (${GYM(tx)}, ${id}, ${list}, ${day}) on conflict (member_id, list) do update set sent_on = excluded.sent_on`;
}
// A reminder counts for a week. After that the button offers to remind them again.
export const getReminded = async (tx: Tx, day: string) => (await tx`select list, member_id from reminders where sent_on > ${addDays(day, -7)}`).map((r) => `${r.list}-${r.member_id}`);

/* Expenses and the cash drawer */
export type Expense = { id: string; spent_on: string; type: string; note: string; amount: number; mode: string; saved_by: string | null };
export async function addExpense(tx: Tx, day: string, types: string[], f: { key: string; type: string; note: string; amount: number; mode: string }) {
  const note = clean(f.note, 60);
  if (f.type !== "Other" && !types.includes(f.type)) throw new Stop("Choose what it was for.");
  if (!whole(f.amount) || !f.amount) throw new Stop("Enter a whole amount, ₹1 or more.");
  if (f.type === "Other" && note.length < 3) throw new Stop("Say what it was.");
  if (!(EXPENSE_MODES as readonly string[]).includes(f.mode)) throw new Stop("Choose how it was paid.");
  if (await firstTime(tx, f.key)) await tx`insert into expenses (gym_id, spent_on, type, note, amount, mode) values (${GYM(tx)}, ${day}, ${f.type}, ${note}, ${f.amount}, ${f.mode})`;
}
export const getExpenses = (tx: Tx, from: string, before: string) => tx<Expense[]>`select id, spent_on, type, note, amount, mode, saved_by from expenses where spent_on >= ${from} and spent_on < ${before} order by spent_on desc, created_at desc`;

export type Closing = { day: string; opening: number; cash_in: number; cash_out: number; counted: number; leave: number; reason: string };
export const getClosings = (tx: Tx, limit = 31) => tx<Closing[]>`select day, opening, cash_in, cash_out, counted, leave, reason from closings order by day desc limit ${limit}`;
// What should be in the drawer: what was left at the last closing, plus all cash since, less cash spent since.
export async function getDrawer(tx: Tx, day: string) {
  const [last] = await tx<Closing[]>`select * from closings where day < ${day} order by day desc limit 1`;
  const since = last?.day ?? "2000-01-01";
  const [row] = await tx<{ cash_in: number; cash_out: number }[]>`select
    (select coalesce(sum(amount), 0)::int from payments where mode = 'Cash' and paid_on > ${since} and paid_on <= ${day}) as cash_in,
    (select coalesce(sum(amount), 0)::int from expenses where mode = 'Cash' and spent_on > ${since} and spent_on <= ${day}) as cash_out`;
  const opening = last?.leave ?? 0;
  return { opening, cash_in: row.cash_in, cash_out: row.cash_out, expected: opening + row.cash_in - row.cash_out, since: last?.day ?? null };
}
export async function closeDay(tx: Tx, day: string, f: { counted: number; leave: number; reason: string; expect: number }) {
  const d = await getDrawer(tx, day), reason = clean(f.reason, 60);
  if (d.expected !== f.expect) throw new Stop("Cash changed while you were counting. Please check again.");
  if (!whole(f.counted)) throw new Stop("Enter the cash you counted.");
  if (!whole(f.leave) || f.leave > f.counted) throw new Stop(`Enter a whole amount up to ${rupees(f.counted)}.`);
  if (f.counted !== d.expected && reason.length < 3) throw new Stop("Write what happened, or \"Not known\".");
  await tx`insert into closings (gym_id, day, opening, cash_in, cash_out, counted, leave, reason) values (${GYM(tx)}, ${day}, ${d.opening}, ${d.cash_in}, ${d.cash_out}, ${f.counted}, ${f.leave}, ${f.counted === d.expected ? "" : reason})
    on conflict (gym_id, day) do update set opening = excluded.opening, cash_in = excluded.cash_in, cash_out = excluded.cash_out, counted = excluded.counted, leave = excluded.leave, reason = excluded.reason`;
}

/* Figures for the dashboard and reports */
export type MonthFigures = { collected: number; spent: number; refunded: number; joined: number; renewed: number; ended: number; daily: Record<string, number> };
export async function monthFigures(tx: Tx, month: string, day: string): Promise<MonthFigures> {
  const from = month + "-01", before = addDays(from, 32).slice(0, 7) + "-01";
  const [[n], daily] = await Promise.all([
    tx`select
      (select coalesce(sum(amount), 0)::int from payments where paid_on >= ${from} and paid_on < ${before}) as collected,
      (select coalesce(sum(amount), 0)::int from expenses where spent_on >= ${from} and spent_on < ${before}) as spent,
      (select coalesce(sum(amount), 0)::int from refunds where refunded_on >= ${from} and refunded_on < ${before}) as refunded,
      (select count(*)::int from memberships where kind = 'joining' and sold_on >= ${from} and sold_on < ${before}) as joined,
      (select count(*)::int from memberships where kind = 'renewal' and sold_on >= ${from} and sold_on < ${before}) as renewed,
      (select count(*)::int from (select max(ends) as ends from memberships group by member_id) e where ends >= ${from} and ends < least(${before}::date, ${day}::date)) as ended`,
    tx`select paid_on, sum(amount)::int as amount from payments where paid_on >= ${from} and paid_on < ${before} group by paid_on`
  ]);
  return { ...(n as Omit<MonthFigures, "daily">), daily: Object.fromEntries(daily.map((d) => [d.paid_on, d.amount])) };
}
export type Paid = { id: string; member_id: string; name: string; paid_on: string; amount: number; mode: string; plan_name: string; kind: string; saved_by: string | null };
export const getPayments = (tx: Tx, from: string, before: string) => tx<Paid[]>`
  select p.id, p.member_id, m.name, p.paid_on, p.amount, p.mode, p.saved_by, ms.plan_name, ms.kind from payments p join members m on m.id = p.member_id join memberships ms on ms.id = p.membership_id
  where p.paid_on >= ${from} and p.paid_on < ${before} order by p.created_at desc`;
export type Off = { id: string; member_id: string; name: string; plan_name: string; kind: string; sold_on: string; full_price: number; price: number; discount_reason: string; saved_by: string | null };
export const getDiscounts = (tx: Tx, from: string, before: string) => tx<Off[]>`
  select ms.id, ms.member_id, m.name, ms.plan_name, ms.kind, ms.sold_on, ms.full_price, ms.price, ms.discount_reason, ms.saved_by from memberships ms join members m on m.id = ms.member_id
  where ms.discount_reason is not null and ms.sold_on >= ${from} and ms.sold_on < ${before} order by ms.created_at desc`;
export type Refund = { id: string; member_id: string; name: string; amount: number; refunded_on: string };
export const getRefunds = (tx: Tx, from: string, before: string) => tx<Refund[]>`select r.id, r.member_id, m.name, r.amount, r.refunded_on from refunds r join members m on m.id = r.member_id where r.refunded_on >= ${from} and r.refunded_on < ${before} order by r.refunded_on desc, r.created_at desc`;
// Monday first.
export const visitsByWeekday = async (tx: Tx, from: string, before: string) => {
  const rows = await tx`select extract(isodow from at at time zone 'Asia/Kolkata')::int as d, count(*)::int as n from checkins
    where result in ('good', 'warn') and at >= (${from}::date::timestamp at time zone 'Asia/Kolkata') and at < (${before}::date::timestamp at time zone 'Asia/Kolkata') group by 1`;
  return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, i) => [name, rows.find((r) => r.d === i + 1)?.n ?? 0] as [string, number]);
};
export async function memberHistory(tx: Tx, id: string) {
  const [sold, paid, visits, refunds] = await Promise.all([
    tx<{ id: string; plan_name: string; kind: string; sold_on: string; ends: string; full_price: number; price: number; discount_reason: string | null; saved_by: string | null }[]>`select id, plan_name, kind, sold_on, ends, full_price, price, discount_reason, saved_by from memberships where member_id = ${id} order by created_at desc`,
    tx<{ id: string; amount: number; mode: string; paid_on: string; saved_by: string | null }[]>`select id, amount, mode, paid_on, saved_by from payments where member_id = ${id} order by created_at desc`,
    tx<{ at: Date; result: string }[]>`select at, result from checkins where member_id = ${id} order by at desc limit 10`,
    tx<{ id: string; amount: number; refunded_on: string }[]>`select id, amount, refunded_on from refunds where member_id = ${id} order by created_at desc`
  ]);
  return { sold, paid, visits, refunds };
}

export async function savePlans(tx: Tx, rows: { id?: string; name: string; days: number; price: number }[]) {
  if (!Array.isArray(rows) || !rows.length) throw new Stop("Keep at least one plan.");
  if (rows.length > 12) throw new Stop("You can have up to 12 plans.");
  const plans = rows.map((r) => ({ id: r.id, name: clean(r.name, 30), days: r.days, price: r.price }));
  for (const p of plans) {
    if (p.name.length < 2) throw new Stop("Give every plan a name.");
    if (!whole(p.days) || p.days < 1 || p.days > 1500) throw new Stop(`${p.name}: enter the number of days, from 1 to 1,500.`);
    if (!whole(p.price) || p.price > 1_000_000) throw new Stop(`${p.name}: enter a whole price.`);
  }
  if (new Set(plans.map((p) => p.name.toLowerCase())).size !== plans.length) throw new Stop("Two plans have the same name.");
  // Old members keep their plan, so a removed plan is only hidden.
  await tx`update plans set active = false`;
  for (const [i, p] of plans.entries()) {
    const done = isId(p.id) ? await tx`update plans set name = ${p.name}, days = ${p.days}, price = ${p.price}, position = ${i}, active = true where id = ${p.id} returning id` : [];
    if (!done.length) await tx`insert into plans (gym_id, name, days, price, position) values (${GYM(tx)}, ${p.name}, ${p.days}, ${p.price}, ${i})`;
  }
}
