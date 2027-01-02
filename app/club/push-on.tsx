"use client";
import { useEffect, useState } from "react";
import { ErrorText, toast, useAct } from "@/components/ui";
import { MOVES, type MoveKind } from "@/lib/club-rules";
import type { PromiseCard } from "@/lib/promise";
import { plural } from "@/lib/rules";
import * as act from "./actions";

const MORE: Record<MoveKind, string> = { walk: "Anywhere outside", run: "Easy pace, go far", room: "Squats, push-ups, planks" };
// A rest day with money cut: move for a while, and one missed day's money returns. The server keeps the time, so the phone can be locked.
export function WinBack({ worth, running, won }: { worth: string; running: { kind: MoveKind; left: number } | null; won: boolean }) {
  const a = useAct(), [left, setLeft] = useState(running?.left ?? 0);
  useEffect(() => { if (!running) return; const end = Date.now() + running.left * 1000, tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))); tick(); const t = setInterval(tick, 1000); return () => clearInterval(t); }, [running]);
  if (won) return <section className="card club-win done"><h2>{worth} is yours again</h2><p className="note">You moved on your rest day, so one missed day came back.</p></section>;
  if (running) { const m = MOVES[running.kind]; return <section className="card club-win"><h2>{left ? `${m.name}: keep going` : "Time's up. Well done!"}</h2><p className="win-clock num" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p><p className="note">{left ? "You can lock your phone. Come back when it reaches 0." : `Tap to get ${worth} back.`}</p>
    <button className="btn main go" disabled={left > 0 || a.pending} onClick={() => a.run(act.finishMove, () => toast(`${worth} is back`))}>I finished</button><button className="linklike" disabled={a.pending} onClick={() => a.run(act.stopMove)}>Stop</button><ErrorText>{a.error}</ErrorText></section>; }
  return <section className="card club-win"><h2>Win back {worth}</h2><p className="note">Gym closed today? Move anyway, and one missed day&apos;s money comes back.</p><div className="win-picks">{(Object.keys(MOVES) as MoveKind[]).map((k) => <button key={k} disabled={a.pending} onClick={() => a.run(() => act.startMove(k), () => toast("Started. Go!"))}><b>{MOVES[k].name}</b><span className="num">{MOVES[k].minutes} min</span><small>{MORE[k]}</small></button>)}</div><ErrorText>{a.error}</ErrorText></section>;
}
export function Promises({ cards, crew }: { cards: PromiseCard[]; crew: boolean }) { return <>{cards.map((c) => <Promised key={c.which} c={c} crew={crew} />)}</>; }
function Promised({ c, crew }: { c: PromiseCard; crew: boolean }) {
  const a = useAct(), [edit, setEdit] = useState(false), week = c.which === "this" ? "this week" : "next week", kept = c.target > 0 && c.done >= c.target, picking = !c.target || edit, left = c.target - c.done;
  const choose = (n: number) => a.run(() => act.promise(c.which, n), () => { setEdit(false); toast(crew ? "Promised. Your crew can see it." : "Promised"); });
  return <section className={`card club-promise num ${kept ? "kept" : ""}`}><h2>{!c.target ? `How many days will you go ${week}?` : kept ? "You kept your promise" : c.which === "next" ? `Next week: ${plural(c.target, "day")} promised` : `You promised ${plural(c.target, "day")}`}</h2>
    {c.target > 0 && c.which === "this" && <><ol className="promise-dots" aria-hidden="true">{Array.from({ length: Math.max(c.target, c.done) }, (_, i) => <li key={i} className={i < c.done ? "on" : ""}>{i < c.done ? "✓" : i + 1}</li>)}</ol><p className="note">{c.done} of {c.target} done.{!kept && (left > c.most - c.done ? " Go as many days as you still can." : ` ${left} more to go.`)}</p></>}
    {!c.target && <p className="note">{crew ? "Your crew sees your promise." : "Only gym visits count."} You can raise it later, but not lower it.</p>}
    {picking ? <div className="picks promise-picks" role="group" aria-label="Days">{Array.from({ length: c.most - c.least + 1 }, (_, i) => c.least + i).map((n) => <button type="button" key={n} aria-pressed={n === c.target} disabled={a.pending} onClick={() => choose(n)}>{n}</button>)}</div> : c.most > c.least && <button className="linklike" onClick={() => setEdit(true)}>Change it</button>}<ErrorText>{a.error}</ErrorText></section>;
}
