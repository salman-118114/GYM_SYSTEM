import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { gymPage } from "@/lib/session";
import { getMembers, getPackages } from "@/lib/store";
import { daysBetween, endsWhen, fill, firstName, initials, isFrozen, longDate, plural, shortDate, today, waLink, type Member } from "@/lib/rules";
import { Head } from "../parts";
export const metadata: Metadata = { title: "Personal training" };
export default async function Training({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug), day = today(), [members, packs] = await h.db(async (tx) => [await getMembers(tx), await getPackages(tx)] as const), { trainers, messages } = h.settings;
  // Everyone training now, and those who finished in the last 30 days.
  const rows = members.filter((m) => m.pt_ends && daysBetween(m.pt_ends, day) <= 30).map((m) => ({ m, left: daysBetween(day, m.pt_ends!) })).sort((a, b) => a.left - b.left), now = rows.filter((r) => r.left >= 0);
  const names = [...new Set([...trainers, ...rows.map((r) => r.m.pt_trainer!)])].filter((t) => trainers.includes(t) || rows.some((r) => r.m.pt_trainer === t));
  const row = ({ m, left }: { m: Member; left: number }) => { const ends = left < 0 ? `ended ${plural(-left, "day")} ago` : `ends ${endsWhen(left)}`; return <li className="row" key={m.id}><Ring text={initials(m.name)} left={Math.max(0, Math.min(1, (left + 1) / (packs.find((p) => p.id === m.pt_plan_id)?.days ?? 30)))} tone={left < 0 ? "bad" : left <= 7 ? "warn" : "good"} /><div className="who"><strong><Link href={`${h.base}/members/${m.id}`}>{m.name}</Link></strong><span className="plan-of">{m.pt_plan}, </span><span className={left < 0 ? "bad" : left <= 7 ? "warn" : ""}>{isFrozen(m, day) ? `frozen until ${shortDate(m.freeze_to!)}` : left > 7 ? `until ${shortDate(m.pt_ends!)}` : ends}</span></div>
    {left <= 7 && !isFrozen(m, day) && h.may.canWrite && <div className="acts"><a className="btn soft" href={waLink(m.phone, fill(messages.training, { first: firstName(m.name), gym: h.gym.name, trainer: m.pt_trainer!, date: longDate(m.pt_ends!) }))} target="_blank" rel="noopener noreferrer"><Icon name="chat" /><span>Remind</span></a></div>}</li>; };
  return <div className="page"><Head title="Personal training" back={`${h.base}/more`} note={now.length ? `${plural(now.length, "member")} training now` : "Nobody is training at the moment"} />
    {!trainers.length ? <section className="card blank"><i className="badge"><Icon name="weight" /></i><h2>Do you offer personal training?</h2><p className="note wide-text">Add your trainers and packages in Settings. Then sell training from any member's page.</p>{h.can.owner && <div className="sheet-acts"><Link className="btn main" href={`${h.base}/settings?part=plans`}>Set it up</Link></div>}</section>
      : <div className="halves">{names.map((t) => { const mine = rows.filter((r) => r.m.pt_trainer === t); return <section className="card" key={t}><h2>{t}</h2><ul>{mine.map(row)}{!mine.length && <li className="empty">No members at the moment.</li>}</ul></section>; })}</div>}
    {trainers.length > 0 && <p className="note" style={{ marginTop: 16 }}>To sell or renew training, open the member and tap Personal training.</p>}</div>;
}
