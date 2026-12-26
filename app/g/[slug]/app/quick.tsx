"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Ring } from "@/components/roll";
import { ErrorText, Sheet, toast, useAct } from "@/components/ui";
import { canRenew, clock, finds, firstName, initials, planLeft, rupees, statusOf, type Member } from "@/lib/rules";
import type { Plan } from "@/lib/store";
import { deskCheckIn, quickList } from "./actions";
import { PaySheet, type PayFor } from "./pay";
type Data = { day: string; members: Member[]; plans: Plan[]; reasons: string[] | null; canPay: boolean; grace: number };
const JOBS: [string, string, IconName][] = [["/members/new", "Add a member", "plus"], ["/checkin", "Check someone in", "scan"], ["/enquiries?new=1", "Save an enquiry", "phone"], ["/dues", "Collect dues", "rupee"], ["/expenses", "Add an expense", "receipt"], ["/cash", "Close the cash", "cash"]];

export const checkedIn = (name: string, r: { outcome: string; lastAt?: Date | string; unfroze?: boolean }, why: string) => ({ good: `${firstName(name)} is checked in${r.unfroze ? ", and the freeze has ended" : ""}`, warn: `${firstName(name)} is checked in${r.unfroze ? ", and the freeze has ended" : `. ${why}`}.`, repeat: `Already checked in at ${r.lastAt ? clock(r.lastAt) : "today"}`, bad: `${firstName(name)} is not checked in. This plan has ended.` })[r.outcome] ?? "This member can't be found.";

// One place for the everyday jobs: type a name, then check in, collect or renew without leaving the screen.
export function Quick({ base, slug, canWrite, canPay }: { base: string; slug: string; canWrite: boolean; canPay: boolean }) {
  const [open, setOpen] = useState(false), [data, setData] = useState<Data | null>(null), [q, setQ] = useState(""), [at, setAt] = useState(0), [pay, setPay] = useState<PayFor | null>(null);
  const load = useAct(), act = useAct(), router = useRouter(), path = usePathname();
  useEffect(() => {
    const show = () => { if (document.querySelector("dialog:modal")) return; setQ(""); setAt(0); setOpen(true); load.run(() => quickList(slug), setData); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); show(); } };
    window.addEventListener("quick", show); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("quick", show); window.removeEventListener("keydown", key); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);
  useEffect(() => setOpen(false), [path]);
  const found = q.trim() && data ? data.members.filter(finds(q)).slice(0, 6) : [], go = (m: Member) => { setOpen(false); router.push(`${base}/members/${m.id}`); };
  return <>{open && <Sheet title="Find anyone" className="quick" onClose={() => setOpen(false)}>
    <label className="search"><Icon name="search" /><span className="sr">Name or mobile number</span><input type="search" autoComplete="off" data-first placeholder="Name or mobile number" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
      onKeyDown={(e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step && found.length) { e.preventDefault(); setAt((at + step + found.length) % found.length); } else if (e.key === "Enter" && found[at]) { e.preventDefault(); go(found[at]); } }} /></label>
    <ErrorText>{load.error || act.error}</ErrorText>
    {!q.trim() ? <ul className="jobs">{JOBS.filter(([url]) => canWrite && (canPay || url === "/checkin" || url.startsWith("/enquiries"))).map(([url, name, icon]) => <li key={url}><Link href={base + url} onClick={() => setOpen(false)}><i className="badge"><Icon name={icon} /></i>{name}</Link></li>)}</ul>
      : <ul className="hits">{found.map((m, i) => { const st = statusOf(m, data!.day, data!.grace); return <li key={m.id} className={i === at ? "on" : ""}>
        <button type="button" className="hit" aria-expanded={i === at} onClick={() => (i === at ? go(m) : setAt(i))}><Ring text={initials(m.name)} left={planLeft(m, data!.day, data!.plans)} tone={st.kind} /><span className="who"><strong>{m.name}</strong><span>{m.plan_name}</span></span><span className={`state ${st.kind} num`}>{st.text}</span></button>
        <div className="hit-acts"><div>{canWrite && <button className="btn main" disabled={act.pending} onClick={() => act.run(() => deskCheckIn(slug, m.id), (r) => { setOpen(false); toast(checkedIn(m.name, r, st.text)); })}>Check in</button>}
          {canWrite && canPay && m.due > 0 && <button className="btn soft num" onClick={() => { setOpen(false); setPay({ member: m, kind: "due" }); }}>Collect {rupees(m.due)}</button>}
          {canWrite && canPay && canRenew(m, data!.day) && <button className="btn soft" onClick={() => { setOpen(false); setPay({ member: m, kind: "renew" }); }}>Renew</button>}
          <button className="btn soft" onClick={() => go(m)}>Open</button></div></div></li>; })}
        {!found.length && <li className="empty">{data ? "Nobody matches. Try the mobile number." : "Looking…"}</li>}</ul>}</Sheet>}
    {pay && data && <PaySheet slug={slug} day={data.day} plans={data.plans} reasons={data.reasons} {...pay} onClose={() => setPay(null)} />}</>;
}
