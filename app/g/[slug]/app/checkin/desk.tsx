"use client";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { CopyButton, ErrorText, Sheet, toast, useAct } from "@/components/ui";
import { finds, initials, type Tone } from "@/lib/rules";
import { deskCheckIn, newGateLink } from "../actions";
import { checkedIn } from "../quick";
export function DeskCheckIn({ slug, rows }: { slug: string; rows: { id: string; name: string; phone: string; left: number; kind: Tone; text: string }[] }) {
  const [q, setQ] = useState(""), { run, pending, error } = useAct(), t = q.trim(), found = t.length < 2 ? [] : rows.filter(finds(t)).slice(0, 6);
  return <div className="desk-check"><label className="search"><Icon name="search" /><span className="sr">Find them by name or mobile</span><input id="desk-q" placeholder="Name or mobile number" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></label><ErrorText>{error}</ErrorText>
    <div className="suggest">{found.map((r) => <button key={r.id} disabled={pending} onClick={() => run(() => deskCheckIn(slug, r.id), (x) => { setQ(""); toast(checkedIn(r.name, x, r.text)); })}><Ring text={initials(r.name)} left={r.left} tone={r.kind} /><strong>{r.name}</strong><span className={`state ${r.kind} num`}>{r.text}</span></button>)}{t.length > 1 && !found.length && <p className="note">Nobody matches.</p>}</div></div>;
}
export function GateLink({ slug, link, owner }: { slug: string; link: string; owner: boolean }) {
  const [ask, setAsk] = useState(false), { run, pending, error } = useAct();
  return <><div className="linkbox"><code>{link}</code></div><div className="share-acts"><a className="btn main" href={link} target="_blank" rel="noreferrer">Open gate screen</a><CopyButton text={link} />{owner && <button className="btn soft" onClick={() => setAsk(true)}>Make a new link</button>}</div>
    {ask && <Sheet title="Make a new gate link?" onClose={() => setAsk(false)}><p className="sub">The old link stops working on every device. Do this if the tablet is lost.</p><ErrorText>{error}</ErrorText><div className="sheet-acts"><button className="btn soft" onClick={() => setAsk(false)}>Cancel</button><button className="btn main" disabled={pending} onClick={() => run(() => newGateLink(slug), () => { setAsk(false); toast("New gate link is ready"); })}>Make new link</button></div></Sheet>}</>;
}
