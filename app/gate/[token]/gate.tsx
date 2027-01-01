"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type jsQRType from "jsqr";
import { Icon, type IconName } from "@/components/icons";
import { Plate } from "@/components/roll";
import { Mark, type Look } from "@/components/themed";
import { clock } from "@/lib/rules";
import { gateReady, scan, type GateResult } from "./actions";
type Shown = { kind: "good" | "warn" | "bad"; title: string; text: string; mark: string };
const DESK = "Please see the front desk";
const show = (r: GateResult | null): Shown => {
  if (!r) return { kind: "warn", title: "No internet", text: `${DESK} to check in.`, mark: "?" };
  const first = r.first ?? "", mark = r.mark ?? "?";
  return ({
    good: { kind: "good", title: `Welcome, ${first}`, text: "You're checked in. Have a good session.", mark }, warn: { kind: "warn", title: `Welcome, ${first}`, text: `You're checked in. ${DESK} when you have a minute.`, mark },
    repeat: { kind: "warn", title: `Hi ${first}`, text: `You already checked in at ${r.at}. If that wasn't you, please tell the front desk.`, mark }, bad: { kind: "bad", title: `Hi ${first}`, text: `${DESK} before you go in.`, mark },
    unknown: { kind: "bad", title: "QR not recognised", text: `${DESK} for help.`, mark: "?" }, club: { kind: "warn", title: `Hi ${first}`, text: "Not checked in. Add your gym pass in Racklane Club first, or see the front desk.", mark }, closed: { kind: "warn", title: "Check-in is off", text: `${DESK}.`, mark: "?" }
  } as Record<GateResult["outcome"], Shown>)[r.outcome];
};
const ICON: Record<Shown["kind"], IconName> = { good: "check", warn: "warn", bad: "cross" };
export function Gate({ token, look, open }: { token: string; look: Look; open: boolean }) {
  const [result, setResult] = useState<Shown | null>(null), [note, setNote] = useState("Scan with this device's camera, or plug in a USB scanner."), [on, setOn] = useState(false), [busy, setBusy] = useState(false), [time, setTime] = useState(""), [front, setFront] = useState(true);
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), audio = useRef<AudioContext | null>(null), seen = useRef({ code: "", at: 0, shown: 0, busy: false }), hide = useRef<ReturnType<typeof setTimeout>>(undefined);
  // One high note for yes, two middle notes for see the desk, one low note for stop.
  const beep = (kind: Shown["kind"]) => { try { const a = (audio.current ??= new AudioContext()); a.resume(); ({ good: [880], warn: [600, 600], bad: [220] })[kind].forEach((hz, i) => { const tone = a.createOscillator(), vol = a.createGain(), at = a.currentTime + i * 0.2, long = kind === "bad" ? 0.45 : 0.14; tone.frequency.value = hz; vol.gain.setValueAtTime(0.2, at); vol.gain.exponentialRampToValueAtTime(0.001, at + long); tone.connect(vol).connect(a.destination); tone.start(at); tone.stop(at + long); }); } catch {} };
  const read = useCallback(async (code: string) => {
    const s = seen.current, now = Date.now();
    if (code === s.code && now - s.at < 3000) { s.at = now; return; } // the same phone is still in view
    if (s.busy || now - s.shown < 1200) return;
    s.busy = true; s.code = code; s.at = now;
    let r: GateResult | null = null;
    try { r = await Promise.race([scan(token, code), new Promise<null>((done) => setTimeout(() => done(null), 8000))]); } catch {}
    s.busy = false; s.at = s.shown = Date.now(); if (!r) s.code = "";
    const next = show(r); setResult(next); beep(next.kind); clearTimeout(hide.current); hide.current = setTimeout(() => setResult(null), 4000);
  }, [token]);
  const stop = useCallback((message: string) => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setOn(false); setBusy(false); setNote(message); }, []);
  async function start(useFront = front) {
    if (!navigator.mediaDevices) return setNote("The browser only allows the camera on a secure (https) address.");
    setBusy(true); setNote("Waiting for the camera. Choose Allow if the browser asks.");
    try {
      const { default: jsQR } = (await import("jsqr")) as unknown as { default: typeof jsQRType };
      stream.current?.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: useFront ? "user" : "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }), v = video.current!;
      stream.current = s; v.srcObject = s; s.getVideoTracks()[0].onended = () => stop("The camera stopped. Start it again to keep scanning.");
      await v.play(); setOn(true); setBusy(false); void gateReady(token).catch(() => {}); navigator.wakeLock?.request("screen").catch(() => {});
      const c = document.createElement("canvas"), pen = c.getContext("2d", { willReadFrequently: true })!;
      // Pictures are read on this device. They are never saved or sent.
      const look = () => { if (stream.current !== s) return; if (v.readyState >= 2 && v.videoWidth) { const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k; pen.drawImage(v, 0, 0, c.width, c.height); const hit = jsQR(pen.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "dontInvert" }); if (hit?.data) void read(hit.data); } setTimeout(look, 120); };
      look();
    } catch (e) { stop(({ NotAllowedError: "The camera is blocked. Allow it from the browser's address bar, then try again.", NotFoundError: "No camera was found on this device.", NotReadableError: "Another app is using the camera. Close it, then try again." } as Record<string, string>)[(e as Error).name] ?? "The camera couldn't start. Try again."); }
  }
  useEffect(() => {
    const tick = () => setTime(clock(new Date())); tick(); const timer = setInterval(tick, 10000);
    // USB scanners type the code very quickly and then press Enter.
    let typed = "", at = 0;
    const key = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (Date.now() - at > 300) typed = ""; if (e.key === "Enter" && typed.length >= 6) { e.preventDefault(); void read(typed); typed = ""; } else if (/^[a-z0-9]$/i.test(e.key)) { typed += e.key; at = Date.now(); } };
    const back = () => { if (document.visibilityState === "visible" && stream.current) navigator.wakeLock?.request("screen").catch(() => {}); };
    document.addEventListener("keydown", key); document.addEventListener("visibilitychange", back);
    return () => { clearInterval(timer); clearTimeout(hide.current); document.removeEventListener("keydown", key); document.removeEventListener("visibilitychange", back); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  }, [read]);
  return <main className="gate"><div className="ask"><Plate /><div className="top"><Mark look={look} /><p className="gym-name">{look.name}</p></div><h1>{open ? "Show your QR" : "Check-in is off"}</h1><p className="lead">{open ? "Hold your phone in front of the camera. No phone? The front desk can check you in." : DESK}</p><p className="time num">{time}</p></div>
    <div className={`eye ${front ? "" : "rear"}`} hidden={!open}>{on && <i className="aim" aria-hidden="true" />}<video ref={video} playsInline muted hidden={!on} />{!on && <div className="start"><Icon name="scan" /><button className="btn main" disabled={busy} onClick={() => start()}>Start camera</button><p role="status">{note}</p></div>}{on && <button className="btn soft flip" onClick={() => { setFront(!front); void start(!front); }}>Switch camera</button>}</div>
    <div role="status" className={`result ${result ? `show ${result.kind}` : ""}`}>{result && <><div className="face" aria-hidden="true">{result.mark}<Icon name={ICON[result.kind]} /></div><div><p className="title">{result.title}</p><p className="say">{result.text}</p></div></>}</div></main>;
}
