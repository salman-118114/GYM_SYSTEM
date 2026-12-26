"use client";
import { Children, useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { rupees, wholeNumber } from "@/lib/rules";
import type { Result } from "@/lib/session";
import { Icon } from "./icons";

export const toast = (text: string) => window.dispatchEvent(new CustomEvent("app-toast", { detail: text }));
export function Toaster() {
  const [text, setText] = useState(""), [on, setOn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => { setText((e as CustomEvent<string>).detail); setOn(true); clearTimeout(timer); timer = setTimeout(() => setOn(false), 3400); };
    window.addEventListener("app-toast", show);
    return () => { window.removeEventListener("app-toast", show); clearTimeout(timer); };
  }, []);
  return <div className={`toast ${on ? "show" : ""}`} role="status">{on && <Icon name="check" />}<span>{text}</span></div>;
}

// Runs a server action, and keeps what was typed when something goes wrong.
export function useAct() {
  const [pending, start] = useTransition(), [error, setError] = useState("");
  function run<T>(work: () => Promise<Result<T>>, done?: (data: T) => void) {
    setError("");
    start(async () => {
      try { const r = await work(); if (r.ok) done?.(r.data); else setError(r.error); }
      catch (e) { if ((e as { digest?: string })?.digest?.startsWith("NEXT_")) throw e; setError("No connection. Check the internet and try again."); }
    });
  }
  return { run, pending, error, setError };
}
export const useKey = () => { const [key, set] = useState(() => crypto.randomUUID() as string); return [key, () => set(crypto.randomUUID())] as const; };

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function Sheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), close = useRef(onClose), from = useRef<number | null>(null);
  useEffect(() => { close.current = onClose; });
  useLayoutEffect(() => {
    const el = ref.current!, shut = () => close.current();
    el.showModal(); (el.querySelector<HTMLElement>("[data-first]") ?? el).focus(); el.addEventListener("close", shut);
    return () => {
      el.removeEventListener("close", shut);
      // The real sheet goes at once, so nothing can be pressed twice. A still copy slides away in its place.
      const copy = el.cloneNode(true) as HTMLElement, home = el.closest(".themed");
      el.close(); if (calm() || !home) return;
      copy.classList.add("leaving"); copy.setAttribute("open", ""); copy.setAttribute("aria-hidden", "true"); copy.inert = true;
      copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      home.append(copy); setTimeout(() => copy.remove(), 300);
    };
  }, []);
  // Firefox ignores Escape inside a search box, so the key is handled here too.
  // On a phone the sheet can be pulled down to close it.
  const pull = (e: React.PointerEvent) => Math.max(0, e.clientY - (from.current ?? e.clientY));
  return <dialog ref={ref} tabIndex={-1} className={className} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    <header className="sheet-top" onPointerDown={(e) => { if (innerWidth < 640 && !(e.target as HTMLElement).closest("button")) { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); } }}
      onPointerMove={(e) => { if (from.current !== null) ref.current!.style.transform = `translateY(${pull(e)}px)`; }}
      onPointerUp={(e) => { const far = pull(e); from.current = null; if (far > 90) onClose(); else if (ref.current) ref.current.style.transform = ""; }} onPointerCancel={() => { from.current = null; ref.current!.style.transform = ""; }}>
      <h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="cross" /></button></header>
    <div className="sheet-in">{children}</div></dialog>;
}
// Measures the chosen item, so its highlight can glide there instead of jumping.
export function useGlide<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const box = ref.current; if (!box) return;
    const put = () => {
      const on = box.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"], [aria-current]');
      if (!on?.offsetWidth) { box.removeAttribute("data-glide"); return; }
      for (const [k, v] of [["--x", on.offsetLeft], ["--y", on.offsetTop], ["--w", on.offsetWidth], ["--h", on.offsetHeight]] as const) box.style.setProperty(k, v + "px");
      box.dataset.glide = "on";
    };
    put(); const watch = new ResizeObserver(put); watch.observe(box); return () => watch.disconnect();
  }, [key]);
  return ref;
}
// Shows one part of a long page at a time.
export function Tabs({ names, label, start = 0, className = "", param, children }: { names: string[]; label: string; start?: number; className?: string; param?: string[]; children: ReactNode }) {
  const [at, setAt] = useState(start), id = useId(), list = useGlide<HTMLDivElement>(at), panels = Children.toArray(children);
  // On a phone the strip is wider than the screen, so bring the open tab into view.
  useEffect(() => { const box = list.current, tab = box?.children[start] as HTMLElement | undefined; if (box && tab) box.scrollLeft = tab.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2; }, [list, start]);
  const go = (i: number) => { setAt(i); if (param) history.replaceState(null, "", `?part=${param[i]}`); };
  return <div className={`tabset ${className}`}><div className="seg" role="tablist" aria-label={label} ref={list} onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const i = (at + step + names.length) % names.length; go(i); document.getElementById(`${id}t${i}`)?.focus(); }}>
    {names.map((n, i) => <button type="button" key={n} role="tab" id={`${id}t${i}`} aria-controls={`${id}p${i}`} aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={(e) => { go(i); e.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }}>{n}</button>)}</div>
    {panels.map((p, i) => <div key={i} role="tabpanel" id={`${id}p${i}`} aria-labelledby={`${id}t${i}`} hidden={i !== at} className="panel">{p}</div>)}</div>;
}
export const ErrorText = ({ children, id }: { children?: ReactNode; id?: string }) => <p className="error" role="alert" id={id}>{children}</p>;

export function Field({ label, error, prefix, className = "text", ...input }: { label: string; error?: string; prefix?: string; "data-first"?: boolean } & React.ComponentProps<"input">) {
  const id = `f-${input.name}`;
  const box = <input {...input} id={id} className={className} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-e` : undefined} />;
  return <><label className="field" htmlFor={id}>{label}</label>{prefix ? <div className="phone"><span>{prefix}</span>{box}</div> : box}<ErrorText id={`${id}-e`}>{error}</ErrorText></>;
}
// Most payments are the full amount, so that is one tap. Anything else can still be typed.
export function Amount({ price, value, set, zero, label = "Amount received" }: { price?: number; value: string; set: (v: string) => void; zero?: boolean; label?: string }) {
  const typed = wholeNumber(value), half = Math.round((price ?? 0) / 2), picks: [string, number][] = price ? [[`Full ${rupees(price)}`, price], ...(price > 1 ? [[`Half ${rupees(half)}`, half] as [string, number]] : []), ...(zero ? [["Nothing yet", 0] as [string, number]] : [])] : [];
  return <div className="amount-in"><label className="field">{label} (₹)<span><i aria-hidden="true">₹</i><input className="num" inputMode="numeric" autoComplete="off" maxLength={10} value={value} onChange={(e) => set(e.target.value)} /></span></label>
    {picks.length > 0 && <div className="picks num" role="group" aria-label="Quick amounts">{picks.map(([n, v]) => <button type="button" key={n} aria-pressed={typed === v} onClick={() => set(String(v))}>{n}</button>)}</div>}</div>;
}
export function CopyButton({ text, children = "Copy link" }: { text: string; children?: ReactNode }) {
  return <button type="button" className="btn soft" onClick={async () => { try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Copying is blocked here. Press and hold the link instead."); } }}>{children}</button>;
}
