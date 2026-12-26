"use client";
import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { Icon } from "@/components/icons";
import { ErrorText, Field, Sheet, toast, useAct, CopyButton } from "@/components/ui";
import { canRenew, fill, firstName, longDate, statusOf, rupees, waLink, type Member } from "@/lib/rules";
import type { Plan } from "@/lib/store";
import { deskCheckIn, editMember, replaceCode, setWhatsapp } from "../actions";
import { PaySheet } from "../pay";
import { checkedIn } from "../quick";
import { Qr } from "@/components/qr";

export function ShareBlock({ slug, member: m, gym, link, template, canWrite }: { slug: string; member: Member; gym: string; link: string; template: string; canWrite: boolean }) {
  const [ask, setAsk] = useState(false), { run, pending, error } = useAct();
  const text = useMemo(() => fill(template, { first: firstName(m.name), gym, plan: m.plan_name.toLowerCase(), date: longDate(m.ends), link }), [template, m, gym, link]);
  async function save() { const url = await QRCode.toDataURL(m.code, { width: 900, margin: 4, errorCorrectionLevel: "M" }), a = document.createElement("a"); a.href = url; a.download = `${m.name.replace(/\s+/g, "-")}-QR.png`; a.click(); }
  return <><div className="code"><Qr text={m.code} label={`Check-in QR for ${m.name}`} /></div><p className="bubble">{text}</p>
    <div className="share-acts"><a className="btn main" href={waLink(m.phone, text)} target="_blank" rel="noopener noreferrer"><Icon name="chat" />Send on WhatsApp</a><CopyButton text={link} /><button className="btn soft" onClick={save}>Save QR picture</button></div>
    {canWrite && <button className="linklike" onClick={() => setAsk(true)}>Phone lost or QR shared? Make a new QR</button>}
    {ask && <Sheet title="Make a new QR?" onClose={() => setAsk(false)}><p className="sub">{firstName(m.name)}'s old QR and link will stop working straight away. You'll need to send the new one.</p><ErrorText>{error}</ErrorText><div className="sheet-acts"><button className="btn soft" onClick={() => setAsk(false)}>Cancel</button><button className="btn main" disabled={pending} onClick={() => run(() => replaceCode(slug, m.id), () => { setAsk(false); toast("New QR is ready to send"); })}>Make new QR</button></div></Sheet>}</>;
}
export function Profile({ slug, day, member: m, plans, reasons, canWrite, canPay, auto }: { slug: string; day: string; member: Member; plans: Plan[]; reasons: string[] | null; canWrite: boolean; canPay: boolean; auto: boolean }) {
  const [open, setOpen] = useState<"due" | "renew" | "edit" | null>(null), { run, pending, error } = useAct(), close = () => setOpen(null);
  if (!canWrite) return null;
  return <><div className="pay-acts">{canPay && m.due > 0 && <button className="btn main" onClick={() => setOpen("due")}>Collect {rupees(m.due)}</button>}{canPay && canRenew(m, day) && <button className={`btn ${m.due ? "soft" : "main"}`} onClick={() => setOpen("renew")}>Renew</button>}
    <button className="btn soft" disabled={pending} onClick={() => run(() => deskCheckIn(slug, m.id), (r) => toast(checkedIn(m.name, r, statusOf(m, day, 0).text)))}><Icon name="scan" />Check in</button><button className="btn soft" onClick={() => setOpen("edit")}><Icon name="edit" />Edit</button></div>
    <ErrorText>{open !== "edit" && error}</ErrorText>{canPay && !canRenew(m, day) && <p className="note">You can renew in the last 7 days of the plan.</p>}
    {auto && m.phone && <button className="linklike" disabled={pending} onClick={() => run(() => setWhatsapp(slug, m.id, !m.whatsapp_off), () => toast(m.whatsapp_off ? "They'll get WhatsApp messages again" : "No more automatic messages to them"))}>{m.whatsapp_off ? "WhatsApp messages are off. Turn on" : "Stop automatic WhatsApp messages"}</button>}
    {(open === "due" || open === "renew") && <PaySheet slug={slug} day={day} plans={plans} reasons={reasons} member={m} kind={open} onClose={close} />}
    {open === "edit" && <Sheet title="Edit details" onClose={close}><form noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); run(() => editMember(slug, m.id, String(d.get("name")), String(d.get("phone"))), () => { close(); toast("Details saved"); }); }}><Field label="Name" name="name" defaultValue={m.name} autoComplete="off" /><Field label="Mobile number" prefix="+91" name="phone" type="tel" defaultValue={m.phone} autoComplete="off" /><ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={close}>Cancel</button><button className="btn main" disabled={pending}>Save</button></div></form></Sheet>}</>;
}
