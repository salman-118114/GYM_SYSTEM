"use client";
import { useState } from "react";
import { Amount, ErrorText, Field, Sheet, toast, useAct } from "@/components/ui";
import { WEEK, gymDays, planEnd } from "@/lib/club-rules";
import { daysBetween, isDay, plural, rupees, wholeNumber } from "@/lib/rules";
import * as act from "./actions";

export function Door({ help, via, invite }: { help: string; via: string; invite: { from: string; crew: string } | null }) {
  const [old, setOld] = useState(false), { run, pending, error, setError } = useAct();
  const next = invite?.crew ? `/club?via=${via}` : "/club";
  return <>{invite && <p className="club-invited">{invite.crew ? <>{invite.from} invited you to the crew <b>{invite.crew}</b></> : <><b>{invite.from}</b> is in the Club</>}</p>}<h1>{old ? "Welcome back" : "What is your gym really costing you?"}</h1><p className="lead">{old ? "Sign in to your Club." : "Enter your fee and see it day by day. Free, and it works with any gym."}</p>
    <form key={String(old)} noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? ""); run(() => (old ? act.enter(t("phone"), t("password")) : act.join({ name: t("name"), phone: t("phone"), password: t("password"), website: t("website"), via })), () => { location.href = next; }); }}>
      {!old && <Field label="Your name" name="name" autoComplete="name" />}<Field label="Mobile number" prefix="+91" name="phone" type="tel" autoComplete="tel-national" /><Field label={old ? "Password" : "Choose a password"} name="password" type="password" autoComplete={old ? "current-password" : "new-password"} />
      {!old && <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr" />}
      <ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending}>{pending ? "One moment…" : old ? "Sign in" : "Join the Club"}</button>{!old && invite?.crew && <p className="note" style={{ marginTop: 12 }}>You also join the crew. They see your first name, the days you went or missed, your row of days, your weekly promise, and when you say you&apos;re going. They&apos;re told if you miss 3 gym days in a row. Never your fee.</p>}</form>
    <p style={{ marginTop: 16 }}><button type="button" className="linklike" onClick={() => { setError(""); setOld(!old); }}>{old ? "New here? Join the Club" : "Already in? Sign in"}</button></p>
    {old && help && <p><a className="linklike" href={help} target="_blank" rel="noreferrer">Forgot your password? Message us</a></p>}</>;
}

