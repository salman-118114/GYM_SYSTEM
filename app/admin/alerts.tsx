"use client";
import { useEffect, useState } from "react";
import { ErrorText, toast, useAct } from "@/components/ui";
import * as act from "./actions";
const bytes = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export function AdminAlerts({ appKey }: { appKey: string }) {
  const [state, setState] = useState<"" | "none" | "off" | "on">(""), [endpoint, setEndpoint] = useState(""), [busy, setBusy] = useState(false), a = useAct();
  useEffect(() => { (async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("none");
    const s = await (await navigator.serviceWorker.getRegistration("/admin"))?.pushManager.getSubscription();
    // Saved again on each visit, in case the server lost it.
    if (s) { setEndpoint(s.endpoint); setState("on"); act.alertsOn(s.endpoint); } else setState("off");
  })().catch(() => setState("none")); }, []);
  async function start() {
    setBusy(true); a.setError("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return a.setError("Alerts are blocked in this browser. Allow notifications for this site, then try again.");
      const r = await navigator.serviceWorker.register("/admin-alerts.js", { scope: "/admin" });
      while (!r.active) await new Promise((ok) => setTimeout(ok, 100));
      const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(appKey) });
      a.run(() => act.alertsOn(s.endpoint, true), () => { setEndpoint(s.endpoint); setState("on"); toast("Alerts are on"); });
    } catch { a.setError("This browser couldn't turn alerts on. Try Chrome."); } finally { setBusy(false); }
  }
  async function stop() { const s = await (await navigator.serviceWorker.getRegistration("/admin"))?.pushManager.getSubscription(); await s?.unsubscribe(); a.run(() => act.alertsOff(endpoint), () => { setState("off"); toast("Alerts are off on this device"); }); }
  if (!state) return null;
  return <div className="alerts-box"><p><b>{state === "on" ? "Alerts are on for this device" : "Get an alert for every new request"}</b><span className="note">{state === "on" ? "You'll get one even when this page is closed." : state === "none" ? "This browser can't show alerts. On an iPhone, open this page in Safari, choose Share, then Add to Home Screen, and open it from there." : "Turn this on once on your phone, and once on your computer."}</span></p>
    {state === "off" && <button className="btn main" disabled={busy || a.pending} onClick={start}>{busy ? "Turning on…" : "Turn on alerts"}</button>}{state === "on" && <div className="admin-acts" style={{ marginTop: 0 }}><button className="btn soft" disabled={a.pending} onClick={() => a.run(() => act.alertsTest(endpoint), () => toast("Test alert sent"))}>Send a test</button><button className="btn soft" disabled={a.pending} onClick={stop}>Turn off</button></div>}<ErrorText>{a.error}</ErrorText></div>;
}
