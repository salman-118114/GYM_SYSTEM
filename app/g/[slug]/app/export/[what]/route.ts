import { currentSession, gymPage } from "@/lib/session";
import * as s from "@/lib/store";
import { allEnquiries } from "@/lib/enquiries";
import { billNo, taxBills } from "@/lib/bills";
import { csv, daysBetween, monthAfter, monthName, profitOf, today } from "@/lib/rules";
// Owner only. Works after the trial too, because the records belong to the gym.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; what: string }> }) {
  const { slug, what } = await params, session = await currentSession();
  if (!session || session.gym.slug !== slug) return new Response("Please sign in again.", { status: 401 });
  if (session.desk || session.staff) return new Response("Only the owner can download records.", { status: 403 });
  const h = await gymPage(slug), day = today(), asked = new URL(req.url).searchParams.get("month") ?? "", month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : day.slice(0, 7);
  let rows: (string | number)[][], name = what;
  if (what === "members") rows = [["Name", "Mobile", "Plan", "Joined", "End date", "Dues", "Last visit", "Trainer", "Training until"], ...(await h.db((tx) => s.getMembers(tx))).map((m) => [m.name, m.phone, m.plan_name, m.joined_on, m.ends, m.due, m.seen_on ?? "", m.pt_trainer ?? "", m.pt_ends ?? ""])];
  else if (what === "payments") rows = [["Date", "Member", "Plan", "For", "Paid by", "Amount", "Saved by", "Trainer"], ...(await h.db((tx) => s.getPayments(tx, "2000-01-01", "9999-01-01"))).map((p) => [p.paid_on, p.name, p.plan_name, p.kind, p.mode, p.amount, p.saved_by ?? "", p.trainer ?? ""])];
  else if (what === "enquiries") rows = [["Date", "Name", "Mobile", "Came from", "Note", "Status", "Follow up on", "Reason", "Saved by"], ...(await h.db((tx) => allEnquiries(tx))).map((e) => [e.came_on, e.name, e.phone, e.source, e.note, { open: "Open", joined: "Joined", lost: "Not joining" }[e.status], e.follow_on ?? "", e.lost_reason, e.saved_by ?? ""])];
  else if (what === "gst") {
    const p = (n: number) => (n / 100).toFixed(2); name = `gst-${month}`;
    rows = [["Invoice number", "Date", "Billed to", "GST number of the gym", "Value before GST", "CGST", "SGST", "Total"], ...(await h.db((tx) => taxBills(tx, month + "-01", monthAfter(month) + "-01"))).map((b) => [billNo(b), b.day, b.member_name, b.gym.gstin, p(b.total * 100 - b.cgst - b.sgst), p(b.cgst), p(b.sgst), p(b.total * 100)])];
  }
  else if (what === "month") {
    const from = month + "-01", to = monthAfter(month) + "-01", d = await h.db(async (tx) => ({ f: await s.monthFigures(tx, month, day), paid: await s.getPayments(tx, from, to), spent: await s.getExpenses(tx, from, to), off: await s.getDiscounts(tx, from, to), back: await s.getRefunds(tx, from, to), closed: (await s.getClosings(tx, 2000)).filter((c) => daysBetween(from, c.day) >= 0 && c.day < to) }));
    name = month;
    rows = [[h.gym.name], [`${monthName(month)} ${month.slice(0, 4)}`], [], ["Collected", d.f.collected], ["Expenses", d.f.spent], ...(d.f.refunded ? [["Refunded online", d.f.refunded]] : []), ["Profit", profitOf(d.f)], ["Joined", d.f.joined], ["Renewed", d.f.renewed], ["Left", d.f.ended],
      [], ["Date", "Payment from", "Plan", "Paid by", "Amount", "Saved by"], ...d.paid.map((p) => [p.paid_on, p.name, p.plan_name, p.mode, p.amount, p.saved_by ?? ""]), ...(d.back.length ? [[], ["Date", "Refunded online to", "Amount"], ...d.back.map((r) => [r.refunded_on, r.name, r.amount])] : []), [], ["Date", "Expense", "Note", "Paid by", "Amount", "Saved by"], ...d.spent.map((x) => [x.spent_on, x.type, x.note, x.mode, x.amount, x.saved_by ?? ""]),
      [], ["Date", "Discount for", "Plan", "Reason", "Amount off", "Given by"], ...d.off.map((o) => [o.sold_on, o.name, o.plan_name, o.discount_reason, o.full_price - o.price, o.saved_by ?? ""]), [], ["Date", "Cash counted", "Should be", "Difference", "Reason"], ...d.closed.map((c) => { const e = c.opening + c.cash_in - c.cash_out; return [c.day, c.counted, e, c.counted - e, c.reason]; })];
  } else return new Response("Not found", { status: 404 });
  return new Response(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${slug}-${name}.csv"`, "Cache-Control": "no-store" } });
}
