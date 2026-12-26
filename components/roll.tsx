import type { CSSProperties } from "react";
const DIGITS = "0123456789".split("");
// A number whose digits roll into place, and roll again when the number changes.
export function Roll({ text }: { text: string }) {
  const parts = [...text];
  return <span className="roll" style={{ "--len": parts.length } as CSSProperties}><span className="sr">{text}</span><span aria-hidden="true">{parts.map((c, i) => /\d/.test(c)
    ? <i key={parts.length - i}><u>{c}</u><b style={{ "--d": c, "--n": i } as CSSProperties}>{DIGITS.map((d) => <s key={d}>{d}</s>)}</b></i>
    : <em key={parts.length - i}>{c}</em>)}</span></span>;
}
// The ring around a member is a full plate on the day they pay, and drains as their plan runs out.
export const Ring = ({ text, left, tone = "good", big }: { text: string; left: number; tone?: string; big?: boolean }) =>
  <span className={`ring ${tone} ${big ? "big" : ""}`} aria-hidden="true" style={{ "--p": Math.max(0, Math.min(1, left)) } as CSSProperties}><span>{text}</span></span>;
// The plate from the front of the website, as quiet lines behind a gym's own colour.
export const Plate = () => <svg className="plate" viewBox="0 0 200 200" aria-hidden="true">{[96, 88, 66, 60, 34, 14].map((r) => <circle key={r} cx="100" cy="100" r={r} />)}{[0, 120, 240].map((a) => <path key={a} d="M82 32a72 72 0 0 1 36 0l-5 18a54 54 0 0 0-26 0z" transform={`rotate(${a} 100 100)`} />)}</svg>;
