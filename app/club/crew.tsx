"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CopyButton, ErrorText, Field, Sheet, toast, useAct } from "@/components/ui";
import { WEEK, weekday } from "@/lib/club-rules";
import type { Crew, Mate } from "@/lib/crew";
import { clockText, minuteText, plural, waLink } from "@/lib/rules";
import * as act from "./actions";
import { installed } from "./install";

const NOW: Record<Mate["now"], string> = { went: "Went today", today: "Not yet today", rest: "Rest day", cut: "Missed", next: "Plan not started", old: "Plan not started", out: "No plan running", none: "No plan added yet", won: "Rest day, moved anyway" };
const DAY: Record<Mate["now"], string> = { went: "went", today: "not yet", rest: "rest day", cut: "missed", next: "to come", old: "before the Club", out: "no plan", none: "no plan", won: "rest day, moved" };
const ORDER = [1, 2, 3, 4, 5, 6, 0];
export function CrewCard({ crew, site, day, minute }: { crew: Crew | null; site: string; day: string; minute: number }) {
  // Friends change things while this page sits in the background, so it looks again when it's opened.
  const router = useRouter(); useEffect(() => { const look = () => { if (!document.hidden) router.refresh(); }; document.addEventListener("visibilitychange", look); return () => document.removeEventListener("visibilitychange", look); }, [router]);
  const [open, setOpen] = useState<"" | "start" | "leave" | Mate>(""), [edit, setEdit] = useState(false), a = useAct(), close = () => { a.setError(""); setOpen(""); };
  if (!crew) return <section className="card club-crew"><h2>Go with your friends</h2><p className="note">Start a crew of up to 8. You all see who went today and who missed. Nobody sees anyone&apos;s fee.</p><button className="btn main" onClick={() => setOpen("start")}>Start a crew</button>
    {open === "start" && <Sheet title="Start a crew" onClose={close}><form noValidate onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("crew") ?? ""); a.run(() => act.startCrew(v), () => { close(); toast("Crew started. Now invite your friends."); }); }}><Field label="Crew name" name="crew" maxLength={30} autoComplete="off" placeholder="Morning batch" data-first /><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending}>{a.pending ? "Starting…" : "Start"}</button></form></Sheet>}</section>;
  const link = `${site}/club?via=${crew.code}`, done = crew.mates.filter((m) => m.now === "went").length, full = crew.mates.length >= 8;
  return <section className="card club-crew num"><h2>{crew.name}</h2><p className="note">{crew.mates.length < 2 ? "It's only you so far. Invite someone you train with." : `${done} of ${crew.mates.length} went today. This week: ${plural(crew.went, "visit")}, ${crew.missed} missed.`}</p>
    {crew.mates.length > 1 && <GoingAt crew={crew} day={day} minute={minute} />}
    {crew.last.length > 0 && [1, 2].includes(weekday(day)) && <div className="crew-last"><h3>Last week&apos;s promises</h3>{crew.last.map((l, i) => <p key={i} className={l.done >= l.target ? "kept" : ""}><span>{l.name}{l.me && " (you)"}</span><span>{l.done} of {l.target}{l.done >= l.target && ", kept"}</span></p>)}</div>}
    <ul>{crew.mates.map((m) => <li key={m.id}><div className="mate"><strong>{m.name}{m.me && " (you)"}</strong><span className={m.away ? "away" : m.now}>{m.away ? `Missed ${m.away.missed} in a row` : NOW[m.now]}{!m.away && m.streak > 1 && `, ${m.streak} in a row`}</span></div>
      <ol className="week">{m.week.map((s, i) => <li key={i} className={s}><span className="sr">{WEEK[ORDER[i]]}: {DAY[s]}</span><i aria-hidden="true">{s === "went" || s === "won" ? "✓" : s === "cut" ? "✕" : WEEK[ORDER[i]][0]}</i></li>)}</ol>
      {m.promise > 0 && <p className={`mate-promise ${m.went >= m.promise ? "kept" : ""}`}>{m.went >= m.promise ? `Kept the promise: ${m.went} of ${m.promise}` : `Promised ${plural(m.promise, "day")}: ${m.went} done`}</p>}
      {!m.me && <MateActs m={m} me={crew.mates.find((x) => x.me)!} day={day} lead={crew.mates.find((x) => x.id === m.going?.withId)} />}
      {edit && crew.lead && !m.me && <button className="linklike" onClick={() => setOpen(m)}>Remove {m.name}</button>}</li>)}</ul>
    {full ? <p className="note">Your crew is full.</p> : <div className="crew-acts"><a className="btn main" href={waLink("", `Join my gym crew "${crew.name}" on Racklane Club. We see who goes and who misses. It's free: ${link}`)} target="_blank" rel="noreferrer">Invite on WhatsApp</a><CopyButton text={link}>Copy invite link</CopyButton></div>}
    <p className="crew-foot">{crew.lead && crew.mates.length > 1 && <button className="linklike" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "Done" : "Remove someone"}</button>}<button className="linklike" onClick={() => setOpen("leave")}>Leave this crew</button></p>
    {open === "leave" && <Sheet title={`Leave ${crew.name}?`} onClose={close}><p>{crew.mates.length < 2 ? "You're the only one here, so the crew is deleted." : "They won't see your days any more, and you won't see theirs."}</p><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending} onClick={() => a.run(act.leaveCrew, () => { close(); toast("You left the crew"); })}>Leave</button></Sheet>}
    {typeof open === "object" && <Sheet title={`Remove ${open.name}?`} onClose={close}><p>{open.name} won&apos;t see the crew any more. The old invite link stops working, so send the new one to anyone you still want to invite.</p><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending} onClick={() => a.run(() => act.removeMate(open.id), () => { close(); toast("Removed"); })}>Remove</button></Sheet>}</section>;
}
const whenText = (g: { day: string; at: number }, day: string) => `${g.day === day ? "" : "tomorrow "}at ${minuteText(g.at)}`;
function MateActs({ m, me, day, lead }: { m: Mate; me: Mate; day: string; lead?: Mate }) {
  const a = useAct(), g = m.going, same = g && me.going?.day === g.day && me.going.at === g.at, together = same && (me.going!.withId === m.id || g.withId === me.id || (g.withId && g.withId === me.going!.withId));
  const canJoin = g && !g.past && !lead?.going && !together && !(g.day === day && me.now === "went");
  if (!g && !m.push) return null;
  return <div className="mate-acts">{g && <p>{g.past ? `Said ${minuteText(g.at)}, not there yet` : `Going ${whenText(g, day)}${together ? ", with you" : lead ? `, with ${lead.name}` : ""}`}</p>}
    {canJoin && <button className="btn main" disabled={a.pending} onClick={() => a.run(() => act.joinGoing(m.id), () => toast(`You're going with ${m.name}`))}>I&apos;m in</button>}
    {m.push === "can" && <button className={`btn ${m.away ? "main" : "soft"}`} disabled={a.pending} onClick={() => a.run(() => act.pushMate(m.id), (told) => toast(told ? `${m.name}'s phone just got your push` : `${m.name} will see it in the Club`))}>Push {m.name}</button>}{m.push === "worked" && <p className="worked">{m.name} went after your push</p>}{m.push === "done" && <p>You pushed {m.name} today</p>}<ErrorText>{a.error}</ErrorText></div>;
}
function GoingAt({ crew, day, minute }: { crew: Crew; day: string; minute: number }) {
  const me = crew.mates.find((m) => m.me)!, g = me.going && !me.going.past ? me.going : null, a = useAct(), [open, setOpen] = useState(false);
  const all = Array.from({ length: 37 }, (_, i) => 300 + i * 30), left = all.filter((t) => t >= minute), todayOk = me.now !== "went" && left.length > 0;
  const [when, setWhen] = useState<"today" | "tomorrow">("today"), [at, setAt] = useState(0), times = when === "today" ? left : all, chosen = times.includes(at) ? at : when === "today" ? left.find((t) => t >= minute + 30) ?? left[0] : 360;
  const show = () => { a.setError(""); setWhen(todayOk && (!g || g.day === day) ? "today" : "tomorrow"); setAt(g?.at ?? 0); setOpen(true); };
  const others = crew.mates.filter((m) => !m.me && g && m.going && m.going.day === g.day && m.going.at === g.at && (m.going.withId === me.id || g.withId === m.id || (g.withId && m.going.withId === g.withId))).map((m) => m.name);
  return <div className="crew-going">{g ? <><p><b>You&apos;re going {whenText(g, day)}</b>{others.length > 0 && <span>With {others.join(", ")}</span>}</p><div><button className="btn soft" onClick={show}>Change time</button><button className="btn soft" disabled={a.pending} onClick={() => a.run(act.notGoing, () => toast("Your crew can see you're not going"))}>Not going</button></div></> : <button className="btn soft" onClick={show}>Tell them when you&apos;re going</button>}{!open && <ErrorText>{a.error}</ErrorText>}
    {open && <Sheet title="When are you going?" onClose={() => setOpen(false)}><form noValidate onSubmit={(e) => { e.preventDefault(); a.run(() => act.setGoing(when, chosen), () => { setOpen(false); toast("Your crew can see it now"); }); }}><div className="picks" role="group" aria-label="Which day?">{todayOk && <button type="button" aria-pressed={when === "today"} onClick={() => setWhen("today")}>Today</button>}<button type="button" aria-pressed={when === "tomorrow"} onClick={() => setWhen("tomorrow")}>Tomorrow</button></div>
      <label className="field" htmlFor="going-at">What time?</label><select id="going-at" className="text" value={chosen} onChange={(e) => setAt(Number(e.target.value))}>{times.map((t) => <option key={t} value={t}>{minuteText(t)}</option>)}</select><ErrorText>{a.error}</ErrorText><button className="btn main go" disabled={a.pending}>{a.pending ? "Saving…" : "Tell my crew"}</button></form></Sheet>}</div>;
}
export function CrewInvite({ from, crew, mine }: { from: string; crew: { name: string; code: string; people: number }; mine: string }) {
  const a = useAct(), router = useRouter();
  return <section className="card club-asks"><h2>{from} invited you to {crew.name}</h2><p className="note num">{mine ? `You're in ${mine} now. Leave it first if you want to join this one.` : `${plural(crew.people, "person", "people")} in it. They'll see your first name, the days you went or missed, your row of days, your weekly promise, and when you say you're going. They're told if you miss 3 gym days in a row. Never your fee.`}</p>{!mine && <button className="btn main" disabled={a.pending} onClick={() => a.run(() => act.joinCrew(crew.code), () => { toast(`You're in ${crew.name}`); router.replace("/club?tab=crew"); })}>{a.pending ? "Joining…" : "Join the crew"}</button>}<ErrorText>{a.error}</ErrorText></section>;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 5), bytes = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const at = (h: number) => clockText(`${String(h).padStart(2, "0")}:00`);
