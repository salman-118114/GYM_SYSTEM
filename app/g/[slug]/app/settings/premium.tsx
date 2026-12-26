"use client";
import Link from "next/link";
import { useState } from "react";
import { ErrorText, Field, Sheet, toast, useAct } from "@/components/ui";
import { AUTO, RIGHTS, firstName, initials, passwordProblem, plural, type AutoKey, type Right, type Settings } from "@/lib/rules";
import type { Staff } from "@/lib/staff";
import * as act from "../actions";

const text = (form: HTMLFormElement, k: string) => String(new FormData(form).get(k) ?? "");
const Switch = ({ name, on, set, title, note, disabled }: { name: string; on: boolean; set: (on: boolean) => void; title: string; note?: string; disabled?: boolean }) => <label className="switch"><span><b>{title}</b>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" name={name} checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} /></label>;

/* Staff */
export function StaffForm({ slug, staff, link }: { slug: string; staff: Staff[]; link: string }) {
  const [edit, setEdit] = useState<Staff | "new" | null>(null), a = useAct();
  return <section className="card"><h2>Staff logins</h2><p className="note wide-text">Each person signs in with their own mobile number, so every payment, discount and expense shows who saved it. Settings are always only yours.</p>
    <ul className="staff-list">{staff.map((p) => <li className={`row off-row ${p.active ? "" : "off"}`} key={p.id}><span className="avatar" aria-hidden="true">{initials(p.name)}</span><div className="who"><strong>{p.name}</strong><span>{p.active ? (p.rights.map((r) => RIGHTS[r][0]).join(", ") || "Check-ins and reminders only") : "Switched off"}</span></div><button className="btn soft" onClick={() => setEdit(p)} aria-label={`Change ${p.name}'s login`}>Change</button></li>)}{!staff.length && <li className="empty">No staff logins yet. Until you add one, everyone uses your login.</li>}</ul>
    <button className="btn main go" onClick={() => setEdit("new")}>Add a staff login</button>
    {edit && <StaffSheet slug={slug} person={edit === "new" ? null : edit} link={link} onClose={() => setEdit(null)} act={a} />}</section>;
}
function StaffSheet({ slug, person: p, link, onClose, act: a }: { slug: string; person: Staff | null; link: string; onClose: () => void; act: ReturnType<typeof useAct> }) {
  const [rights, setRights] = useState<Right[]>(p?.rights ?? ["pay"]), first = p ? firstName(p.name) : "";
  return <Sheet title={p ? p.name : "Add a staff login"} onClose={() => { a.setError(""); onClose(); }}><form noValidate autoComplete="off" onSubmit={(e) => {
    e.preventDefault(); const f = e.currentTarget, password = text(f, "password");
    if ((!p || password) && passwordProblem(password)) return a.setError(passwordProblem(password));
    a.run(() => act.saveStaff(slug, { id: p?.id, name: text(f, "name"), phone: text(f, "phone"), password, rights }), () => { toast(p ? "Login saved" : "Login added. Tell them the number and password."); onClose(); });
  }}>
    <Field label="Name" name="name" defaultValue={p?.name} maxLength={60} autoComplete="off" /><Field label="Mobile number" name="phone" prefix="+91" type="tel" defaultValue={p?.phone} autoComplete="off" />
    <Field label={p ? "New password (leave empty to keep the old one)" : "First password (they can change it later)"} name="password" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={200} />
    <fieldset><legend>{p ? `What ${first} can do` : "What they can do"}</legend><p className="note">Everyone can check members in and send reminders.</p>{(Object.keys(RIGHTS) as Right[]).map((r) => <Switch key={r} name={r} title={RIGHTS[r][0]} note={RIGHTS[r][1]} on={rights.includes(r)} set={(on) => setRights(on ? [...rights, r] : rights.filter((x) => x !== r))} />)}</fieldset>
    {!p && <p className="note">They sign in at <span className="break">{link}</span></p>}<ErrorText>{a.error}</ErrorText>
    <div className="sheet-acts"><button type="button" className="btn soft" onClick={onClose}>Cancel</button><button className="btn main" disabled={a.pending}>{a.pending ? "Saving…" : p ? "Save" : "Add login"}</button></div>
    {p && <button type="button" className="linklike" disabled={a.pending} onClick={() => a.run(() => act.setStaffActive(slug, p.id, !p.active), () => { toast(p.active ? `${first} is signed out everywhere` : `${first} can sign in again`); onClose(); })}>{p.active ? "Switch this login off" : "Switch this login on"}</button>}
  </form></Sheet>;
}

