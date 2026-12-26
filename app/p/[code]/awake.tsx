"use client";
import { useEffect } from "react";
// Keeps the phone awake while the pass is open, where the browser allows it.
export function StayAwake() {
  useEffect(() => { const go = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {}); }; go(); document.addEventListener("visibilitychange", go); return () => document.removeEventListener("visibilitychange", go); }, []);
  return null;
}