type Start = { fee: number; starts: string; ends: string; before: number; rest?: number[] };
export function PlanForm({ today, start, counted, fresh = true, done }: { today: string; start: Start | null; counted?: string; fresh?: boolean; done?: () => void }) {
  const [fee, setFee] = useState(start ? String(start.fee) : ""), [starts, setStarts] = useState(start?.starts ?? today), [ends, setEnds] = useState(start?.ends ?? planEnd(today, 1)), [rest, setRest] = useState<number[]>(start?.rest ?? []), [before, setBefore] = useState(String(start?.before ?? "")), { run, pending, error } = useAct();
  const ok = isDay(starts) && isDay(ends) && ends >= starts && daysBetween(starts, ends) <= 1100, money = wholeNumber(fee), n = ok ? gymDays({ starts, ends, rest }) : 0, from = counted && counted > starts ? counted : counted ? starts : today, ask = isDay(starts) && starts < from;
  return <form noValidate onSubmit={(e) => { e.preventDefault(); run(() => act.savePlan({ fee: money, starts, ends, rest, before: ask ? wholeNumber(before || "0") : 0, fresh }), () => { toast("Saved"); done?.(); }); }}>
    <Amount label="What you paid" value={fee} set={setFee} />
    <p className="field" id="for-how-long">For how long?</p><div className="picks num" role="group" aria-labelledby="for-how-long">{[1, 3, 6, 12].map((m) => <button type="button" key={m} aria-pressed={isDay(starts) && ends === planEnd(starts, m)} onClick={() => isDay(starts) && setEnds(planEnd(starts, m))}>{m === 12 ? "1 year" : plural(m, "month")}</button>)}</div>
    <div className="club-dates"><Field label="Started on" name="starts" type="date" value={starts} onChange={(e) => { const v = e.target.value, same = isDay(starts) ? [1, 3, 6, 12].find((m) => planEnd(starts, m) === ends) : 0; setStarts(v); if (same && isDay(v)) setEnds(planEnd(v, same)); }} /><Field label="Ends on" name="ends" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} /></div>
    {ask && <Field label={counted ? `Days you went before ${from.split("-").reverse().join("/")}` : "Days you already went, before today"} name="before" inputMode="numeric" maxLength={4} value={before} placeholder="0" onChange={(e) => setBefore(e.target.value)} />}
    <p className="field" id="rest-days">Rest days (if you have any)</p><div className="picks club-rest" role="group" aria-labelledby="rest-days">{WEEK.map((w, i) => <button type="button" key={w} aria-pressed={rest.includes(i)} onClick={() => setRest(rest.includes(i) ? rest.filter((x) => x !== i) : [...rest, i])}>{w}</button>)}</div><p className="note" style={{ marginTop: 8 }}>Nothing is cut on a rest day.</p>
    {money > 0 && n > 0 && <p className="club-worth num" role="status"><b>{rupees(Math.max(1, Math.round(money / n)))} a day</b><span>{rupees(money)} over {plural(n, "gym day")}</span></p>}
    <ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending}>{pending ? "Saving…" : fresh ? "Start" : "Save changes"}</button></form>;
}
export function PlanSheet({ today, plan, counted, over, next }: { today: string; plan: Start; counted: string; over: boolean; next: Start | null }) {
  const [open, setOpen] = useState<"" | "new" | "edit">(""), close = () => setOpen("");
  return <><div className="club-acts">{over && <button className="btn main" onClick={() => setOpen("new")}>Add my new plan</button>}<button className="btn soft" onClick={() => setOpen("edit")}>Correct my fee or dates</button></div>
    {open === "new" && <Sheet title="Your new plan" onClose={close}><PlanForm today={today} start={next ?? { fee: plan.fee, starts: today, ends: planEnd(today, 1), before: 0, rest: plan.rest }} done={close} /></Sheet>}
    {open === "edit" && <Sheet title="Correct your plan" onClose={close}><PlanForm today={today} start={plan} counted={counted} fresh={false} done={close} /></Sheet>}</>;
}
export function GoButton({ went, gate, yesterday }: { went: boolean; gate: boolean; yesterday: string }) {
  const { run, pending, error } = useAct();
  return <div className="club-go">{went ? <p className="club-done"><span aria-hidden="true">✓</span> {gate ? "Counted at the gate" : "Counted"}{!gate && <button className="linklike" disabled={pending} onClick={() => run(() => act.mark("today", false))}>Undo</button>}</p>
    : <button className="btn" disabled={pending} onClick={() => run(() => act.mark("today", true), () => toast("Counted. Have a good session."))}>I&apos;m at the gym</button>}
    {yesterday && <button className="linklike" disabled={pending} onClick={() => run(() => act.mark("yesterday", true), () => toast(`${yesterday} is back`))}>I went yesterday too, but forgot to tap</button>}<p className="club-err" role="alert">{error}</p></div>;
}
export function Account({ gym }: { gym: string | null }) {
  const [open, setOpen] = useState<"" | "pass" | "delete">(""), a = useAct(), close = () => { a.setError(""); setOpen(""); };
  return <><section className="card club-gym"><h2>{gym ? `Linked to ${gym}` : "Does your gym use Racklane?"}</h2><p className="note">{gym ? "Your visits there are counted by themselves. The gym can't see your fee or your other days here." : "Add your gym pass, and your visits are counted when you scan at the gate."}</p>
    {gym ? <button className="btn soft" disabled={a.pending} onClick={() => a.run(act.dropPass, () => toast("Gym pass removed"))}>Remove gym pass</button> : <button className="btn soft" onClick={() => setOpen("pass")}>Add my gym pass</button>}</section>
    <p className="club-foot"><button className="linklike" disabled={a.pending} onClick={() => a.run(act.leave, () => { location.href = "/club"; })}>Sign out</button><button className="linklike" onClick={() => setOpen("delete")}>Delete my account</button></p>{!open && <ErrorText>{a.error}</ErrorText>}
    {open === "pass" && <Sheet title="Add your gym pass" onClose={close}><form noValidate onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("pass") ?? ""); a.run(() => act.addPass(v), () => { close(); toast("Gym pass added"); }); }}><p className="note">Paste the pass link your gym sent you on WhatsApp.</p><Field label="Gym pass link" name="pass" autoComplete="off" autoCapitalize="none" data-first /><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending}>Add</button></form></Sheet>}
    {open === "delete" && <Sheet title="Delete your account?" onClose={close}><p>Your fee, your visits and your QR are deleted for good. This can&apos;t be undone.</p><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending} onClick={() => a.run(act.removeMe, () => { location.href = "/club"; })}>Delete everything</button></Sheet>}</>;
}

