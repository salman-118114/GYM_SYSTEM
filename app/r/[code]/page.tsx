import type { Metadata } from "next";
import { Mark, Themed, lookOf } from "@/components/themed";
import type { Gym } from "@/lib/accounts";
import { billNo, findBill, moneyPaise } from "@/lib/bills";
import { sql } from "@/lib/db";
import { GST_RATE, GST_SAC, longDate, rupees } from "@/lib/rules";
import { PrintBill } from "./print";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Receipt", robots: { index: false, follow: false } };
// The link a member gets after paying. Everything on it was fixed when it was made; only the logo and colour are today's.
export default async function Receipt({ params }: { params: Promise<{ code: string }> }) {
  const b = await findBill((await params).code.toUpperCase());
  if (!b) return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>This receipt can't be found</h1><p className="lead">Check the link, or ask your gym's front desk to send it again.</p></main></Themed>;
  const [gym] = await sql<Gym[]>`select * from gyms where id = ${b.gym_id}`, tax = b.kind === "invoice", half = `${GST_RATE / 2}%`;
  return <Themed look={lookOf(gym)}><main className="bill"><article className="paper"><header><Mark look={lookOf(gym)} /><div><p className="paper-gym">{b.gym.name}</p><p>{b.gym.legal && b.gym.legal !== b.gym.name && <>{b.gym.legal}<br /></>}{b.gym.address}<br /><span className="num">+91 {b.gym.phone}</span>{b.gym.gstin && <><br /><span className="num">GSTIN {b.gym.gstin}</span></>}</p></div></header>
    <h1>{tax ? "Tax invoice" : "Receipt"}</h1><dl className="paper-facts num"><div><dt>{tax ? "Invoice number" : "Receipt number"}</dt><dd>{billNo(b)}</dd></div><div><dt>Date</dt><dd>{longDate(b.day)}</dd></div><div><dt>{tax ? "Billed to" : "Received from"}</dt><dd>{b.member_name}</dd></div>{tax && <div><dt>Service code (SAC)</dt><dd>{GST_SAC}</dd></div>}</dl>
    <table className="num"><thead><tr><th scope="col">For</th><th scope="col">Amount</th></tr></thead><tbody>{b.lines.map((l, i) => <tr key={i}><td>{l.what}</td><td>{rupees(l.amount)}</td></tr>)}{b.off > 0 && <tr><td>Discount</td><td>−{rupees(b.off)}</td></tr>}</tbody>
      <tfoot>{tax && <><tr><td>Value before GST</td><td>{moneyPaise(b.total * 100 - b.cgst - b.sgst)}</td></tr><tr><td>CGST {half}</td><td>{moneyPaise(b.cgst)}</td></tr><tr><td>SGST {half}</td><td>{moneyPaise(b.sgst)}</td></tr></>}<tr className="paper-total"><th scope="row">{tax ? "Total, with GST" : "Received"}</th><td>{rupees(b.total)}</td></tr></tfoot></table>
    <p className="paper-paid num">{b.paid ? <b>{rupees(b.paid)} paid by {b.mode === "Online" ? "online payment" : b.mode}</b> : <b>Not paid yet</b>}{b.balance > 0 && <span>{rupees(b.balance)} left to pay after this</span>}</p>
    <footer>{tax ? "This is a computer-made invoice, so it needs no signature." : "Thank you. This is a computer-made receipt, so it needs no signature."}</footer></article><PrintBill /></main></Themed>;
}
