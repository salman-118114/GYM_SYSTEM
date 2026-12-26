"use client";
import { useState } from "react";
import { ErrorText, Field, Sheet, toast, useAct, useKey } from "@/components/ui";
import { addDays, firstName, longDate, plural, wholeNumber, type Member } from "@/lib/rules";
import { freezePlan } from "../actions";
export function FreezeSheet({ slug, day, member: m, most, used, reasons, onClose }: { slug: string; day: string; member: Member; most: number; used: number; reasons: string[]; onClose: () => void }) {
  // Someone who has already trained today can be frozen from tomorrow.
  const soonest = m.seen_on === day ? addDays(day, 1) : day, room = most - used, picks = [7, 15, 30].filter((n) => n <= room);
  const [from, setFrom] = useState(soonest), [days, setDays] = useState(String(picks[0] ?? room)), [reason, setReason] = useState(""), [other, setOther] = useState(""), [key] = useKey(), { run, pending, error, setError } = useAct();
  const n = wholeNumber(days), ok = n >= 1 && n <= room && from >= soonest, latest = [addDays(day, 30), m.ends].sort()[0];
  return <Sheet title={`Freeze ${firstName(m.name)}'s plan`} onClose={onClose}><form noValidate onSubmit={(e) => {
    e.preventDefault(); const why = reason === "Other" ? other : reason;
    if (!from || from < soonest || from > latest) return setError(`Choose a first day from ${longDate(soonest)} to ${longDate(latest)}.`);
    if (!ok) return setError(`Enter the number of days, from 1 to ${room}.`);
    if (why.trim().length < 3) return setError(reason === "Other" ? "Write the reason." : "Choose a reason.");
    run(() => freezePlan(slug, { key, memberId: m.id, from, days: n, reason: why, expectEnds: m.ends }), (ends) => { toast(`Plan frozen. It now ends on ${longDate(ends)}.`); onClose(); });
  }}><p className="sub">The days they're away are added to the end of the plan{m.pt_ends && m.pt_ends >= from ? ", and to their personal training" : ""}.</p>
    <Field label="First day away" name="from" type="date" className="text num" min={soonest} max={latest} value={from} onChange={(e) => { setFrom(e.target.value); setError(""); }} />
    <Field label={`How many days (up to ${room})`} name="days" className="text num" inputMode="numeric" maxLength={3} autoComplete="off" value={days} onChange={(e) => { setDays(e.target.value); setError(""); }} />
    {picks.length > 1 && <div className="picks num" role="group" aria-label="Quick choices">{picks.map((p) => <button type="button" key={p} aria-pressed={n === p} onClick={() => { setDays(String(p)); setError(""); }}>{plural(p, "day")}</button>)}</div>}
    <fieldset><legend>Reason</legend><div className="choices reasons">{[...reasons, "Other"].map((r) => <label key={r}><input type="radio" name="reason" checked={reason === r} onChange={() => { setReason(r); setError(""); }} />{r}</label>)}</div></fieldset>{reason === "Other" && <input className="text" aria-label="Write the reason" placeholder="Write the reason" maxLength={60} value={other} onChange={(e) => setOther(e.target.value)} />}
    {ok && <dl className="sums num" role="status"><div><dt>Back on</dt><dd>{longDate(addDays(from, n))}</dd></div><div><dt>Plan will end on</dt><dd>{longDate(addDays(m.ends, n))}</dd></div></dl>}<ErrorText>{error}</ErrorText>
    <div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={pending}>{pending ? "Saving…" : "Freeze plan"}</button></div></form></Sheet>;
}
