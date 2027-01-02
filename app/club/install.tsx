"use client";
import { useEffect, useState } from "react";
import { CopyButton, Sheet, toast } from "@/components/ui";

type Ask = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global { interface Window { clubInstall?: Ask } }
// Chrome offers to install before the page's own code is ready, so this tiny piece catches the offer and keeps it.
export const CATCH = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.clubInstall=e;dispatchEvent(new Event("club-install"))})`;
export const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const LATER = "club-install-later", WEEK = 7 * 864e5;
const laterUntil = () => { try { return Number(localStorage.getItem(LATER)) || 0; } catch { return 0; } };

// What this phone needs: one tap, or the steps for its own browser. Pages opened inside Instagram or Facebook can't be added at all.
type How = "app" | "iphone" | "inside" | "android" | "other";
function howTo(): How {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (/Instagram|FBAN|FBAV|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua))) return "inside";
  return ios ? "iphone" : /Android/.test(ua) ? "android" : "other";
}
export function Install({ link, always = false }: { link: string; always?: boolean }) {
  const [how, setHow] = useState<"" | How>(""), [open, setOpen] = useState(false);
  useEffect(() => {
    if (installed() || (!always && laterUntil() > Date.now())) return;
    const look = () => setHow(window.clubInstall ? "app" : howTo()), done = () => { window.clubInstall = undefined; setHow(""); setOpen(false); toast("Added. Open Racklane from your home screen."); };
    look(); addEventListener("club-install", look); addEventListener("appinstalled", done);
    return () => { removeEventListener("club-install", look); removeEventListener("appinstalled", done); };
  }, [always]);
  async function add() {
    const ask = window.clubInstall; if (how !== "app" || !ask) return setOpen(true);
    window.clubInstall = undefined; // Chrome lets each offer be used once
    await ask.prompt(); if ((await ask.userChoice).outcome !== "accepted") setHow(howTo());
  }
  if (!how || how === "other") return null;
  return <section className="card club-install"><img src="/club-192.png" alt="" width={52} height={52} /><div><h2>Get the Club app</h2><p className="note">Free. It opens from your home screen and can remind you to go.</p></div>
    <p className="install-acts"><button className="btn main" onClick={add}>{how === "app" ? "Add to Home Screen" : "Show me how"}</button>{!always && <button className="btn soft" onClick={() => { try { localStorage.setItem(LATER, String(Date.now() + WEEK)); } catch {} setHow(""); }}>Later</button>}</p>
    {open && <Sheet title="Add to Home Screen" onClose={() => setOpen(false)}><ol className="install-steps">{how === "inside" ? <><li>This page is open inside another app. Copy the link below.</li><li>Open it in <b>Chrome</b>, or in <b>Safari</b> on an iPhone.</li><li>Tap <b>Add to Home Screen</b> there.</li></>
      : how === "iphone" ? <><li>Tap the <b>Share</b> button <svg className="ios-share" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.500M8 7l4-4 4 4M7 10.500H5v10h14v-10h-2" /></svg> in your browser. If you don&apos;t see it, tap <b>•••</b> first.</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>Racklane</b> from your home screen. Sign in if it asks.</li><li>Tap <b>Remind me</b> there.</li></>
      : <><li>Tap the <b>⋮</b> menu of your browser.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Open <b>Racklane</b> from your home screen.</li></>}</ol>{how === "inside" ? <CopyButton text={link}>Copy the link</CopyButton> : <button className="btn main go" onClick={() => setOpen(false)}>Got it</button>}</Sheet>}</section>;
}
