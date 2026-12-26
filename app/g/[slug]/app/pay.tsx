"use client";
import { useState } from "react";
import { Amount, ErrorText, Sheet, toast, useAct, useKey } from "@/components/ui";
import { MODES, daysBetween, firstName, longDate, renewedUntil, rupees, wholeNumber, type Member } from "@/lib/rules";
import type { Discount, Plan } from "@/lib/store";
import { collectDue, renew, sellTraining, type Saved } from "./actions";
import { SendBillView } from "./bills";

export const ModePicker = ({ mode, set }: { mode: string; set: (m: string) => void }) => <fieldset><legend>Paid by</legend><div className="choices">{MODES.map((m) => <label key={m}><input type="radio" name="mode" checked={mode === m} onChange={() => set(m)} />{m}</label>)}</div></fieldset>;
export const PlanPicker = ({ plans, value, set, current }: { plans: Plan[]; value: string; set: (id: string) => void; current?: string }) => <div className="choices plan-choices num">{plans.map((p) => <label key={p.id}><input type="radio" name="plan" checked={value === p.id} onChange={() => set(p.id)} /><span>{p.name}{p.id === current ? " (last plan)" : ""}</span><b>{rupees(p.price)}</b></label>)}</div>;

// Lowering the price always needs a reason. `off` is null while no discount is being given.
export type Off = { price: string; reason: string; other: string } | null;
export const offValue = (off: Off): Discount => (off ? { price: wholeNumber(off.price), reason: off.reason === "Other" ? off.other : off.reason } : null);
export const offProblem = (off: Off, full: number) => !off ? "" : !(wholeNumber(off.price) < full) ? `Enter the new price, less than ${rupees(full)}.` : !off.reason ? "Choose a reason for the discount." : off.reason === "Other" && off.other.trim().length < 3 ? "Write the reason." : "";
export function DiscountFields({ full, reasons, off, set }: { full: number; reasons: string[]; off: Off; set: (o: Off) => void }) {
  if (!off) return <button type="button" className="linklike off-toggle" onClick={() => set({ price: "", reason: "", other: "" })}>Give a discount</button>;
  const price = wholeNumber(off.price);
  return <div className="off-fields"><label className="field" style={{ marginTop: 0 }}>New price (₹)<input className="num" inputMode="numeric" autoComplete="off" autoFocus value={off.price} onChange={(e) => set({ ...off, price: e.target.value })} /></label>
    {price < full && <p className="note num">{rupees(full - price)} off the usual {rupees(full)}</p>}
    <fieldset><legend>Reason</legend><div className="choices reasons">{[...reasons, "Other"].map((r) => <label key={r}><input type="radio" name="reason" checked={off.reason === r} onChange={() => set({ ...off, reason: r })} />{r}</label>)}</div></fieldset>
    {off.reason === "Other" && <input className="text" aria-label="Write the reason" placeholder="Write the reason" maxLength={60} value={off.other} onChange={(e) => set({ ...off, other: e.target.value })} />}
    <button type="button" className="linklike" style={{ marginTop: 8 }} onClick={() => set(null)}>Remove discount</button></div>;
}