const current = async () => (await navigator.serviceWorker.getRegistration("/club"))?.pushManager.getSubscription();
export function Reminder({ appKey }: { appKey: string }) {
  const [state, setState] = useState<"" | "none" | "iphone" | "off" | "on">(""), [hour, setHour] = useState(18), [busy, setBusy] = useState(false), a = useAct();
  useEffect(() => { (async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(/iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "none");
    const s = await current(), r = s ? await act.reminderAt(s.endpoint) : null;
    if (r?.ok && r.data !== null) { setHour(r.data); setState("on"); } else setState("off");
  })().catch(() => setState("none")); }, []);
  async function start() {
    setBusy(true); a.setError("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return a.setError("Notifications are blocked for this site. Allow them in your browser's settings, then try again.");
      await (await current())?.unsubscribe(); // a fresh address, in case the old one stopped working
      const r = await navigator.serviceWorker.register("/club-alerts.js", { scope: "/club" });
      for (let i = 0; !r.active && i < 100; i++) await new Promise((ok) => setTimeout(ok, 100));
      const s = await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(appKey) }), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 60_000))]);
      a.run(() => act.remindMe(s.endpoint, hour, true), () => { setState("on"); toast(`Reminder set for ${at(hour)}`); });
    } catch { a.setError("This browser couldn't turn reminders on. Check the internet, or try Chrome."); } finally { setBusy(false); }
  }
  const change = (h: number) => { const old = hour; setHour(h); if (state === "on") a.run(async () => { const s = await current(), r = s ? await act.remindMe(s.endpoint, h, false) : { ok: false as const, error: "Turn the reminder off and on again." }; if (!r.ok) setHour(old); return r; }, () => toast(`Reminder moved to ${at(h)}`)); };
  const stop = () => a.run(async () => { const s = await current(), r = s ? await act.remindOff(s.endpoint) : { ok: true as const, data: undefined }; if (r.ok) await s?.unsubscribe(); return r; }, () => { setState("off"); toast("Reminder is off on this phone"); });
  if (!state || state === "iphone") return null; // on an iPhone the "Get the Club app" card comes first
  const can = state === "on" || state === "off";
  return <section className={`card club-remind ${state}`}><h2>{state === "on" ? `Reminder at ${at(hour)}` : state === "off" && installed() ? "Turn on notifications" : "Get a reminder on your phone"}</h2><p className="note">{state === "none" ? "This browser can't show reminders. Open the Club in Chrome." : "One message on a gym day, only if you haven't gone yet. Your crew can reach you too: a push, or when someone is going."}</p>
    {can && <div className="remind-acts"><label className="sr" htmlFor="remind-hour">What time?</label><select id="remind-hour" className="text" value={hour} disabled={a.pending || busy} onChange={(e) => change(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{at(h)}</option>)}</select>{state === "on" ? <button className="btn soft" disabled={a.pending} onClick={stop}>Turn off</button> : <button className="btn main" disabled={a.pending || busy} onClick={start}>{busy || a.pending ? "Turning on…" : "Remind me"}</button>}</div>}{busy && <p className="note" role="status" style={{ marginTop: 8 }}>The first time can take up to a minute.</p>}<ErrorText>{a.error}</ErrorText></section>;
}
