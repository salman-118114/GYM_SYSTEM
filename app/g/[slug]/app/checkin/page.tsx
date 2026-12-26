import type { Metadata } from "next";
import Link from "next/link";
import { gymPage } from "@/lib/session";
import { getMembers, getPlans, getVisits } from "@/lib/store";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { clock, initials, planLeft, plural, statusOf, today } from "@/lib/rules";
import { SITE_URL } from "@/lib/brand";
import { Head } from "../parts";
import { KeepFresh } from "../shell";
import { DeskCheckIn, GateLink } from "./desk";
export const metadata: Metadata = { title: "Check in" };
const SHOW: Record<string, [string, string]> = { good: ["Checked in", "good"], warn: ["Checked in", "good"], repeat: ["Scanned again", "warn"], expired: ["Plan ended", "bad"] };
export default async function CheckIn({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug), day = today(), [members, visits, plans] = await h.db(async (tx) => [await getMembers(tx), await getVisits(tx, day), await getPlans(tx)] as const), people = new Set(visits.filter((v) => v.result === "good" || v.result === "warn").map((v) => v.member_id)).size;
  const who = new Map(members.map((m) => [m.id, m]));
  return <div className="page"><KeepFresh seconds={10} /><Head title="Check in" note={`${plural(people, "member")} in today`} /><div className="halves">
    <div className="stack"><section className="card"><h2>Forgot their phone?</h2><p className="note">Type a name and tap it. That's all.</p>{h.may.canWrite ? <DeskCheckIn slug={h.gym.slug} rows={members.map((m) => ({ id: m.id, name: m.name, phone: m.phone, left: planLeft(m, day, plans), ...statusOf(m, day, h.settings.graceDays) }))} /> : <p className="note">Check-ins are stopped until your plan starts.</p>}</section>
      <section className="card gate-card" id="gate"><i className="first-gate" aria-hidden="true"><Icon name="scan" /></i><h2>Gate screen</h2><p className="note">Open this once, on a tablet or phone at your entrance. It can only check people in, so staff details and money stay hidden.</p><GateLink slug={h.gym.slug} link={`${SITE_URL}/gate/${h.gym.gate_token}`} owner={h.can.owner && h.may.canWrite} /></section></div>
    <section className="card live"><h2><i className="pulse" aria-hidden="true" />Today, as it happens</h2><ul className="feed">{visits.map((v) => { const m = who.get(v.member_id); return <li key={v.id}><Link href={`${h.base}/members/${v.member_id}`}><Ring text={initials(v.name)} left={m ? planLeft(m, day, plans) : 0} tone={SHOW[v.result][1]} /><span className="who"><strong>{v.name}</strong><span className={SHOW[v.result][1]}>{SHOW[v.result][0]}</span></span><time className="num">{clock(v.at)}</time></Link></li>; })}{!visits.length && <li className="empty">Nobody has checked in yet today.</li>}</ul></section></div></div>;
}
