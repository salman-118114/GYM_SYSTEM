"use client";
import { useState, type ReactNode } from "react";
import { LookPicker } from "@/components/look-picker";
import { MiniApp } from "@/components/mini-app";
import type { Look } from "@/components/themed";
import { ErrorText, Field, toast, useAct } from "@/components/ui";
import { passwordProblem, wholeNumber, type MessageKey, type Settings } from "@/lib/rules";
import type { Plan } from "@/lib/store";
import * as act from "../actions";
const Card = ({ id, title, note, children, onSave, save = "Save", pending, error }: { id?: string; title: string; note?: ReactNode; children: ReactNode; onSave: (form: HTMLFormElement) => void; save?: string; pending: boolean; error: string }) => <section className="card" id={id}><h2>{title}</h2>{note && <p className="note wide-text">{note}</p>}<form noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); onSave(e.currentTarget); }}>{children}<ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending} >{pending ? "Saving…" : save}</button></form></section>;
const text = (form: HTMLFormElement, k: string) => String(new FormData(form).get(k) ?? "");
export function LookForm({ slug, look: saved }: { slug: string; look: Look }) {
  const [look, setLook] = useState(saved), a = useAct();
  return <Card title="Your look" note="This changes the app, gate screen and member passes." {...a} save="Save look" onSave={() => a.run(() => act.saveLook(slug, look), () => toast("Your new look is live"))}><div className="reg-grid"><div><LookPicker look={look} onChange={(c) => setLook((l) => ({ ...l, ...c }))} /></div><div className="reg-side"><MiniApp look={look} /></div></div></Card>;
}
export function PlansForm({ slug, plans }: { slug: string; plans: Plan[] }) {
  const [rows, setRows] = useState(plans.map((p) => ({ k: p.id, id: p.id as string | undefined, name: p.name, days: String(p.days), price: String(p.price) }))), a = useAct(), put = (k: string, change: object) => setRows(rows.map((r) => (r.k === k ? { ...r, ...change } : r)));
  return <Card id="plans" title="Plans and prices" note="New prices are used from the next payment. Members keep the plan they have." {...a} save="Save plans" onSave={() => a.run(() => act.savePlans(slug, rows.map((r) => ({ id: r.id, name: r.name, days: wholeNumber(r.days), price: wholeNumber(r.price) }))), () => toast("Plans saved"))}>
    {rows.map((r) => <div className="plan-edit" key={r.k}><label>Name<input className="text" maxLength={30} value={r.name} onChange={(e) => put(r.k, { name: e.target.value })} /></label><label>Days<input className="text num" inputMode="numeric" value={r.days} onChange={(e) => put(r.k, { days: e.target.value })} /></label><label>Price (₹)<input className="text num" inputMode="numeric" value={r.price} onChange={(e) => put(r.k, { price: e.target.value })} /></label>{rows.length > 1 && <button type="button" className="link" style={{ textAlign: "left" }} onClick={() => setRows(rows.filter((x) => x.k !== r.k))}>Remove {r.name || "this plan"}</button>}</div>)}
    {rows.length < 12 && <button type="button" className="btn soft" style={{ marginTop: 12 }} onClick={() => setRows([...rows, { k: crypto.randomUUID(), id: undefined, name: "", days: "30", price: "" }])}>Add a plan</button>}</Card>;
}
export function GymForm({ slug, gym }: { slug: string; gym: Parameters<typeof act.saveGym>[1] }) {
  const a = useAct();
  return <Card title="Gym details" {...a} onSave={(f) => a.run(() => act.saveGym(slug, { name: text(f, "name"), area: text(f, "area"), city: text(f, "city"), phone: text(f, "phone"), opens: text(f, "opens"), closes: text(f, "closes") }), () => toast("Details saved"))}><Field label="Gym name" name="name" defaultValue={gym.name} maxLength={40} /><Field label="Phone for members" name="phone" prefix="+91" type="tel" defaultValue={gym.phone} /><div className="two"><div><Field label="Area" name="area" defaultValue={gym.area} /></div><div><Field label="City" name="city" defaultValue={gym.city} /></div><div><Field label="Opens at" name="opens" type="time" defaultValue={gym.opens} /></div><div><Field label="Closes at" name="closes" type="time" defaultValue={gym.closes} /></div></div></Card>;
}
export function RulesForm({ slug, settings: s }: { slug: string; settings: Settings }) {
  const a = useAct(), lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
  return <Card title="Rules and lists" {...a} onSave={(f) => a.run(() => act.saveRules(slug, { absentAfterDays: wholeNumber(text(f, "absent")), graceDays: wholeNumber(text(f, "grace")), repeatScanHours: wholeNumber(text(f, "repeat")), discountReasons: lines(text(f, "reasons")), expenseTypes: lines(text(f, "types")) }), () => toast("Rules saved"))}>
    <Field label="Show as absent after (days)" name="absent" inputMode="numeric" defaultValue={s.absentAfterDays} /><Field label="Extra days allowed after a plan ends" name="grace" inputMode="numeric" defaultValue={s.graceDays} /><Field label="Flag a second scan within (hours)" name="repeat" inputMode="numeric" defaultValue={s.repeatScanHours} />
    <label className="field" htmlFor="r-r">Discount reasons, one on each line</label><textarea className="text" id="r-r" name="reasons" defaultValue={s.discountReasons.join("\n")} /><label className="field" htmlFor="r-t">Expense types, one on each line</label><textarea className="text" id="r-t" name="types" defaultValue={s.expenseTypes.join("\n")} /><p className="note" style={{ marginTop: 6 }}>"Other" is always added at the end of both.</p></Card>;
}
const NAMES: [MessageKey, string][] = [["joined", "Welcome, with QR"], ["resend", "Sending the QR again"], ["due", "Payment pending"], ["expiring", "Plan ending soon"], ["ended", "Plan has ended"], ["absent", "Hasn't come for a while"]];
export function MessagesForm({ slug, messages }: { slug: string; messages: Settings["messages"] }) {
  const a = useAct();
  return <Card title="Messages you send yourself" note="Words in { } are filled in for each member: {first}, {gym}, {plan}, {amount}, {date}, {days}, {when} and {link}." {...a} save="Save messages" onSave={(f) => a.run(() => act.saveMessages(slug, Object.fromEntries(NAMES.map(([k]) => [k, text(f, k)])) as Settings["messages"]), () => toast("Messages saved"))}><div className="halves">{NAMES.map(([k, name]) => <div key={k}><label className="field" htmlFor={`m-${k}`}>{name}</label><textarea className="text" id={`m-${k}`} name={k} maxLength={600} defaultValue={messages[k]} style={{ minHeight: 132 }} /></div>)}</div></Card>;
}
export function SecurityForm({ slug, hasPin }: { slug: string; hasPin: boolean }) {
  const a = useAct(), b = useAct();
  return <section className="card"><h2>PIN and password</h2><form noValidate onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; a.run(() => act.changePin(slug, text(f, "pin")), () => { f.reset(); toast("PIN saved"); }); }}><Field label={hasPin ? "New owner PIN" : "Owner PIN (4 to 6 numbers)"} name="pin" type="password" inputMode="numeric" maxLength={6} autoComplete="off" /><p className="note" style={{ marginTop: 6 }}>Hides profit, reports and settings while the front desk uses the app.</p><ErrorText>{a.error}</ErrorText><button className="btn soft go" disabled={a.pending}>Save PIN</button></form>
    <form noValidate onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, next = text(f, "next"); if (passwordProblem(next)) return b.setError(passwordProblem(next)); b.run(() => act.changePassword(slug, text(f, "now"), next), () => { f.reset(); toast("Password changed. Other devices are signed out."); }); }}><Field label="Current password" name="now" type="password" autoComplete="current-password" /><Field label="New password" name="next" type="password" autoComplete="new-password" /><ErrorText>{b.error}</ErrorText><button className="btn soft go" disabled={b.pending}>Change password</button></form></section>;
}
