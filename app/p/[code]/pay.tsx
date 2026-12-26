"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorText, useAct } from "@/components/ui";
import { longDate, rupees } from "@/lib/rules";
import { paid, pay } from "./actions";
type P = { code: string; due: number; renew: { id: string; name: string; price: number; until: string }[]; current: string; back: boolean; test: boolean };
export function PayOnline({ code, due, renew, current, back, test }: P) {
  const [plan, setPlan] = useState(renew.some((p) => p.id === current) ? current : ""), [state, setState] = useState<"" | "checking" | "done" | "late">(back ? "checking" : ""), a = useAct(), [leaving, setLeaving] = useState(false), router = useRouter(), path = usePathname();
  // Back from Razorpay: ask our server until Razorpay has confirmed. The address alone proves nothing.
  useEffect(() => {
    if (!back) return;
    let stop = false, n = 0;
    const look = async () => {
      if (stop) return;
      const r = await paid(code).catch(() => null);
      if (stop) return;
      if (r?.ok && r.data === "paid") { setState("done"); router.replace(path); router.refresh(); return; }
      if (r?.ok && (r.data === "closed" || r.data === "none")) { setState(""); router.replace(path); return; }
      if (++n >= 20) return setState("late");
      setTimeout(look, 3000);
    };
    look();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Coming back with the browser's back button must not leave the buttons stuck.
  useEffect(() => { const go = () => setLeaving(false); window.addEventListener("pageshow", go); return () => window.removeEventListener("pageshow", go); }, []);
  const go = (kind: "due" | "renew", id?: string) => a.run(() => pay(code, kind, id), (url) => { setLeaving(true); location.href = url; }), busy = a.pending || leaving, chosen = renew.find((p) => p.id === plan);
  if (state === "checking") return <section className="card pay-online" role="status"><h2>Checking your payment</h2><p className="note">This takes a few seconds. Please keep this page open.</p></section>;
  return <>{state === "done" && <p className="alert good" role="status">Your payment has come through. Thank you!</p>}{state === "late" && <p className="alert warn" role="status">Razorpay hasn't confirmed your payment yet. If money left your account, it will show here soon. Please don't pay again.</p>}
    {state !== "late" && (due > 0 || renew.length > 0) && <section className="card pay-online">{test && <p className="alert warn">Test mode. No real money moves.</p>}
      {due > 0 && <><h2>Pending payment</h2><button className="btn main full num" disabled={busy} onClick={() => go("due")}>{busy ? "Opening…" : `Pay ${rupees(due)} now`}</button></>}
      {renew.length > 0 && <><h2>Renew your plan</h2><div className="choices plan-choices num">{renew.map((p) => <label key={p.id}><input type="radio" name="plan" checked={plan === p.id} onChange={() => setPlan(p.id)} /><span>{p.name}</span><b>{rupees(p.price)}</b></label>)}</div>{chosen && <p className="note num">Valid until {longDate(chosen.until)}</p>}<button className={`btn full num ${due ? "soft" : "main"}`} disabled={busy || !chosen} onClick={() => chosen && go("renew", chosen.id)}>{busy ? "Opening…" : chosen ? `Renew for ${rupees(chosen.price)}` : "Choose a plan"}</button></>}
      <ErrorText>{a.error}</ErrorText><p className="note">You pay on Razorpay by UPI, card or net banking.</p></section>}</>;
}