export type PayFor = { member: Member; kind: "due" | "renew" | "training" };
// Collects dues, renews, or sells personal training (then `plans` are the packages).
export function PaySheet({ slug, day, plans, reasons, member, kind, trainers = [], onClose }: PayFor & { slug: string; day: string; plans: Plan[]; reasons: string[] | null; trainers?: string[]; onClose: () => void }) {
  const training = kind === "training", renewing = kind !== "due", now = training ? { ends: member.pt_ends ?? day } : member, over = training ? !member.pt_ends || member.pt_ends < day : member.ends < day, last = training ? member.pt_plan_id : member.plan_id;
  const [who, setWho] = useState(training ? (trainers.includes(member.pt_trainer ?? "") ? member.pt_trainer! : trainers.length === 1 ? trainers[0] : "") : ""), [sent, setSent] = useState<Saved["bill"]>(null);
  const [planId, setPlanId] = useState(plans.some((p) => p.id === last) ? last! : plans.length === 1 ? plans[0].id : ""), [off, setOff] = useState<Off>(null), [mode, setMode] = useState("UPI");
  const plan = plans.find((p) => p.id === planId), full = renewing ? plan?.price ?? 0 : member.due;
  const price = off && wholeNumber(off.price) < full ? wholeNumber(off.price) : full;
  const [typed, setTyped] = useState<string | null>(null), amount = typed ?? String(price), [key] = useKey();
  const { run, pending, error, setError } = useAct();
  const until = plan ? renewedUntil(now, day, plan.days) : "";
  if (sent) return <Sheet title="Payment saved" onClose={onClose}><SendBillView bill={sent} first={firstName(member.name)} onDone={onClose} /></Sheet>;
  return <Sheet title={training ? `Personal training for ${firstName(member.name)}` : `${renewing ? "Renew" : "Collect from"} ${member.name}`} onClose={onClose}><form noValidate onSubmit={(e) => {
    e.preventDefault(); const paid = wholeNumber(amount);
    if (renewing && !plan) return setError(training ? "Choose a package." : "Choose a plan.");
    if (training && !who) return setError("Choose a trainer.");
    const wrong = renewing ? offProblem(off, full) : ""; if (wrong) return setError(wrong);
    if (!(paid <= price) || (!renewing && !paid)) return setError(`Enter a whole amount ${renewing ? "up" : "from ₹1"} to ${rupees(price)}.`);
    const done = ({ left, bill, auto }: Saved) => { toast(`${rupees(paid)} saved for ${member.name}${left ? `, ${rupees(left)} still due` : ""}${auto ? ". Their receipt is on its way" : ""}`); if (bill && !auto) setSent(bill); else onClose(); };
    if (training) run(() => sellTraining(slug, { key, memberId: member.id, planId, trainer: who, paid, mode, discount: offValue(off), expectPrice: plan!.price, expectUntil: until }), done);
    else if (renewing) run(() => renew(slug, { key, memberId: member.id, planId, paid, mode, discount: offValue(off), expectPrice: plan!.price, expectUntil: until }), done);
    else run(() => collectDue(slug, { key, memberId: member.id, amount: paid, mode, expect: member.due }), done);
  }}>
    <p className="sub num">{training ? (member.pt_ends ? `${member.pt_plan} with ${member.pt_trainer} ${over ? "ended" : "ends"} on ${longDate(member.pt_ends)}` : "Their gym plan stays as it is.") : renewing ? `${member.plan_name} plan ${over ? "ended" : "ends"} on ${longDate(member.ends)}` : `${rupees(member.due)} pending`}</p>
    {renewing && <><fieldset><legend>{training ? "Package" : "Renew on"}</legend><PlanPicker plans={plans} value={planId} set={(id) => { setPlanId(id); setTyped(null); setOff(null); setError(""); }} current={last ?? undefined} /></fieldset>
      {training && <fieldset><legend>Trainer</legend><div className="choices reasons">{trainers.map((t) => <label key={t}><input type="radio" name="trainer" checked={who === t} onChange={() => { setWho(t); setError(""); }} />{t}</label>)}</div></fieldset>}
      {plan && <><p className="note num" id="until" role="status">{over ? "Starts today, valid" : "Valid"} until {longDate(until)} ({daysBetween(day, until)} days)</p>{reasons && <DiscountFields full={full} reasons={reasons} off={off} set={(o) => { setOff(o); setTyped(null); }} />}</>}</>}
    {(!renewing || plan) && <><Amount price={price} value={amount} zero={renewing} set={(v) => { setTyped(v); setError(""); }} />
    {renewing && wholeNumber(amount) < price && <p className="note num">{rupees(price - wholeNumber(amount))} will be added to dues.</p>}
    <ModePicker mode={mode} set={setMode} /></>}<ErrorText>{error}</ErrorText>
    <div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={pending}>{pending ? "Saving…" : wholeNumber(amount) > 0 && (!renewing || plan) ? `Save ${rupees(wholeNumber(amount))} payment` : training ? "Save training" : renewing ? "Save renewal" : "Save payment"}</button></div></form></Sheet>;
}
