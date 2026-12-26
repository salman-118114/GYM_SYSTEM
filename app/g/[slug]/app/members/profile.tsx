"use client";
import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { Icon } from "@/components/icons";
import { ErrorText, Field, Sheet, toast, useAct, CopyButton } from "@/components/ui";
import { canRenew, daysLeft, fill, firstName, freezeAhead, isFrozen, longDate, plural, statusOf, rupees, waLink, type Member } from "@/lib/rules";
import { FreezeSheet } from "./freeze";
import type { Plan } from "@/lib/store";
import { deskCheckIn, editMember, endFreeze, replaceCode, setWhatsapp } from "../actions";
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
export function Profile({ slug, day, member: m, plans, reasons, canWrite, canPay, auto, training, freeze }: { slug: string; day: string; member: Member; plans: Plan[]; reasons: string[] | null; canWrite: boolean; canPay: boolean; auto: boolean; training: { packages: Plan[]; trainers: string[] }; freeze: { most: number; used: number; reasons: string[] } }) {
  const [open, setOpen] = useState<"due" | "renew" | "training" | "freeze" | "edit" | null>(null), { run, pending, error } = useAct(), close = () => setOpen(null);
  const frozen = isFrozen(m, day), ahead = freezeAhead(m, day), first = firstName(m.name), over = m.ends < day, canTrain = canPay && !over && !frozen && training.packages.length > 0 && training.trainers.length > 0 && (!m.pt_ends || canRenew({ ends: m.pt_ends }, day)), canFreeze = canPay && !over && !frozen && !ahead && freeze.most > freeze.used;
  const held = (frozen || ahead) && <div className="held"><Icon name="pause" /><p className="num"><b>{frozen ? `Frozen until ${longDate(m.freeze_to!)}` : `Freeze starts on ${longDate(m.freeze_from!)}`}</b><span>{frozen ? `${plural(daysLeft(m, day), "day")} of the plan will be left. If ${first} comes back early, a scan at the gate ends the freeze.` : `Back on ${longDate(m.freeze_to!)}.`}</span></p>{canWrite && canPay && <button className="btn soft" disabled={pending} onClick={() => run(() => endFreeze(slug, m.id), (ends) => toast(`${frozen ? "Freeze ended" : "Freeze cancelled"}. The plan now ends on ${longDate(ends)}.`))}>{frozen ? "End freeze now" : "Cancel freeze"}</button>}</div>;
  if (!canWrite) return held || null;
  return <>{held}<div className="pay-acts">{canPay && m.due > 0 && <button className="btn main" onClick={() => setOpen("due")}>Collect {rupees(m.due)}</button>}{canPay && canRenew(m, day) && <button className={`btn ${m.due ? "soft" : "main"}`} onClick={() => setOpen("renew")}>Renew</button>}
    <button className="btn soft" disabled={pending} onClick={() => run(() => deskCheckIn(slug, m.id), (r) => toast(checkedIn(m.name, r, statusOf(m, day, 0).text)))}><Icon name="scan" />Check in</button><button className="btn soft" onClick={() => setOpen("edit")}><Icon name="edit" />Edit</button>{canTrain && <button className="btn soft" onClick={() => setOpen("training")}><Icon name="weight" />{m.pt_ends ? "Renew training" : "Personal training"}</button>}{canFreeze && <button className="btn soft" onClick={() => setOpen("freeze")}><Icon name="pause" />Freeze plan</button>}</div>
    <ErrorText>{open !== "edit" && error}</ErrorText>{canPay && !frozen && !canRenew(m, day) && <p className="note">You can renew in the last 7 days of the plan.</p>}
    {auto && m.phone && <button className="linklike" disabled={pending} onClick={() => run(() => setWhatsapp(slug, m.id, !m.whatsapp_off), () => toast(m.whatsapp_off ? "They'll get WhatsApp messages again" : "No more automatic messages to them"))}>{m.whatsapp_off ? "WhatsApp messages are off. Turn on" : "Stop automatic WhatsApp messages"}</button>}
    {(open === "due" || open === "renew") && <PaySheet slug={slug} day={day} plans={plans} reasons={reasons} member={m} kind={open} onClose={close} />}
    {open === "training" && <PaySheet slug={slug} day={day} plans={training.packages} trainers={training.trainers} reasons={reasons} member={m} kind="training" onClose={close} />}
    {open === "freeze" && <FreezeSheet slug={slug} day={day} member={m} {...freeze} onClose={close} />}
    {open === "edit" && <Sheet title="Edit details" onClose={close}><form noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); run(() => editMember(slug, m.id, String(d.get("name")), String(d.get("phone"))), () => { close(); toast("Details saved"); }); }}><Field label="Name" name="name" defaultValue={m.name} autoComplete="off" /><Field label="Mobile number" prefix="+91" name="phone" type="tel" defaultValue={m.phone} autoComplete="off" /><ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={close}>Cancel</button><button className="btn main" disabled={pending}>Save</button></div></form></Sheet>}</>;
}
