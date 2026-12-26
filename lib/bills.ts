// Receipts and GST bills. Each one is saved together with the money it is for, gets the next number, and never changes afterwards.
import type { Tx } from "./db";
import { sql } from "./db";
import { newCode } from "./codes";
import { SITE_URL } from "./brand";
import { fill, firstName, fullSettings, gstIn, rupees, yearOf, type Settings } from "./rules";

export type Biller = { name: string; legal: string; address: string; phone: string; gstin: string };
export function billerOf(g: { name: string; area: string; city: string; phone: string; settings: Partial<Settings> }): Biller {
  const { bill } = fullSettings(g.settings);
  return { name: g.name, legal: bill.legalName, address: bill.address || [g.area, g.city].filter(Boolean).join(", "), phone: g.phone, gstin: bill.gstin };
}
export type Line = { what: string; amount: number };
export type Bill = { id: string; member_id: string; code: string; kind: "receipt" | "invoice"; series: string; no: number; day: string; member_name: string; gym: Biller; lines: Line[]; off: number; total: number; paid: number; mode: string | null; balance: number; cgst: number; sgst: number };
export const billNo = (b: Pick<Bill, "kind" | "series" | "no">) => `${b.kind === "invoice" ? `INV/${b.series}/` : "R-"}${String(b.no).padStart(4, "0")}`;
export const billUrl = (code: string) => `${SITE_URL}/r/${code}`;

type Make = { key: string | null; day: string; member: { id: string; name: string }; lines: Line[]; off?: number; paid: number; mode: string; balance: number };
async function make(tx: Tx, g: Biller, kind: Bill["kind"], f: Make) {
  const series = kind === "invoice" ? yearOf(f.day) : "R", off = f.off ?? 0, total = f.lines.reduce((t, l) => t + l.amount, 0) - off, tax = kind === "invoice" ? gstIn(total) : 0;
  // Two bills at the same moment take turns, so no number is used twice or missed out.
  await tx`select pg_advisory_xact_lock(hashtextextended(current_setting('app.gym_id') || ${series}::text, 0))`;
  const [b] = await tx`insert into bills (gym_id, member_id, code, key, kind, series, no, day, member_name, gym, lines, off, total, paid, mode, balance, cgst, sgst)
    values (current_setting('app.gym_id')::uuid, ${f.member.id}, ${newCode(16)}, ${f.key}, ${kind}, ${series}, (select coalesce(max(no), 0) + 1 from bills where series = ${series}), ${f.day}, ${f.member.name}, ${tx.json(g)}, ${tx.json(f.lines)}, ${off}, ${total}, ${f.paid}, ${f.paid ? f.mode : null}, ${f.balance}, ${tax}, ${tax}) returning id`;
  return b.id as string;
}
// Selling something. A gym with a GST number gives a tax bill for the full price, paid or not. Any other gym gives a receipt for what was paid.
export const billSale = async (tx: Tx, g: Biller | undefined, f: Omit<Make, "lines" | "balance"> & { what: string; full: number; price: number }): Promise<string | null> => {
  if (!g || !f.price || (!g.gstin && !f.paid)) return null;
  const more = { ...f, balance: f.price - f.paid };
  return g.gstin ? make(tx, g, "invoice", { ...more, lines: [{ what: f.what, amount: f.full }], off: f.full - f.price }) : make(tx, g, "receipt", { ...more, lines: [{ what: f.paid < f.price ? `Part payment for ${f.what}` : f.what, amount: f.paid }] });
};
// Collecting a balance. Any GST was already on the bill given when the plan was sold, so this is always a plain receipt.
export const billDue = async (tx: Tx, g: Biller | undefined, f: Omit<Make, "off">) => (g ? make(tx, g, "receipt", f) : null);

const COLS = (tx: Tx) => tx`b.id, b.member_id, b.code, b.kind, b.series, b.no, b.day, b.member_name, b.gym, b.lines, b.off, b.total, b.paid, b.mode, b.balance, b.cgst, b.sgst`;
export const billByKey = async (tx: Tx, key: string): Promise<Bill | undefined> => (await tx<Bill[]>`select ${COLS(tx)} from bills b where b.key = ${key} limit 1`)[0];
export const memberBills = (tx: Tx, memberId: string, limit = 200) => tx<Bill[]>`select ${COLS(tx)} from bills b where b.member_id = ${memberId} order by b.created_at desc limit ${limit}`;
export const taxBills = (tx: Tx, from: string, before: string) => tx<Bill[]>`select ${COLS(tx)} from bills b where b.kind = 'invoice' and b.day >= ${from} and b.day < ${before} order by b.series, b.no`;
// The code in a receipt's link works like a key, for that receipt only.
export async function findBill(code: string): Promise<(Bill & { gym_id: string }) | undefined> {
  return /^[A-Z0-9]{16}$/.test(code) ? (await sql<(Bill & { gym_id: string })[]>`select * from bills where code = ${code}`)[0] : undefined;
}
// What the screens need to send one on WhatsApp.
export type SendBill = { no: string; tax: boolean; url: string; phone: string; text: string };
export function sendBill(b: Bill, phone: string, s: Settings, gym: string): SendBill {
  const url = billUrl(b.code);
  return { no: billNo(b), tax: b.kind === "invoice", url, phone, text: fill(b.paid ? s.messages.receipt : "Hi {first}, here is your bill from {gym}: {link}", { first: firstName(b.member_name), gym, amount: b.paid.toLocaleString("en-IN"), link: url }) };
}
export const moneyPaise = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const owes = (b: Pick<Bill, "balance">) => (b.balance ? rupees(b.balance) : "");
