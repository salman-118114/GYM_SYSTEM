"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { ErrorText, Field, Sheet, toast, useAct, useGlide, useKey } from "@/components/ui";
import type { Enquiry } from "@/lib/enquiries";
import { LOST, SOURCES, addDays, clean, cleanPhone, daysBetween, fill, firstName, nameProblem, personName, phoneProblem, plural, shortDate, waLink } from "@/lib/rules";
import { closeEnquiry, followLater, reopenEnquiry, saveEnquiry } from "../actions";
// The next day to talk to them. The usual answers are one tap.
function NextCall({ day, value, set }: { day: string; value: string; set: (d: string) => void }) {
  return <><Field label="Follow up on" name="followOn" type="date" className="text num" min={day} max={addDays(day, 365)} value={value} onChange={(e) => set(e.target.value)} />
    <div className="picks num" role="group" aria-label="Quick choices">{([["Tomorrow", 1], ["In 3 days", 3], ["Next week", 7]] as const).map(([t, n]) => <button type="button" key={t} aria-pressed={value === addDays(day, n)} onClick={() => set(addDays(day, n))}>{t}</button>)}</div></>;
}
export function NewEnquiry({ slug, day, start }: { slug: string; day: string; start: boolean }) {
  const [open, setOpen] = useState(start);
  return <><button className="btn main add" onClick={() => setOpen(true)}><Icon name="plus" />New enquiry</button>{open && <Sheet title="Save an enquiry" onClose={() => setOpen(false)}><EnquiryForm slug={slug} day={day} onClose={() => setOpen(false)} /></Sheet>}</>;
}
function EnquiryForm({ slug, day, onClose }: { slug: string; day: string; onClose: () => void }) {
  const blank = { name: "", phone: "", source: "Walk-in", note: "", followOn: addDays(day, 1) }, [f, setF] = useState(blank), [bad, setBad] = useState<Record<string, string>>({}), [key] = useKey(), { run, pending, error, setError } = useAct();
  const put = (change: Partial<typeof blank>) => { setF({ ...f, ...change }); setBad({}); setError(""); };
  return <form noValidate onSubmit={(e) => { e.preventDefault(); const wrong: Record<string, string> = { name: nameProblem(clean(f.name)), phone: phoneProblem(cleanPhone(f.phone)) }; setBad(wrong); const first = Object.keys(wrong).find((k) => wrong[k]); if (first) return document.getElementById(`f-${first}`)?.focus(); if (!f.followOn) return setError("Choose a day to follow up."); run(() => saveEnquiry(slug, { key, ...f }), () => { toast(`${firstName(personName(f.name))} is saved. We'll remind you ${f.followOn === day ? "today" : `on ${shortDate(f.followOn)}`}.`); onClose(); }); }}>
    <Field label="Name" name="name" autoComplete="off" value={f.name} error={bad.name} onChange={(e) => put({ name: e.target.value })} /><Field label="Mobile number" name="phone" prefix="+91" type="tel" inputMode="tel" autoComplete="off" value={f.phone} error={bad.phone} onChange={(e) => put({ phone: e.target.value })} />
    <fieldset><legend>How did they come to you?</legend><div className="choices">{SOURCES.map((s) => <label key={s}><input type="radio" name="source" checked={f.source === s} onChange={() => put({ source: s })} />{s}</label>)}</div></fieldset>
    <Field label="What do they want? (optional)" name="note" maxLength={200} autoComplete="off" placeholder="Evening batch, weight loss" value={f.note} onChange={(e) => put({ note: e.target.value })} /><NextCall day={day} value={f.followOn} set={(followOn) => put({ followOn })} />
    <ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={pending}>{pending ? "Saving…" : "Save enquiry"}</button></div></form>;
}
type Props = { slug: string; base: string; gym: string; day: string; rows: Enquiry[]; template: string; canWrite: boolean; canJoin: boolean; by: boolean };
export function EnquiryList({ rows, ...p }: Props) {
  const lists: [string, Enquiry[], string][] = [["To do", rows.filter((r) => r.status === "open" && r.follow_on! <= p.day), "Nobody to follow up today."], ["Later", rows.filter((r) => r.status === "open" && r.follow_on! > p.day), "Nobody is waiting for another day."], ["Joined", rows.filter((r) => r.status === "joined"), "When someone joins, they move here."], ["Not joining", rows.filter((r) => r.status === "lost"), "Nobody has said no."]];
  const [tab, setTab] = useState(lists[0][1].length || !lists[1][1].length ? 0 : 1), [open, setOpen] = useState<{ row: Enquiry; how: "later" | "lost" } | null>(null), glide = useGlide<HTMLDivElement>(tab), [, list, none] = lists[tab], act = useAct();
  const when = (r: Enquiry): [string, string] => { if (r.status === "joined") return [`Joined on ${shortDate(r.closed_on!)}`, "good"]; if (r.status === "lost") return [`${r.lost_reason}, ${shortDate(r.closed_on!)}`, ""]; const late = daysBetween(r.follow_on!, p.day); return late > 0 ? [`${plural(late, "day")} late`, "bad"] : late === 0 ? ["Today", "warn"] : [shortDate(r.follow_on!), ""]; };
  return <><div className="tabs num" ref={glide} role="tablist" aria-label="Enquiries" style={{ gridTemplateColumns: "repeat(4, 1fr)" }} onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; const i = (tab + step + 4) % 4; setTab(i); document.getElementById(`enq-${i}`)?.focus(); }}>{lists.map(([name, l], i) => <button key={name} role="tab" id={`enq-${i}`} aria-controls="enq-panel" aria-selected={i === tab} tabIndex={i === tab ? 0 : -1} onClick={() => setTab(i)}><b>{l.length}</b>{name}</button>)}</div>
    <div role="tabpanel" id="enq-panel" aria-labelledby={`enq-${tab}`}><ul className="asks" key={tab}>{list.map((r) => { const [text, tone] = when(r); return <li key={r.id}><div className="who"><strong>{r.status === "joined" && r.member_id ? <Link href={`${p.base}/members/${r.member_id}`}>{r.name}</Link> : r.name}</strong><span className={`state ${tone} num`}>{text}</span></div>
      <p className="num">+91 {r.phone}, {r.source}, {shortDate(r.came_on)}{p.by && r.saved_by && `, by ${r.saved_by}`}</p>{r.note && <p className="ask-note">{r.note}</p>}
      {r.status === "open" && p.canWrite && <><div className="ask-acts"><a className="btn soft" href={`tel:+91${r.phone}`}><Icon name="phone" />Call</a><a className="btn soft" href={waLink(r.phone, fill(p.template, { first: firstName(r.name), gym: p.gym }))} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>{p.canJoin && <Link className="btn main" href={`${p.base}/members/new?from=${r.id}`}>Add as member</Link>}</div>
        <div className="ask-more"><button className="linklike" onClick={() => setOpen({ row: r, how: "later" })}>Follow up another day</button><button className="linklike" onClick={() => setOpen({ row: r, how: "lost" })}>Not joining</button></div></>}
      {r.status === "lost" && p.canWrite && <button className="linklike" disabled={act.pending} onClick={() => act.run(() => reopenEnquiry(p.slug, r.id), () => { setTab(0); toast(`${firstName(r.name)} is back on your list`); })}>Put back on the list</button>}</li>; })}{!list.length && <li className="empty">{none}</li>}</ul><ErrorText>{act.error}</ErrorText></div>
    {open?.how === "later" && <Later {...p} row={open.row} onClose={() => setOpen(null)} />}{open?.how === "lost" && <Lost slug={p.slug} row={open.row} onClose={() => setOpen(null)} />}</>;
}
function Later({ slug, day, row, onClose }: { slug: string; day: string; row: Enquiry; onClose: () => void }) {
  const [followOn, setOn] = useState(addDays(day, 3)), [note, setNote] = useState(row.note), { run, pending, error, setError } = useAct();
  return <Sheet title={`Follow up with ${firstName(row.name)}`} onClose={onClose}><form noValidate onSubmit={(e) => { e.preventDefault(); if (!followOn) return setError("Choose a day to follow up."); run(() => followLater(slug, row.id, { followOn, note }), () => { toast(`We'll remind you on ${shortDate(followOn)}`); onClose(); }); }}><NextCall day={day} value={followOn} set={(d) => { setOn(d); setError(""); }} />
    <label className="field" htmlFor="ask-n">What they said</label><textarea className="text" id="ask-n" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /><ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={pending}>Save</button></div></form></Sheet>;
}
function Lost({ slug, row, onClose }: { slug: string; row: Enquiry; onClose: () => void }) {
  const [why, setWhy] = useState(""), { run, pending, error, setError } = useAct();
  return <Sheet title={`${firstName(row.name)} isn't joining?`} onClose={onClose}><form noValidate onSubmit={(e) => { e.preventDefault(); if (!why) return setError("Choose why they aren't joining."); run(() => closeEnquiry(slug, row.id, why), () => { toast("Moved to Not joining"); onClose(); }); }}><fieldset><legend>Why?</legend><div className="choices reasons">{LOST.map((r) => <label key={r}><input type="radio" name="why" checked={why === r} onChange={() => { setWhy(r); setError(""); }} />{r}</label>)}</div></fieldset><p className="note">You can put them back on the list later.</p><ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={pending}>Save</button></div></form></Sheet>;
}
