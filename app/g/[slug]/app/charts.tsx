"use client";
import { useId, useState } from "react";
import { rupees } from "@/lib/rules";
// Money collected so far, added up day by day, with last month as a dashed line.
export function MonthChart({ now, before, today, names }: { now: number[]; before: number[]; today: number; names: [string, string] }) {
  const [at, setAt] = useState<number | null>(null), fade = useId(), W = 640, H = 220, L = 52, B = 26, T = 12, R = 12;
  const add = (l: number[]) => { let t = 0; return l.map((n) => (t += n)); }, a = add(now.slice(0, today)), b = add(before), days = Math.max(now.length, before.length);
  const top = Math.max(1000, a.at(-1) ?? 0, b.at(-1) ?? 0), unit = 10 ** Math.floor(Math.log10(top / 2)), step = [1, 2, 5, 10].map((m) => m * unit).find((s) => top / s <= 3)!, max = Math.ceil(top / step) * step;
  const x = (i: number) => L + (i / (days - 1)) * (W - L - R), y = (n: number) => T + (1 - n / max) * (H - T - B), path = (l: number[]) => l.map((n, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join("");
  const short = (n: number) => n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : `₹${n}`, i = at ?? today - 1;
  return <><div className="legend num" role="status"><span><i className="key" />{names[0]}, day {i + 1}: <b>{i < a.length ? rupees(a[i]) : "not yet"}</b></span><span><i className="key dash" />{names[1]}: <b>{rupees(b[Math.min(i, b.length - 1)] ?? 0)}</b></span></div>
    <div className="chart"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${names[0]} so far ${rupees(a.at(-1) ?? 0)}. ${names[1]} by the same day ${rupees(b[Math.min(today, b.length) - 1] ?? 0)}.`}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(days - 1, Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (days - 1))))); }} onPointerLeave={() => setAt(null)}>
      {Array.from({ length: Math.round(max / step) + 1 }, (_, k) => <line key={k} className="gridline" x1={L} x2={W - R} y1={y(k * step)} y2={y(k * step)} vectorEffect="non-scaling-stroke" />)}
      <defs><linearGradient id={fade} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent-text)" stopOpacity=".26" /><stop offset="1" stopColor="var(--accent-text)" stopOpacity="0" /></linearGradient></defs><path className="before" d={path(b)} vectorEffect="non-scaling-stroke" /><g className="draw">{a.length > 1 && <path className="area" d={`${path(a)}L${x(a.length - 1).toFixed(1)} ${H - B}L${x(0)} ${H - B}Z`} fill={`url(#${fade})`} />}<path className="now" d={path(a)} vectorEffect="non-scaling-stroke" /></g>{at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={T} y2={H - B} vectorEffect="non-scaling-stroke" />}</svg>
      <i className="here" aria-hidden="true" style={{ left: `${(x(Math.min(i, a.length - 1)) / W) * 100}%`, top: `${(y(a[Math.min(i, a.length - 1)] ?? 0) / H) * 100}%` }} />
      {Array.from({ length: Math.round(max / step) + 1 }, (_, k) => <span key={k} className="ylab num" style={{ top: `${(y(k * step) / H) * 100}%` }}>{short(k * step)}</span>)}
      {[0, 9, 19, days - 1].map((d) => <span key={d} className="xlab num" style={{ left: `${(x(d) / W) * 100}%` }}>{d + 1}</span>)}</div></>;
}
