"use client";
import { useState } from "react";
import { Amount, ErrorText, Field, toast, useAct, useKey } from "@/components/ui";
import { EXPENSE_MODES, clean, rupees, wholeNumber } from "@/lib/rules";
import { addExpense } from "../actions";
export function ExpenseForm({ slug, types }: { slug: string; types: string[] }) {
  const blank = { type: "", amount: "", note: "", mode: "Cash" }, [f, setF] = useState(blank), [key, newKey] = useKey(), { run, pending, error, setError } = useAct();
  return <section className="card"><h2>Add an expense</h2><form noValidate onSubmit={(e) => { e.preventDefault(); const amount = wholeNumber(f.amount); if (!f.type) return setError("Choose what it was for."); if (!(amount > 0)) return setError("Enter a whole amount, ₹1 or more."); if (f.type === "Other" && clean(f.note).length < 3) return setError("Say what it was."); run(() => addExpense(slug, { key, ...f, amount }), () => { newKey(); setF(blank); toast(`${rupees(amount)} expense saved`); }); }}>
    <fieldset><legend>What was it for?</legend><div className="choices types">{[...types, "Other"].map((t) => <label key={t}><input type="radio" name="type" checked={f.type === t} onChange={() => { setF({ ...f, type: t }); setError(""); }} />{t}</label>)}</div></fieldset>
    <Amount label="Amount" value={f.amount} set={(v) => { setF({ ...f, amount: v }); setError(""); }} /><Field label="Note" name="note" maxLength={60} autoComplete="off" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
    <fieldset><legend>Paid by</legend><div className="choices four">{EXPENSE_MODES.map((m) => <label key={m}><input type="radio" name="mode" checked={f.mode === m} onChange={() => setF({ ...f, mode: m })} />{m}</label>)}</div></fieldset><p className="note" style={{ marginTop: 8 }}>Cash is taken out of the drawer count. Saved expenses can't be changed, so check the amount.</p><ErrorText>{error}</ErrorText><button className="btn main go" disabled={pending}>{wholeNumber(f.amount) > 0 ? `Save ${rupees(wholeNumber(f.amount))} expense` : "Save expense"}</button></form></section>;
}
