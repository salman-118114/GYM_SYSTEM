"use client";
import Link from "next/link";
import { useDeferredValue, useState, type CSSProperties } from "react";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { useGlide } from "@/components/ui";
import { finds, initials, plural, type Tone } from "@/lib/rules";
type Row = { id: string; name: string; phone: string; plan: string; kind: Tone; text: string; ends: string; left: number; ended: boolean; due: boolean };
const FILTERS: [string, (r: Row) => boolean][] = [["All", () => true], ["Active", (r) => !r.ended], ["Dues", (r) => r.due], ["Ended", (r) => r.ended]];
export function MemberList({ base, rows }: { base: string; rows: Row[] }) {
  const [q, setQ] = useState(""), [filter, setFilter] = useState(0), [most, setMost] = useState(60), typed = useDeferredValue(q), glide = useGlide<HTMLDivElement>(filter);
  const found = rows.filter(FILTERS[filter][1]).filter(finds(typed));
  return <><div className="finder"><label className="search"><Icon name="search" /><span className="sr">Search by name or mobile number</span><input id="find" type="search" autoComplete="off" placeholder="Name or mobile number" value={q} onChange={(e) => { setQ(e.target.value); setMost(60); }} /></label>
    <div className="seg filters" ref={glide} role="group" aria-label="Show">{FILTERS.map(([name, f], i) => <button key={name} aria-pressed={i === filter} onClick={() => { setFilter(i); setMost(60); }}>{name} <span className="num">{rows.filter(f).length}</span></button>)}</div><p className="sr" role="status">{plural(found.length, "member")}</p></div>
    <ul className="people" key={filter}>{found.slice(0, most).map((r, i) => <li key={r.id} style={{ "--n": Math.min(i, 14) } as CSSProperties}><Link href={`${base}/members/${r.id}`}><Ring text={initials(r.name)} left={r.left} tone={r.kind} /><span className="who"><strong>{r.name}</strong><span>{r.plan}</span></span><span className="col num">{r.phone}</span><span className="col num">{r.ends}</span><span className={`state ${r.kind} num`}>{r.text}</span><Icon name="next" /></Link></li>)}</ul>
    {!found.length && <p className="empty">Nobody matches. Check the spelling, or try the mobile number.</p>}{found.length > most && <button className="btn soft go" onClick={() => setMost(most + 100)}>Show more</button>}</>;
}
