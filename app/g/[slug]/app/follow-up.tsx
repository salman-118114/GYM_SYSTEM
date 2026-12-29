"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { ErrorText, Sheet, toast, useAct, useGlide } from "@/components/ui";
import { canRenew, endsWhen, fill, firstName, initials, longDate, planLeft, plural, rupees, waLink, type FollowRow, type ListKey, type Tone } from "@/lib/rules";
import type { Plan } from "@/lib/store";
import { markReminded } from "./actions";
import { PaySheet, type PayFor } from "./pay";

const LISTS: Record<ListKey, [string, string, (days: number, usual: number) => [string, Tone | ""]]> = {
  due: ["Dues", "Everyone has paid up.", (d) => [d ? `${plural(d, "day")} late` : "Balance from today", d > 7 ? "bad" : "warn"]],
  expiring: ["Expiring", "No plans end this week.", (d) => [`Ends ${endsWhen(d)}`, d < 2 ? "warn" : ""]],
  ended: ["Ended", "Nobody has left.", (d) => [`Ended ${plural(d, "day")} ago`, ""]],
  slowing: ["At risk", "Everyone is coming as often as usual.", (d, usual) => [`${d ? plural(d, "visit") : "No visits"} in 2 weeks, usually ${usual}`, "warn"]],
  absent: ["Absent", "Everyone has been in recently.", (d) => [`Not seen for ${plural(d, "day")}`, ""]]
};
export type FollowProps = { base: string; slug: string; gym: string; day: string; lists: Partial<Record<ListKey, FollowRow[]>>; plans: Plan[]; reasons: string[] | null; canPay: boolean; messages: Record<ListKey, string>; reminded: string[]; canWrite: boolean; first?: number; start?: ListKey; learning?: boolean };
export function FollowUp(p: FollowProps) {
  const keys = Object.keys(p.lists) as ListKey[], [tab, setTab] = useState(p.start && keys.includes(p.start) ? p.start : keys[0]), [pay, setPay] = useState<PayFor | null>(null), [remind, setRemind] = useState<FollowRow | null>(null), [most, setMost] = useState(p.first ?? 30), glide = useGlide<HTMLDivElement>(tab);
  const rows = p.lists[tab] ?? [], priceOf = (r: FollowRow) => tab === "due" ? r.member.due : p.plans.find((x) => x.id === r.member.plan_id)?.price;
  const pick = (k: ListKey) => { setTab(k); setMost(p.first ?? 30); };
  return <>
    <div className="tabs" ref={glide} role="tablist" aria-label="Members to follow up" style={{ gridTemplateColumns: `repeat(${keys.length}, 1fr)` }} onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; const k = keys[(keys.indexOf(tab) + step + keys.length) % keys.length]; pick(k); document.getElementById(`tab-${k}`)?.focus(); }}>
      {keys.map((k) => <button key={k} role="tab" id={`tab-${k}`} aria-controls="follow-panel" aria-selected={k === tab} tabIndex={k === tab ? 0 : -1} onClick={() => pick(k)}><b>{p.lists[k]!.length}</b>{LISTS[k][0]}</button>)}</div>
    <div role="tabpanel" id="follow-panel" key={tab} aria-labelledby={`tab-${tab}`}>{tab === "slowing" && rows.length > 0 && <p className="note" style={{ marginTop: 14 }}>They still come, but half as often as before or less. A call now can save the renewal.</p>}<ul id="work">
      {rows.slice(0, most).map((r) => { const m = r.member, [text, tone] = LISTS[tab][2](r.days, r.usual ?? 0), sent = p.reminded.includes(`${tab}-${m.id}`), price = priceOf(r); return <li className="row" key={m.id}><Ring text={initials(m.name)} left={planLeft(m, p.day, p.plans)} tone={tone || "good"} />
        <div className="who"><strong><Link href={`${p.base}/members/${m.id}`}>{m.name}</Link></strong><span className="plan-of">{m.plan_name}, </span><span className={tone}>{text}</span></div>
        {p.canWrite && <div className="acts"><button className={`btn soft ${sent ? "done" : ""}`} onClick={() => setRemind(r)}><Icon name={sent ? "check" : "chat"} /><span>{sent ? "Reminded" : "Remind"}</span></button>{!p.canPay ? null : tab === "due" ? <button className="btn main num" onClick={() => setPay({ member: m, kind: "due" })}><span className="verb">Collect </span>{rupees(price!)}</button> : tab !== "absent" && tab !== "slowing" && canRenew(m, p.day) && <button className="btn main" onClick={() => setPay({ member: m, kind: "renew" })}>Renew</button>}</div>}</li>; })}
      {!rows.length && <li className="empty">{tab === "slowing" && p.learning ? "This fills in after about six weeks of check-ins." : LISTS[tab][1]}</li>}</ul>
      {rows.length > most && (p.first ? <Link className="btn soft go" href={`${p.base}/dues?list=${tab}`}>See all {rows.length}</Link> : <button className="btn soft go" onClick={() => setMost(most + 50)}>Show more ({rows.length - most})</button>)}</div>
    {pay && <PaySheet {...p} {...pay} onClose={() => setPay(null)} />}
    {remind && <Remind slug={p.slug} row={remind} list={tab} onClose={() => setRemind(null)} text={fill(p.messages[tab], { first: firstName(remind.member.name), gym: p.gym, plan: remind.member.plan_name.toLowerCase(), amount: (priceOf(remind) ?? 0).toLocaleString("en-IN"), days: remind.days, when: endsWhen(remind.days), date: longDate(remind.member.ends) })} />}
  </>;
}
function Remind({ slug, row: { member }, list, text, onClose }: { slug: string; row: FollowRow; list: ListKey; text: string; onClose: () => void }) {
  const { run, error } = useAct();
  return <Sheet title={`Remind ${member.name}`} onClose={onClose}><p className="bubble">{text}</p>
    <p className="note">{member.phone ? "WhatsApp opens with this message ready. You press send." : "No number is saved, so WhatsApp will ask who to send it to."}</p><ErrorText>{error}</ErrorText>
    <div className="sheet-acts"><button className="btn soft" onClick={onClose}>Cancel</button><a className="btn main" href={waLink(member.phone, text)} target="_blank" rel="noopener noreferrer" onClick={() => run(() => markReminded(slug, member.id, list), () => { toast(`${firstName(member.name)} marked as reminded`); onClose(); })}>Open in WhatsApp</a></div></Sheet>;
}
