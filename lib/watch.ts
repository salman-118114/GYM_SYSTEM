// What the owner should hear about: money that looks wrong, money that came back after a reminder, and the day in one message.
import type { Tx } from "./db";
import { addDays, daysBetween, followLists, longDate, plural, rupees, shortDate, MODES, type Member } from "./rules";
import { getClosings, getDiscounts, getExpenses, getMembers, getPayments, getVisits, type Closing, type Off } from "./store";

/* Money alerts, for the owner only. They stay for a week, or until the owner clears them. */
export type Alert = { key: string; title: string; text: string; url: string };
export const ALERT_DAYS = 7;
export function alertsFrom(closings: Closing[], offs: Off[], day: string, bigDiscount: number): Alert[] {
  const from = addDays(day, -ALERT_DAYS), found: (Alert & { on: string })[] = [];
  for (const c of closings) {
    const gap = c.counted - (c.opening + c.cash_in - c.cash_out);
    // Counting again gives a new key, so a cleared alert comes back if the numbers change.
    if (gap && c.day > from) found.push({ on: c.day, key: `cash-${c.day}-${gap}`, title: `Cash was ${rupees(Math.abs(gap))} ${gap < 0 ? "short" : "over"}`, text: `${shortDate(c.day)}${c.reason && `, ${c.reason}`}`, url: "/cash" });
  }
  for (const o of offs) {
    const cut = o.full_price - o.price, percent = Math.round((cut / o.full_price) * 100);
    if (o.sold_on > from && cut * 100 >= o.full_price * bigDiscount) found.push({ on: o.sold_on, key: `off-${o.id}`, title: `${rupees(cut)} off for ${o.name}`, text: `${percent}% off ${o.plan_name}, ${o.discount_reason}${o.saved_by ? `, by ${o.saved_by}` : ""}, ${shortDate(o.sold_on)}`, url: `/members/${o.member_id}` });
  }
  return found.sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0)).map(({ on: _, ...a }) => a);
}
export const moneyAlerts = async (tx: Tx, day: string, bigDiscount: number) => alertsFrom(await getClosings(tx, ALERT_DAYS), await getDiscounts(tx, addDays(day, -ALERT_DAYS), addDays(day, 1)), day, bigDiscount);

/* Money paid within 14 days after a reminder. Dues count when they were owed at the time, and renewals when they were bought after it. */
export async function paidAfterReminder(tx: Tx, from: string, before: string): Promise<{ amount: number; members: number }> {
  const [r] = await tx`select coalesce(sum(p.amount), 0)::int as amount, count(distinct p.member_id)::int as members from payments p join memberships ms on ms.id = p.membership_id
    where p.paid_on >= ${from} and p.paid_on < ${before} and exists (select 1 from reminder_log l where l.member_id = p.member_id and p.created_at >= l.at and p.paid_on <= l.sent_on + 14
      and ((l.list = 'due' and ms.created_at < l.at) or (l.list in ('expiring', 'ended') and ms.kind <> 'training' and ms.created_at >= l.at)))`;
  return { amount: r.amount, members: r.members };
}

/* The day in one message, ready once the cash is closed. */
export type Night = { day: string; paid: [string, number][]; spent: number; visits: number; joined: number; renewed: number; off: number; cash: Pick<Closing, "opening" | "cash_in" | "cash_out" | "counted" | "reason">; due: number; owing: number; tomorrow: string[] };
export async function getNight(tx: Tx, day: string, members?: Member[]): Promise<Night | null> {
  const [cash] = await getClosings(tx, 1); if (cash?.day !== day) return null;
  const all = members ?? (await getMembers(tx)), next = addDays(day, 1), paid = await getPayments(tx, day, next), dues = followLists(all, day, 7).due;
  const [sold] = await tx`select count(*) filter (where kind = 'joining')::int as joined, count(*) filter (where kind = 'renewal')::int as renewed from memberships where sold_on = ${day}`;
  return {
    day, cash, joined: sold.joined, renewed: sold.renewed,
    paid: [...MODES, "Online"].map((m) => [m, paid.filter((p) => p.mode === m).reduce((t, p) => t + p.amount, 0)] as [string, number]).filter(([, n]) => n > 0),
    spent: (await getExpenses(tx, day, next)).reduce((t, e) => t + e.amount, 0),
    visits: new Set((await getVisits(tx, day)).filter((v) => v.result === "good" || v.result === "warn").map((v) => v.member_id)).size,
    off: (await getDiscounts(tx, day, next)).reduce((t, o) => t + o.full_price - o.price, 0),
    due: dues.reduce((t, r) => t + r.member.due, 0), owing: dues.length,
    tomorrow: all.filter((m) => daysBetween(day, m.ends) === 1).map((m) => m.name)
  };
}
export function nightText(gym: string, n: Night) {
  const total = n.paid.reduce((t, [, x]) => t + x, 0), gap = n.cash.counted - (n.cash.opening + n.cash.cash_in - n.cash.cash_out), more = n.tomorrow.length - 5;
  return [
    `*${gym}*, ${longDate(n.day)}`, "",
    `Collected: ${rupees(total)}${n.paid.length ? ` (${n.paid.map(([m, x]) => `${m} ${rupees(x)}`).join(", ")})` : ""}`,
    `Cash drawer: ${gap ? `${rupees(Math.abs(gap))} ${gap < 0 ? "short" : "over"}${n.cash.reason && ` (${n.cash.reason})`}` : "matches"}`,
    ...(n.spent ? [`Spent: ${rupees(n.spent)}`] : []), ...(n.off ? [`Discounts given: ${rupees(n.off)}`] : []),
    `Came in: ${plural(n.visits, "member")}`, `Joined: ${n.joined}, renewed: ${n.renewed}`,
    `Still to collect: ${n.due ? `${rupees(n.due)} from ${plural(n.owing, "member")}` : "nothing"}`,
    `Plans ending tomorrow: ${n.tomorrow.length ? n.tomorrow.slice(0, 5).join(", ") + (more > 0 ? ` and ${more} more` : "") : "none"}`
  ].join("\n");
}
