"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Amount, ErrorText, Field, useAct, useKey } from "@/components/ui";
import { addDays, clean, cleanPhone, longDate, initials, nameProblem, phoneProblem, rupees, wholeNumber } from "@/lib/rules";
import type { Plan } from "@/lib/store";
import { addMember } from "../../actions";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/roll";
import { Head, Sums } from "../../parts";
import { DiscountFields, ModePicker, PlanPicker, offProblem, offValue, type Off } from "../../pay";
export function AddMember({ asked, base, slug, day, plans, reasons, phones }: { asked?: { name: string; phone: string; note: string }; base: string; slug: string; day: string; plans: Plan[]; reasons: string[] | null; phones: Record<string, [string, string]> }) {
  const [name, setName] = useState(asked?.name ?? ""), [phone, setPhone] = useState(asked?.phone ?? ""), [planId, setPlanId] = useState(""), [off, setOff] = useState<Off>(null), [typed, setTyped] = useState<string | null>(null), [mode, setMode] = useState("UPI"), [bad, setBad] = useState<Record<string, string>>({}), [key] = useKey();
  const { run, pending, error, setError } = useAct(), router = useRouter(), plan = plans.find((p) => p.id === planId), full = plan?.price ?? 0, cut = off ? wholeNumber(off.price) : NaN, price = cut < full ? cut : full, amount = typed ?? (plan ? String(price) : ""), paid = wholeNumber(amount), same = phones[cleanPhone(phone)];
  function save(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const wrong: Record<string, string> = { name: nameProblem(clean(name)), phone: phoneProblem(cleanPhone(phone)) }; setBad(wrong);
    const first = Object.keys(wrong).find((k) => wrong[k]); if (first) return document.getElementById(`f-${first}`)?.focus();
    if (!plan) return setError("Choose a plan.");
    const problem = offProblem(off, full) || (paid <= price ? "" : `Enter a whole amount up to ${rupees(price)}. Type 0 if they haven't paid.`); if (problem) return setError(problem);
    run(() => addMember(slug, { key, name, phone, planId, expectPrice: plan.price, paid, mode, discount: offValue(off) }), (id) => router.replace(`${base}/members/${id}?new=1`));
  }
  return <div className="join"><Head title="Add member" note="They get their QR as soon as you save" back={`${base}/${asked ? "enquiries" : "members"}`} /><form className="join-grid" onSubmit={save} noValidate>
    <div className="join-main"><section className="card"><h2>Member</h2>{asked && <p className="note">Filled in from their enquiry{asked.note && `: ${asked.note}`}.</p>}<Field label="Full name" name="name" autoComplete="off" autoFocus value={name} error={bad.name} onChange={(e) => { setName(e.target.value); setBad({ ...bad, name: "" }); }} /><Field label="Mobile number" name="phone" prefix="+91" type="tel" inputMode="tel" autoComplete="off" value={phone} error={bad.phone} onChange={(e) => { setPhone(e.target.value); setBad({ ...bad, phone: "" }); }} />{same && <p className="hint">This number belongs to <Link href={`${base}/members/${same[0]}`}>{same[1]}</Link>. Renew there if it's the same person.</p>}</section>
      <section className="card"><fieldset><legend>Plan</legend><PlanPicker plans={plans} value={planId} set={(id) => { setPlanId(id); setOff(null); setTyped(null); setError(""); }} /></fieldset>{plan && reasons && <DiscountFields full={full} reasons={reasons} off={off} set={(o) => { setOff(o); setTyped(null); }} />}</section></div>
    <section className={`card join-pay ${plan ? "ready" : ""}`} aria-label="Payment"><div className="ticket" aria-hidden="true"><Ring text={clean(name) ? initials(clean(name)) : "?"} left={plan ? 1 : 0} big /><div><b>{clean(name) || "New member"}</b><span>{plan ? `${plan.name}, until ${longDate(addDays(day, plan.days))}` : "Choose a plan"}</span></div></div>
      {plan ? <><Amount price={price} value={amount} zero set={(v) => { setTyped(v); setError(""); }} /><ModePicker mode={mode} set={setMode} /></> : <p className="empty">Pick a plan and the payment fills itself in.</p>}
      {plan && <Sums rows={[["Price", rupees(price)], ["Goes to dues", paid < price ? rupees(price - paid) : "Nothing", paid < price ? "owed" : ""]]} />}<ErrorText>{error}</ErrorText><button className="btn main save" disabled={pending}>{pending ? "Saving…" : <>Save and get QR<Icon name="next" /></>}</button></section></form></div>;
}
