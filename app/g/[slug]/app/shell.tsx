"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { ErrorText, Sheet, toast, useAct, useGlide } from "@/components/ui";
import { plural } from "@/lib/rules";
import type { Can } from "@/lib/session";
import { bookDemo, clearPayProblem, clearAlert, clearScans } from "./actions";

type Item = [string, string, IconName, keyof Can];
const DAILY: [string, string, IconName][] = [["", "Today", "home"], ["/members", "Members", "people"], ["/checkin", "Check in", "scan"], ["/dues", "Dues", "rupee"], ["/enquiries", "Enquiries", "phone"]];
const TRAINING: [string, string, IconName] = ["/training", "Personal training", "weight"];
const MONEY: Item[] = [["/cash", "Cash closing", "cash", "pay"], ["/expenses", "Expenses", "receipt", "pay"], ["/reports", "Reports", "chart", "reports"], ["/settings", "Settings", "sliders", "owner"]];
const DOCK: [string, string, IconName][] = [["", "Today", "home"], ["/members", "Members", "people"], ["/dues", "Dues", "rupee"], ["/more", "More", "menu"]];
const UNDER_MORE = ["/checkin", "/enquiries", "/training", "/cash", "/expenses", "/reports", "/settings"];
export const openQuick = () => window.dispatchEvent(new Event("quick"));
const isOn = (at: string, url: string) => url === "" ? at === "" : at.startsWith(url) || (url === "/more" && UNDER_MORE.some((u) => at.startsWith(u)));
// The highlight moves as soon as someone taps, then the page follows. A slow connection gets a moving line.
function useAt(base: string) {
  const at = usePathname().slice(base.length), [to, setTo] = useState<{ from: string; url: string } | null>(null);
  useEffect(() => { if (!to) return; const t = setTimeout(() => setTo(null), 8000); return () => clearTimeout(t); }, [to]);
  useEffect(() => setTo(null), [at]);
  return [to?.from === at ? to.url : at, (url: string) => setTo({ from: at, url })] as const;
}
function Busy() { return useLinkStatus().pending ? <i className="busy" aria-hidden="true" /> : null; }
const links = (items: (Item | [string, string, IconName])[], base: string, at: string, go: (url: string) => void) => items.map(([url, name, icon]) => <Link key={url} href={base + url} onNavigate={() => go(url)} aria-current={isOn(at, url) ? "page" : undefined}><Icon name={icon} /><span>{name}</span><Busy /></Link>);

// On a computer everything sits one click away at the side.
export function Side({ base, can, training, gym, foot }: { base: string; can: Can; training: boolean; gym: ReactNode; foot: ReactNode }) {
  const [at, go] = useAt(base), box = useGlide<HTMLElement>(at + can.owner);
  return <aside className="side"><Link className="side-gym" href={base}>{gym}</Link>
    <button className="find-btn" onClick={openQuick}><Icon name="search" /><span>Find anyone</span><kbd>Ctrl K</kbd></button>
    <nav aria-label="Main" ref={box}>{links(training ? [...DAILY, TRAINING] : DAILY, base, at, go)}{(can.pay || can.reports) && <hr />}{links(MONEY.filter((i) => can[i[3]]), base, at, go)}</nav>
    <div className="side-end">{foot}</div></aside>;
}
// On a phone the middle button does the everyday jobs from any screen.
export function Dock({ base }: { base: string }) {
  const [at, go] = useAt(base), box = useGlide<HTMLElement>(at);
  return <nav className="dock" aria-label="Main" ref={box}>{links(DOCK.slice(0, 2), base, at, go)}<button onClick={openQuick} aria-label="Find anyone or add"><Icon name="plus" /></button>{links(DOCK.slice(2), base, at, go)}</nav>;
}
export function TrialBar({ slug, trial, paused, canWrite, daysLeft }: { slug: string; trial: boolean; paused: boolean; canWrite: boolean; daysLeft: number | null }) {
  const [open, setOpen] = useState(false), { run, pending, error } = useAct();
  if (!trial && !paused) return null;
  return <aside className={`trial ${canWrite ? "" : "over"}`} aria-label="Your plan">
    {trial && canWrite && <i className="week" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <b key={i} className={i < (daysLeft ?? 0) ? "on" : ""} />)}</i>}
    <span>{paused ? "This account is paused. You can still see and download your records." : canWrite ? <><b>{plural(daysLeft ?? 0, "day")} left</b> in your free trial</> : "Your free trial has ended. Your records are safe, and you can still see and download them."}</span>
    <button className="btn soft" onClick={() => setOpen(true)}>{paused ? "Contact us" : "Book a demo"}</button>
    {open && <Sheet title={paused ? "Contact us" : "Book your demo"} onClose={() => setOpen(false)}><form onSubmit={(e) => { e.preventDefault(); const note = String(new FormData(e.currentTarget).get("note")); run(() => bookDemo(slug, note), () => { setOpen(false); toast("Request sent. We'll call you."); }); }}>
      <p className="sub">We'll call you on your registered number to {paused ? "sort this out" : "show you around and start your plan"}.</p>
      <label className="field">When is a good time?<input className="text" name="note" maxLength={200} placeholder="Tomorrow after 2 pm" /></label><ErrorText>{error}</ErrorText>
      <div className="sheet-acts"><button type="button" className="btn soft" onClick={() => setOpen(false)}>Cancel</button><button className="btn main" disabled={pending}>Request a call</button></div></form></Sheet>}
  </aside>;
}
// Clears one member's alert once the owner has spoken to them.
export function ClearScans({ slug, id, name, upTo }: { slug: string; id: string; name: string; upTo: Date }) {
  const { run, pending, error } = useAct();
  return <><button className="btn soft" disabled={pending} aria-label={`Clear the alert for ${name}`} onClick={() => run(() => clearScans(slug, id, upTo), () => toast(`${name}'s alert is cleared`))}>Clear</button>{error && <ErrorText>{error}</ErrorText>}</>;
}
export function ClearAlert({ slug, id, name }: { slug: string; id: string; name: string }) {
  const { run, pending, error } = useAct();
  return <><button className="btn soft" disabled={pending} aria-label={`Clear the alert: ${name}`} onClick={() => run(() => clearAlert(slug, id), () => toast("Alert cleared"))}>Clear</button>{error && <ErrorText>{error}</ErrorText>}</>;
}
export function ClearProblem({ slug, id }: { slug: string; id: string }) {
  const { run, pending, error } = useAct();
  return <><button className="btn soft" disabled={pending} onClick={() => run(() => clearPayProblem(slug, id), () => toast("Marked as sorted"))}>Sorted</button>{error && <ErrorText>{error}</ErrorText>}</>;
}
// Keeps a screen up to date while it is open, such as after a scan at the gate.
export function KeepFresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) router.refresh(); };
    const timer = setInterval(go, seconds * 1000); document.addEventListener("visibilitychange", go);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", go); };
  }, [router, seconds]);
  return null;
}
