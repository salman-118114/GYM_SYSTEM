import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { Tabs } from "@/components/ui";
import { gymPage } from "@/lib/session";
import { freezeUsed, getMember, getPackages, getPlans, memberHistory } from "@/lib/store";
import { memberBills, sendBill } from "@/lib/bills";
import { BillButton } from "../../bills";
import { addDays, clock, dayOf, daysBetween, daysLeft, isFrozen, firstName, initials, longDate, planLeft, plural, rupees, shortDate, statusOf, today } from "@/lib/rules";
import { SITE_URL } from "@/lib/brand";
import { KeepFresh } from "../../shell";
import { Profile, ShareBlock } from "../profile";
export const metadata: Metadata = { title: "Member" };
const RESULT: Record<string, string> = { good: "Checked in", warn: "Checked in", repeat: "Scanned again", expired: "Plan had ended" };
export default async function MemberPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { slug, id } = await params, fresh = (await searchParams).new === "1", h = await gymPage(slug), day = today();
  const d = await h.db(async (tx) => { const member = await getMember(tx, id); return member && { member, plans: await getPlans(tx), packages: await getPackages(tx), used: await freezeUsed(tx, id), bills: await memberBills(tx, id), ...(await memberHistory(tx, id)) }; });
  if (!d) notFound();
  const m = d.member, st = statusOf(m, day, h.settings.graceDays);
  const by = (name: string | null) => (h.has.premium && name ? `, by ${name}` : "");
  const bills = new Map(d.bills.map((b) => [b.id, sendBill(b, m.phone, h.settings, h.gym.name)])), billOf = (id: string | null) => { const b = id && bills.get(id); return b ? <BillButton bill={b} first={firstName(m.name)} /> : null; };
  const left = daysLeft(m, day), over = left < 0, share = <section className="card pass-card" aria-labelledby="q" key="q"><h2 id="q">{fresh ? `Send ${firstName(m.name)} their QR` : "Check-in QR"}</h2><ShareBlock slug={slug} canWrite={h.may.canWrite} member={m} gym={h.gym.name} link={`${SITE_URL}/p/${m.code}`} template={fresh ? h.settings.messages.joined : h.settings.messages.resend} /></section>;
  const facts: [string, string, string?][] = [["Plan", m.plan_name], [over ? "Ended on" : "Valid until", longDate(m.ends)], ...(m.pt_ends ? [[m.pt_ends < day ? "Training ended" : "Personal training", `${m.pt_trainer}, ${m.pt_ends < day ? "" : "until "}${longDate(m.pt_ends)}`] as [string, string]] : []), ["Pending", m.due ? rupees(m.due) : "None", m.due ? "owed" : ""], ["Mobile", m.phone ? `+91 ${m.phone}` : "Not saved"], ["Member since", longDate(m.joined_on)], ["Last visit", m.seen_on ? longDate(m.seen_on) : "Not yet"]];
  return <div className={`profile ${fresh ? "fresh" : ""}`}><KeepFresh seconds={30} />
    <header className="top"><Link className="icon-btn back" href={`${h.base}/members`} aria-label="Back"><Icon name="back" /></Link>{fresh && <p className="saved" role="status"><i className="tick"><Icon name="check" /></i>{firstName(m.name)} has joined</p>}</header>
    <div className="profile-grid"><div className="stack"><section className="card id-card" aria-label="Member"><Ring big text={initials(m.name)} left={planLeft(m, day, d.plans)} tone={st.kind} /><div className="id-name"><h1>{m.name}</h1><p className={`state ${st.kind} num`}>{st.text}</p>{!over && !isFrozen(m, day) && <p className="num">{left === 0 ? "Last day of the plan" : `${plural(left, "day")} left on ${m.plan_name.toLowerCase()}`}</p>}</div>
        <Profile slug={slug} day={day} member={m} plans={d.plans} reasons={h.can.discount ? h.settings.discountReasons : null} canWrite={h.may.canWrite} canPay={h.can.pay} auto={h.has.whatsapp} training={{ packages: d.packages, trainers: h.settings.trainers }} freeze={{ most: h.settings.freezeMostDays, used: d.used, reasons: h.settings.freezeReasons }} />
        <dl className="facts num">{facts.map(([k, v, tone]) => <div key={k}><dt>{k}</dt><dd className={tone}>{v}</dd></div>)}</dl></section>
      <section className="card" aria-label="History"><Tabs names={["Visits", "Payments", "Plans"]} label="History">
        <ul className="history num">{d.visits.map((v, i) => <li key={i}><b>{shortDate(dayOf(v.at))}, {clock(v.at)}</b><span>{RESULT[v.result]}</span></li>)}{!d.visits.length && <li className="empty">No visits yet.</li>}</ul>
        <ul className="history num">{d.refunds.map((r) => <li key={r.id}><b className="owed">−{rupees(r.amount)}</b><span>Refunded online, {shortDate(r.refunded_on)}</span></li>)}{d.paid.map((p) => <li key={p.id}><b>{rupees(p.amount)}</b><span>{p.mode}, {shortDate(p.paid_on)}{by(p.saved_by)}</span>{billOf(p.bill_id)}</li>)}{!d.paid.length && <li className="empty">No payments yet.</li>}</ul>
        <ul className="history num">{d.freezes.map((z) => <li key={z.id}><b>Frozen for {plural(daysBetween(z.from_day, z.to_day), "day")}</b><span>{z.reason}</span><span>{shortDate(z.from_day)} to {longDate(addDays(z.to_day, -1))}{by(z.saved_by)}</span></li>)}{d.sold.map((x) => <li key={x.id}><b>{x.plan_name}{x.trainer && ` with ${x.trainer}`}</b><b>{x.kind === "import" ? "" : rupees(x.price)}</b><span>{x.kind === "import" ? "Brought in" : x.kind === "joining" ? "Joined" : x.kind === "training" ? "Personal training from" : "Renewed"} {shortDate(x.sold_on)}, until {longDate(x.ends)}</span><span>{x.discount_reason && `${rupees(x.full_price - x.price)} off: ${x.discount_reason}${by(x.saved_by)}`}</span>{x.bill_id && bills.get(x.bill_id)?.tax && billOf(x.bill_id)}</li>)}</ul></Tabs></section></div>{share}</div></div>;
}
