"use client";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { ErrorText, Field, toast, useAct } from "@/components/ui";
import { rupees, wholeNumber } from "@/lib/rules";
import type { Closing } from "@/lib/store";
import { closeDay, compareCash } from "../actions";
import { Sums } from "../parts";
import { verdict } from "./verdict";
type Drawer = { opening: number; cash_in: number; cash_out: number; expected: number };
const rows = (d: Drawer, counted: number): [string, string][] => [["In the drawer at the start", rupees(d.opening)], ["Cash payments", `+${rupees(d.cash_in)}`], ["Cash expenses", `−${rupees(d.cash_out)}`], ["Should be in the drawer", rupees(d.expected)], ["Counted", rupees(counted)]];
export function CashCount({ slug, closed, moved, canWrite }: { slug: string; closed: Closing | null; moved: boolean; canWrite: boolean }) {
  const [again, setAgain] = useState(false), [notes, setNotes] = useState<Record<number, string>>({}), [total, setTotal] = useState(""), [d, setD] = useState<Drawer | null>(null), [reason, setReason] = useState(""), [leave, setLeave] = useState(""), { run, pending, error, setError } = useAct(), counted = wholeNumber(total);
  if (closed && !again) { const c = { ...closed, expected: closed.opening + closed.cash_in - closed.cash_out }, [tone, text] = verdict(c.counted - c.expected); return <><h2>Closed for today</h2><p className={`verdict big-verdict ${tone}`}><Icon name={tone === "good" ? "check" : "warn"} />{text}{c.reason && `: ${c.reason}`}</p>{moved && <p className="verdict warn">Cash came in or went out after closing. Count the drawer again.</p>}<Sums rows={[...rows(c, c.counted), ["Left for tomorrow", rupees(c.leave)], ["Given to the owner", rupees(c.counted - c.leave)]]} />{canWrite && <button className="btn soft go" onClick={() => setAgain(true)}>Count again</button>}</>; }
  if (!canWrite) return <p className="empty">Today isn't closed.</p>;
  const gap = d ? counted - d.expected : 0, [tone, text] = verdict(gap), put = (v: string) => { setTotal(v); setD(null); setError(""); };
  const compare = (keep = false) => run(() => compareCash(slug, counted), (r) => { setD(r); if (!keep) setLeave(String(Math.min(r.opening, counted))); });
  return <><h2>Count the drawer</h2><p className="note">Count all the cash first. You'll then see if it matches.</p><form noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); if (Number.isNaN(counted)) return setError("Enter the cash you counted. Type 0 if the drawer is empty."); if (!d) return compare(); run(() => closeDay(slug, { counted, leave: wholeNumber(leave), reason, expect: d.expected }), () => { setAgain(false); toast("Day closed"); scrollTo(0, 0); }); }}>
    <div className="amount-in"><label className="field">Cash counted (₹)<span><i aria-hidden="true">₹</i><input className="num" inputMode="numeric" maxLength={10} value={total} onChange={(e) => put(e.target.value)} /></span></label></div>
    <details><summary>Add it up by notes</summary><div className="notes-grid num">{[500, 200, 100, 50, 20, 10, 1].map((n) => <label key={n}>{n === 1 ? "Coins (₹)" : `₹${n} notes`}<input className="text" inputMode="numeric" maxLength={5} value={notes[n] ?? ""} onChange={(e) => { const all = { ...notes, [n]: e.target.value }; setNotes(all); put(String(Object.entries(all).reduce((t, [k, v]) => t + Number(k) * (wholeNumber(v) || 0), 0))); }} /></label>)}</div></details>
    {d && <><p className={`verdict big-verdict ${tone}`} role="status"><Icon name={tone === "good" ? "check" : "warn"} />{text}</p><Sums rows={rows(d, counted)} />{gap !== 0 && <Field label="What happened?" name="reason" maxLength={60} value={reason} onChange={(e) => setReason(e.target.value)} />}<label className="field">Leave in the drawer for tomorrow (₹)<input className="num" inputMode="numeric" value={leave} onChange={(e) => setLeave(e.target.value)} /></label><p className="note">The rest goes to the owner.</p></>}
    <ErrorText>{error}</ErrorText>{d && error.includes("Cash changed") && <button type="button" className="linklike" onClick={() => compare(true)}>Check again</button>}<button className="btn main go" disabled={pending}>{d ? "Close the day" : "Compare"}</button></form></>;
}
