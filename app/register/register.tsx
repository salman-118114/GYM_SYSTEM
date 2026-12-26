"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LookPicker } from "@/components/look-picker";
import { Plate } from "@/components/roll";
import { Icon } from "@/components/icons";
import { MiniApp } from "@/components/mini-app";
import { Mark, Themed, type Look } from "@/components/themed";
import { ErrorText, Field, useAct } from "@/components/ui";
import { cleanPhone, clean, emailProblem, passwordProblem, phoneProblem } from "@/lib/rules";
import { checkFirst, register } from "./actions";

const STEPS = ["You", "Your gym", "Your look"];
export function Register({ product, start }: { product: string; start: Look }) {
  const [step, setStep] = useState(0), [look, setLook] = useState(start), [made, setMade] = useState(false), [bad, setBad] = useState<Record<string, string>>({});
  const [f, setF] = useState({ owner: "", phone: "", email: "", password: "", area: "", city: "Hyderabad", opens: "05:30", closes: "22:00", website: "" });
  const { run, pending, error, setError } = useAct(), title = useRef<HTMLHeadingElement>(null), first = useRef(true), form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (first.current) { first.current = false; return; } title.current?.focus(); scrollTo(0, 0); }, [step]);
  const put = (name: string) => ({ name, value: f[name as keyof typeof f], error: bad[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [name]: e.target.value }); setBad({ ...bad, [name]: "" }); } });

  function next(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const wrong: Record<string, string> = step === 0
      ? { owner: clean(f.owner).length < 2 ? "Enter your name." : "", phone: phoneProblem(cleanPhone(f.phone)), email: emailProblem(clean(f.email)), password: passwordProblem(f.password) }
      : step === 1 ? { gym: clean(look.name).length < 2 ? "Enter your gym's name." : "", area: clean(f.area).length < 2 ? "Enter the area." : "", city: clean(f.city).length < 2 ? "Enter the city." : "" } : {};
    setBad(wrong);
    const firstWrong = Object.keys(wrong).find((k) => wrong[k]);
    if (firstWrong) return document.getElementById(`f-${firstWrong}`)?.focus();
    if (step === 0) return run(() => checkFirst(f), () => setStep(1));
    if (step === 1) return setStep(2);
    run(() => register({ ...f, gym: look.name, style: look.style, color: look.color, logo: look.logo }), (slug) => { setMade(true); setTimeout(() => { location.href = `/g/${slug}/app`; }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 600 : 1900); });
  }
  return <Themed look={look}>{made && <div className="made" role="status"><Plate /><Mark look={look} /><p className="gym-name">{look.name}</p><p>Your app is ready</p></div>}<div className="reg">
    <Link className="product" href="/">{product}</Link>
    <div className="reg-grid"><form ref={form} className="reg-main" onSubmit={next} noValidate>
      <ol className="steps">{STEPS.map((s, i) => <li key={s} className={i <= step ? "on" : ""} aria-current={i === step ? "step" : undefined}><span className="tick">{i < step ? <Icon name="check" /> : <b>{i + 1}</b>}</span>{s}</li>)}</ol>
      <div className="reg-step" key={step}><h1 ref={title} tabIndex={-1} style={{ outline: 0 }}>{["Start your free 7 days", "Tell us about your gym", "Make it look like your gym"][step]}</h1>
      <p className="lead">{["No card needed. This becomes your owner login.", "Your members will see this on their pass.", "You can change all of this later in Settings."][step]}</p>
      {step === 0 && <><Field label="Your name" autoComplete="name" {...put("owner")} /><Field label="Mobile number" prefix="+91" type="tel" inputMode="tel" autoComplete="tel-national" {...put("phone")} />
        <Field label="Email" type="email" autoComplete="email" {...put("email")} /><Field label="Choose a password" type="password" autoComplete="new-password" {...put("password")} />
        <div hidden aria-hidden="true"><input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></div></>}
      {step === 1 && <><Field label="Gym name" autoComplete="organization" maxLength={40} name="gym" value={look.name} error={bad.gym} onChange={(e) => { setLook({ ...look, name: e.target.value }); setBad({ ...bad, gym: "" }); }} />
        <div className="two"><div><Field label="Area" {...put("area")} placeholder="Nagole" /></div><div><Field label="City" {...put("city")} /></div><div><Field label="Opens at" type="time" {...put("opens")} /></div><div><Field label="Closes at" type="time" {...put("closes")} /></div></div></>}
      {step === 2 && <LookPicker look={look} onChange={(c) => setLook((l) => ({ ...l, ...c }))} />}</div>
      <ErrorText>{error}{error.includes("Sign in instead") && <> <Link className="linklike" href="/login">Sign in</Link></>}</ErrorText>
      <div className="reg-acts">{step > 0 && <button type="button" className="btn soft" onClick={() => { setError(""); setStep(step - 1); }}>Back</button>}<button className="btn main" disabled={pending}>{step < 2 ? (pending ? "Checking…" : <>Next<Icon name="next" /></>) : pending ? "Creating your app…" : "Create my gym's app"}</button></div>
      {step === 2 ? <p className="note" style={{ marginTop: 12 }}>By creating it you agree to our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.</p>
        : step === 0 && <p className="note" style={{ marginTop: 16 }}>Already registered? <Link className="linklike" href="/login">Sign in</Link></p>}
    </form>
    <aside className={`reg-side ${step ? "" : "later"}`} aria-label="Preview"><p className="note" style={{ textAlign: "center" }}>{look.name ? `${look.name}, as an app` : "Your app"}, with example numbers</p><MiniApp look={look} /></aside></div>
  </div></Themed>;
}
