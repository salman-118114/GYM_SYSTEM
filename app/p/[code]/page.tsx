import type { Metadata } from "next";
import { Mark, Themed, lookOf } from "@/components/themed";
import { Plate, Ring } from "@/components/roll";
import { Qr } from "@/components/qr";
import type { Gym } from "@/lib/accounts";
import { isTest } from "@/lib/online";
import { inGym, sql } from "@/lib/db";
import { getMember, getPlans } from "@/lib/store";
import { billNo, memberBills } from "@/lib/bills";
import { canRenew, daysLeft, isFrozen, shortDate, extras, renewedUntil, endsWhen, firstName, longDate, planLeft, plural, rupees, today } from "@/lib/rules";
import { StayAwake } from "./awake";
import { PayOnline } from "./pay";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your gym pass", robots: { index: false, follow: false } };
export default async function Pass({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ paid?: string }> }) {
  const code = (await params).code.toUpperCase(), [found] = /^[A-Z0-9]{12}$/.test(code) ? await sql`select id, gym_id from members where code = ${code}` : [];
  if (!found) return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>This pass isn't valid</h1><p className="lead">It may have been replaced. Ask your gym's front desk for a new link.</p></main></Themed>;
  const [gym] = await sql<Gym[]>`select * from gyms where id = ${found.gym_id}`, [m, plans, bills] = await inGym(gym.id, async (tx) => [(await getMember(tx, found.id))!, await getPlans(tx), await memberBills(tx, found.id, 6)] as const), day = today(), frozen = isFrozen(m, day), left = daysLeft(m, day), over = left < 0, look = lookOf(gym);
  const online = extras(gym).pay, back = online && (await searchParams).paid === "1", where = online ? "below or at the front desk" : "at the front desk", renew = online && canRenew(m, day) ? plans.filter((p) => p.price > 0).map((p) => ({ id: p.id, name: p.name, price: p.price, until: renewedUntil(m, day, p.days) })) : [];
  const note = over ? `Your plan has ended. Renew ${where} to keep training.` : frozen ? `Your plan is frozen until ${longDate(m.freeze_to!)}. If you come back early, just scan at the gate.` : m.due ? `You have a pending payment. You can pay ${where}.` : left <= 7 ? `Your plan ends ${endsWhen(left)}. Renew ${where}.` : "";
  return <Themed look={look}><StayAwake /><main className="pass"><div className="top"><Mark look={look} /><p className="gym-name">{gym.name}</p></div><section className="pass-top"><Plate /><h1>Hi {firstName(m.name)}</h1><p>Show this at the gate to check in.</p><div className="code"><Qr text={m.code} label="Your check-in QR code" /></div></section><p className="note">Turn your screen brightness up if it doesn't scan. This pass is only for you.</p>
    {note && <p className={`alert ${over ? "bad" : "warn"}`}>{note}</p>}{online && <PayOnline code={m.code} due={m.due} renew={renew} current={m.plan_id} back={back} test={isTest(gym.pay_key)} />}<div className="pass-left"><Ring big text={over ? "0" : String(left)} left={planLeft(m, day, plans)} tone={over ? "bad" : left <= 7 ? "warn" : "good"} /><p><b>{over ? "Plan ended" : left === 0 ? "Last day" : `${plural(left, "day")} left`}</b><span>{m.plan_name} plan</span></p></div><dl className="sums num"><div><dt>Plan</dt><dd>{m.plan_name}</dd></div><div><dt>{over ? "Ended on" : "Valid until"}</dt><dd>{longDate(m.ends)}</dd></div><div><dt>Pending payment</dt><dd>{m.due ? rupees(m.due) : "None"}</dd></div>{m.pt_ends && m.pt_ends >= day && <div><dt>Personal training</dt><dd>With {m.pt_trainer}, until {longDate(m.pt_ends)}</dd></div>}</dl>
    {bills.length > 0 && <section className="receipts num"><h2>Your receipts</h2>{bills.map((b) => <a key={b.id} href={`/r/${b.code}`}><b>{rupees(b.kind === "invoice" ? b.total : b.paid)}</b><span>{b.kind === "invoice" ? "Bill" : "Receipt"} {billNo(b)}, {shortDate(b.day)}</span></a>)}</section>}</main></Themed>;
}
