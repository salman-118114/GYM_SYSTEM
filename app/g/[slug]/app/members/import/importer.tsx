"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { ErrorText, Field, toast, useAct, useKey } from "@/components/ui";
import { csv, plural, rupees, wholeNumber } from "@/lib/rules";
import { readMembers } from "@/lib/sheet";
import { importMembers } from "../../actions";
import { Head } from "../../parts";
export function Importer({ base, slug, soon, plans, known }: { base: string; slug: string; soon: string; plans: string[]; known: string[] }) {
  const [text, setText] = useState(""), [key, newKey] = useKey(), [oneKey, newOneKey] = useKey(), many = useAct(), one = useAct(), router = useRouter();
  const read = useMemo(() => (text.trim() ? readMembers(text, plans, known) : null), [text, plans, known]), good = read?.rows.filter((r) => !r.problem) ?? [], bad = read?.rows.filter((r) => r.problem) ?? [];
  async function take(f?: File) {
    if (!f) return; if (/\.xlsx?$/i.test(f.name)) return many.setError("In Excel, choose Save As, then CSV, and pick that file.");
    if (f.size > 1e6) return many.setError("This file is too large."); many.setError(""); setText(await f.text());
  }
  function template() { const a = document.createElement("a"), [y, m, d] = soon.split("-"); a.href = URL.createObjectURL(new Blob([csv([["Name", "Mobile", "Plan", "End date", "Dues"], ["Example Member", "9800000000", plans[0], `${d}/${m}/${y}`, 0]])], { type: "text/csv" })); a.download = "members.csv"; a.click(); }
  return <div className="page"><Head title="Bring in current members" note="Their end dates and dues are kept. Nothing is added to your income." back={`${base}/members`} /><div className="halves">
    <section className="card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take(e.dataTransfer.files[0]); }}><h2>From Excel</h2><p className="note">Use these headings: Name, Mobile, Plan, End date, Dues. Write dates as day/month/year.</p>
      <label className="drop file"><i className="badge"><Icon name="receipt" /></i><b>Choose your CSV file</b><span className="wide">or drop it here</span><input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void take(f); }} /></label><button className="btn soft go" onClick={template}>Get an empty sheet to fill in</button>
      <label className="field" htmlFor="paste">Or copy the rows from Excel and paste them here</label><textarea className="text" id="paste" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Name\tMobile\tPlan\tEnd date\tDues"} /><ErrorText>{many.error || read?.problem}</ErrorText>
      {read && read.rows.length > 0 && <><p className="verdict num" role="status">{plural(good.length, "member")} ready{bad.length ? `, ${bad.length} to fix` : ""}</p>{bad.length > 0 && <p className="note">Rows to fix are left out. Correct them in your sheet and add them after.</p>}
        <div className="import-table" tabIndex={0} aria-label="Members found"><table className="num"><thead><tr><th>Row</th><th>Name</th><th>Ends</th><th>Dues</th><th>Plan</th></tr></thead><tbody>{[...bad, ...good].slice(0, 200).map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.name || "–"}{r.problem && <><br /><span className="bad">{r.problem}</span></>}</td><td>{r.ends ? r.ends.split("-").reverse().join("/") : "–"}</td><td>{rupees(r.due)}</td><td>{r.plan}</td></tr>)}</tbody></table></div>
        <button className="btn main go" disabled={!good.length || many.pending} onClick={() => many.run(() => importMembers(slug, key, good.map(({ name, phone, plan, ends, due }) => ({ name, phone, plan, ends, due }))), (ids) => { newKey(); toast(`${plural(ids.length, "member")} added`); router.push(`${base}/members`); })}>{many.pending ? "Adding…" : `Add ${plural(good.length, "member")}`}</button></>}</section>
    <section className="card"><h2>One at a time</h2><p className="note">For a small list, or people you missed.</p><form noValidate onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget, d = new FormData(form), t = (k: string) => String(d.get(k) ?? ""), due = t("due").trim() ? wholeNumber(t("due")) : 0; one.run(() => importMembers(slug, oneKey, [{ name: t("name"), phone: t("phone"), plan: t("plan"), ends: t("ends"), due }]), () => { newOneKey(); toast(`${t("name")} added`); form.reset(); (form.elements.namedItem("name") as HTMLInputElement).focus(); }); }}>
      <Field label="Full name" name="name" autoComplete="off" /><Field label="Mobile number" name="phone" prefix="+91" type="tel" autoComplete="off" /><label className="field" htmlFor="old-plan">Plan</label><select className="text" id="old-plan" name="plan">{plans.map((p) => <option key={p}>{p}</option>)}</select><Field label="Plan ends on" name="ends" type="date" defaultValue={soon} /><Field label="Pending dues (₹)" name="due" inputMode="numeric" placeholder="0" /><ErrorText>{one.error}</ErrorText><button className="btn soft go" disabled={one.pending}>Add member</button></form></section></div></div>;
}
