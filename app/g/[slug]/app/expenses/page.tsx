import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { getExpenses } from "@/lib/store";
import { monthName, rupees, shortDate, today } from "@/lib/rules";
import { Roll } from "@/components/roll";
import { Bars, Head } from "../parts";
import { ExpenseForm } from "./form";
export const metadata: Metadata = { title: "Expenses" };
export default async function Expenses({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug, "pay"), day = today(), month = day.slice(0, 7), rows = await h.db((tx) => getExpenses(tx, h.desk ? day : month + "-01", "9999-01-01"));
  const by = new Map<string, number>(); for (const x of rows) by.set(x.type, (by.get(x.type) ?? 0) + x.amount);
  return <div className="page"><Head title="Expenses" back={`${h.base}/more`} note="What the gym spends, so your profit is right" /><div className="halves">{h.may.canWrite && <ExpenseForm slug={h.gym.slug} types={h.settings.expenseTypes} />}
    <div className="stack">{!h.desk && <section className="card"><h2>Spent in {monthName(month)}</h2><p className="big num"><Roll text={rupees(rows.reduce((t, x) => t + x.amount, 0))} /></p><Bars rows={[...by].sort((a, b) => b[1] - a[1])} show={rupees} /></section>}
      <section className="card"><h2>{h.desk ? "Spent today" : "All expenses this month"}</h2><ul>{rows.map((x) => <li className="row off-row" key={x.id}><div className="who"><strong>{x.note || x.type}</strong><span>{x.type}, {shortDate(x.spent_on)}, {x.mode}{h.has.premium && x.saved_by && `, by ${x.saved_by}`}</span></div><b className="num">{rupees(x.amount)}</b></li>)}{!rows.length && <li className="empty">Nothing spent yet.</li>}</ul></section></div></div></div>;
}