// The picture is drawn on the person's own phone and only leaves it when they share it.
async function draw(f: { name: string; perVisit: string; visits: number; missed: number; streak: number; site: string }) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, W = (c.width = 1080), H = (c.height = 1350);
  const family = getComputedStyle(document.querySelector(".themed")!).fontFamily, font = (size: number, weight = 800) => { g.font = `${weight} ${size}px ${family}`; };
  await document.fonts.ready;
  g.fillStyle = "#f5b301"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(16,16,18,.16)"; g.lineWidth = 6; for (const r of [620, 570, 420, 385, 210, 90]) { g.beginPath(); g.arc(W - 60, H - 330, r, 0, 7); g.stroke(); }
  const line = (text: string, x: number, y: number, size: number, weight = 800, most = W - 160) => { for (font(size, weight); g.measureText(text).width > most && size > 20; ) font((size -= 4), weight); g.fillText(text, x, y); };
  g.fillStyle = "#101012"; line("Racklane Club", 80, 130, 44);
  line(f.visits ? `One gym visit costs ${f.name}` : `${f.name} hasn't gone yet`, 80, 400, 58, 700);
  line(f.visits ? f.perVisit : "0 visits", 74, 640, 250);
  line(f.visits ? "It gets cheaper every time I go." : "Day one is still open.", 80, 740, 48, 600);
  g.fillRect(80, 900, W - 160, 220); g.fillStyle = "#f5b301";
  ([[f.visits, f.visits === 1 ? "visit" : "visits"], [f.missed, "missed"], [f.streak, "in a row"]] as const).forEach(([n, t], i) => { line(String(n), 130 + i * 300, 1015, 92, 800, 260); line(t, 130 + i * 300, 1075, 36, 600, 260); });
  g.fillStyle = "#101012"; line("What does yours cost?", 80, 1215, 48); line(f.site, 80, 1275, 40, 600);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}
export function ShareCard({ link, ...f }: { name: string; perVisit: string; visits: number; missed: number; streak: number; site: string; link: string }) {
  const [url, setUrl] = useState(""), [file, setFile] = useState<File | null>(null), [bad, setBad] = useState("");
  const make = async () => { try { const b = await draw(f); setFile(new File([b], "racklane-club.png", { type: "image/png" })); setUrl(URL.createObjectURL(b)); } catch { setBad("The picture couldn't be made on this phone."); } };
  const close = () => { setTimeout(() => URL.revokeObjectURL(url), 1000); /* the closing sheet still shows it for a moment */ setUrl(""); setFile(null); };
  const can = file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] });
  return <section className="card club-share"><h2>Show your friends</h2><p className="note">A picture for WhatsApp status and Instagram. It shows what one visit costs you, not your full fee.</p><button className="btn main" onClick={make}>Make my card</button><ErrorText>{bad}</ErrorText>
    {url && <Sheet title="Your card" onClose={close}><img className="club-card" src={url} alt={`${f.name}: ${f.visits ? `one visit costs ${f.perVisit}` : "no visits yet"}, ${plural(f.visits, "visit")}, ${f.missed} missed`} />
      <div className="share-acts">{can && <button className="btn main" onClick={() => navigator.share({ files: [file], text: `What does your gym cost you? ${link}` }).catch(() => {})}>Share</button>}<a className={`btn ${can ? "soft" : "main"}`} style={{ gridColumn: "1 / -1" }} href={url} download="racklane-club.png">Save picture</a></div></Sheet>}</section>;
}
export function NewPassword({ token }: { token: string }) {
  const { run, pending, error } = useAct(), [done, setDone] = useState(false);
  if (done) return <><p className="alert good" role="status">Your new password is saved.</p><a className="btn main go" href="/club">Sign in</a></>;
  return <form noValidate onSubmit={(e) => { e.preventDefault(); const p = String(new FormData(e.currentTarget).get("password") ?? ""); run(() => act.newPassword(token, p), () => setDone(true)); }}><Field label="New password" name="password" type="password" autoComplete="new-password" /><ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending}>Save password</button></form>;
}
