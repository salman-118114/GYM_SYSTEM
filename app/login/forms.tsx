"use client";
import Link from "next/link";
import { useState } from "react";
import { ErrorText, Field, useAct } from "@/components/ui";
import { passwordProblem } from "@/lib/rules";
import { askReset, login, newPassword } from "./actions";

export function LoginForm({ slug }: { slug?: string }) {
  const { run, pending, error } = useAct(), [forgot, setForgot] = useState(false), [sent, setSent] = useState(false);
  if (sent) return <p className="alert good" role="status">We've got your request. We'll call you to check it's you, then send a link for a new password.</p>;
  return <form key={String(forgot)} noValidate onSubmit={(e) => {
    e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? "");
    if (forgot) run(() => askReset(t("email"), t("phone")), () => setSent(true));
    else run(() => login(t("email"), t("password"), slug), (slug) => { location.href = `/g/${slug}/app`; });
  }}>
    {forgot ? <Field label="Email" name="email" type="email" autoComplete="username" required /> : <Field label="Email or mobile number" name="email" type="text" autoCapitalize="none" autoComplete="username" required />}
    {forgot ? <Field label="Mobile number" prefix="+91" name="phone" type="tel" autoComplete="tel-national" /> : <Field label="Password" name="password" type="password" autoComplete="current-password" required />}
    {forgot && <p className="note">This is for the owner. Staff can ask the owner for a new password.</p>}
    <ErrorText>{error}</ErrorText>
    <button className="btn main go" disabled={pending}>{forgot ? "Ask for a new password" : pending ? "Signing in…" : "Sign in"}</button>
    <p style={{ marginTop: 16 }}><button type="button" className="linklike" onClick={() => setForgot(!forgot)}>{forgot ? "Back to sign in" : "Forgot your password?"}</button></p>
  </form>;
}
export function ResetForm({ token }: { token: string }) {
  const { run, pending, error, setError } = useAct(), [done, setDone] = useState(false);
  if (done) return <><p className="alert good" role="status">Your new password is saved.</p><Link className="btn main go" href="/login">Sign in</Link></>;
  return <form noValidate onSubmit={(e) => { e.preventDefault(); const p = String(new FormData(e.currentTarget).get("password") ?? ""); if (passwordProblem(p)) return setError(passwordProblem(p)); run(() => newPassword(token, p), () => setDone(true)); }}>
    <Field label="New password" name="password" type="password" autoComplete="new-password" /><ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending}>Save password</button></form>;
}
