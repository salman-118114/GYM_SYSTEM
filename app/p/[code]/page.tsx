import type { Metadata } from "next";
import { Mark, Themed, lookOf } from "@/components/themed";
import { Plate, Ring } from "@/components/roll";
import { Qr } from "@/components/qr";
import type { Gym } from "@/lib/accounts";
import { inGym, sql } from "@/lib/db";
import { getMember, getPlans } from "@/lib/store";
import { daysBetween, endsWhen, firstName, longDate, planLeft, plural, rupees, today } from "@/lib/rules";
import { StayAwake } from "./awake";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your gym pass", robots: { index: false, follow: false } };
export default async function Pass({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase(), [found] = /^[A-Z0-9]{12}$/.test(code) ? await sql`select id, gym_id from members where code = ${code}` : [];
  if (!found) return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>This pass isn't valid</h1><p className="lead">It may have been replaced. Ask your gym's front desk for a new link.</p></main></Themed>;
  const [gym] = await sql<Gym[]>`select * from gyms where id = ${found.gym_id}`, [m, plans] = await inGym(gym.id, async (tx) => [(await getMember(tx, found.id))!, await getPlans(tx)] as const), day = today(), left = daysBetween(day, m.ends), over = left < 0, look = lookOf(gym);
  const note = over ? "Your plan has ended. Renew at the front desk to keep training." : m.due ? "You have a pending payment. You can pay at the front desk." : left <= 7 ? `Your plan ends ${endsWhen(left)}. Renew at the front desk.` : "";
  return <Themed look={look}><StayAwake /><main className="pass"><div className="top"><Mark look={look} /><p className="gym-name">{gym.name}</p></div><section className="pass-top"><Plate /><h1>Hi {firstName(m.name)}</h1><p>Show this at the gate to check in.</p><div className="code"><Qr text={m.code} label="Your check-in QR code" /></div></section><p className="note">Turn your screen brightness up if it doesn't scan. This pass is only for you.</p>
    {note && <p className={`alert ${over ? "bad" : "warn"}`}>{note}</p>}<div className="pass-left"><Ring big text={over ? "0" : String(left)} left={planLeft(m, day, plans)} tone={over ? "bad" : left <= 7 ? "warn" : "good"} /><p><b>{over ? "Plan ended" : left === 0 ? "Last day" : `${plural(left, "day")} left`}</b><span>{m.plan_name} plan</span></p></div><dl className="sums num"><div><dt>Plan</dt><dd>{m.plan_name}</dd></div><div><dt>{over ? "Ended on" : "Valid until"}</dt><dd>{longDate(m.ends)}</dd></div><div><dt>Pending payment</dt><dd>{m.due ? rupees(m.due) : "None"}</dd></div></dl></main></Themed>;
}