/* WhatsApp messages that send themselves */
export type AutoRow = { id: string; name: string; url: string; kind: AutoKey; status: string; problem: string | null; at: string };
const NOTE: Record<AutoKey, string> = { joined: "As soon as someone joins, with their pass", receipt: "After every payment", due: "Once, when money has been pending for 3 days", expiring: "Once, 3 days before the plan ends", absent: "Once, when they pass your absent days" };
const STATUS: Record<string, [string, string]> = { waiting: ["Waiting", ""], sending: ["Sending", ""], sent: ["Sent", "good"], delivered: ["Delivered", "good"], read: ["Read", "good"], failed: ["Not sent", "bad"], skipped: ["Not needed", ""] };
export function AutoForm({ slug, auto: saved, number, ready, problem, words, rows, counts }: { slug: string; auto: Settings["auto"]; number: string | null; ready: string[]; problem: string | null; words: Record<AutoKey, string>; rows: AutoRow[]; counts: { sent: number; failed: number } }) {
  const [auto, setAuto] = useState(saved), a = useAct(), keys = Object.keys(AUTO) as AutoKey[];
  return <section className="card"><h2>Messages that send themselves</h2>
    {!number ? <p className="note wide-text">These go out from your gym's own WhatsApp number. We connect it for you once, so message us when you're ready. Until then, use the Remind buttons.</p> : <>
      <p className="note wide-text">Sent from <b className="num">{number}</b>. Reminders go out between 10 am and 7 pm. WhatsApp charges your gym directly for each one. Members can reply STOP at any time.</p>
      {problem && <p className="alert bad">{problem}</p>}
      <form noValidate onSubmit={(e) => { e.preventDefault(); a.run(() => act.saveAuto(slug, auto), () => toast("Saved")); }}>
        {keys.map((k) => <div key={k} className="auto-row"><Switch name={k} title={AUTO[k]} note={ready.includes(k) ? NOTE[k] : "Waiting for WhatsApp to approve the wording"} on={auto[k]} set={(on) => setAuto({ ...auto, [k]: on })} /><details><summary>See the message</summary><p className="bubble">{words[k]}</p></details></div>)}
        <label className="agree"><input type="checkbox" checked={auto.agreed} onChange={(e) => setAuto({ ...auto, agreed: e.target.checked })} /><span>Our members have agreed to get WhatsApp messages from the gym</span></label>
        <ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending}>{a.pending ? "Saving…" : "Save"}</button></form></>}
    {rows.length > 0 && <><h3>Lately</h3><p className="note num">This month: {plural(counts.sent, "message")} sent{counts.failed > 0 && `, ${counts.failed} not sent`}</p><ul className="sent-list">{rows.map((r) => { const [label, tone] = STATUS[r.status]; return <li className="row off-row" key={r.id}><div className="who"><strong><Link href={r.url}>{r.name}</Link></strong><span>{AUTO[r.kind]}, {r.at}{r.problem && <><br />{r.problem}</>}</span></div><span className={`state ${tone}`}>{label}</span></li>; })}</ul></>}</section>;
}

/* Members paying online */
export function PayForm({ slug, keyId, test }: { slug: string; keyId: string | null; test: boolean }) {
  const [edit, setEdit] = useState(!keyId), [ask, setAsk] = useState(false), a = useAct(), b = useAct();
  return <section className="card"><h2>Members pay online</h2><p className="note wide-text">Members pay dues or renew from their own pass link. The money goes straight to your Razorpay account, and the app updates only after Razorpay confirms it.</p>
    {keyId && !edit && <><p className={`alert ${test ? "warn" : "good"}`}>{test ? "On, in test mode. No real money moves, but test payments are saved in your records like real ones." : "On. Members see a Pay button on their pass."}</p><dl className="sums"><div><dt>Razorpay key</dt><dd className="break">{keyId}</dd></div></dl>
      <div className="share-acts"><button className="btn soft" onClick={() => setEdit(true)}>Change keys</button><button className="btn soft" onClick={() => setAsk(true)}>Turn off</button></div></>}
    {edit && <form noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; a.run(() => act.connectPay(slug, text(f, "keyId"), text(f, "secret")), () => { setEdit(false); toast("Online payment is on"); }); }}>
      <ol className="how"><li>Sign in to your gym's Razorpay account.</li><li>Open Account and Settings, then API Keys, and make a key.</li><li>Copy both parts here.</li></ol>
      <Field label="Key ID" name="keyId" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="rzp_live_…" /><Field label="Key Secret" name="secret" type="password" autoComplete="off" /><p className="note" style={{ marginTop: 6 }}>We check the keys with Razorpay and store the secret locked. It's never shown again.</p><ErrorText>{a.error}</ErrorText>
      <div className="sheet-acts">{keyId && <button type="button" className="btn soft" onClick={() => { setEdit(false); a.setError(""); }}>Cancel</button>}<button className="btn main" disabled={a.pending}>{a.pending ? "Checking…" : "Check and turn on"}</button></div></form>}
    <p className="note" style={{ marginTop: 16 }}>To give money back, refund it in Razorpay. It shows here within about an hour as its own line. The plan and dues stay as they are.</p>
    {ask && <Sheet title="Turn off online payment?" onClose={() => setAsk(false)}><p className="sub">The Pay button disappears from every pass. Payments already made stay in your records.</p><ErrorText>{b.error}</ErrorText><div className="sheet-acts"><button className="btn soft" onClick={() => setAsk(false)}>Cancel</button><button className="btn main" disabled={b.pending} onClick={() => b.run(() => act.disconnectPay(slug), () => { setAsk(false); setEdit(true); toast("Online payment is off"); })}>Turn off</button></div></Sheet>}</section>;
}

export function AskPremium({ slug }: { slug: string }) {
  const a = useAct(), [sent, setSent] = useState(false);
  return <section className="card"><h2>With Premium you also get</h2><ul className="plus"><li>A login for each staff member</li><li>WhatsApp messages that send themselves</li><li>Members paying online from their pass</li></ul><p className="note wide-text" style={{ marginTop: 12 }}>We set it all up for you within 3 days of your payment. WhatsApp and Razorpay charge you directly for what you use.</p>{sent ? <p className="alert good" role="status">Request sent. We'll call you.</p> : <button className="btn soft go" disabled={a.pending} onClick={() => a.run(() => act.bookDemo(slug, "Asked from Settings", true), () => setSent(true))}>Book Premium</button>}<ErrorText>{a.error}</ErrorText></section>;
}
