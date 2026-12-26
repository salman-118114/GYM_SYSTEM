// Reads members out of an Excel (CSV) file or cells pasted from Excel or Google Sheets.
import { clean, cleanPhone, isDay, nameProblem, phoneProblem } from "./rules";
export function readCells(text: string) {
  text = text.replace(/^\ufeff/, "");
  const head = text.slice(0, text.search(/[\r\n]|$/)), split = head.includes("\t") ? "\t" : head.includes(";") && !head.includes(",") ? ";" : ",";
  const rows: string[][] = [[]]; let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === split) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// Indian order, day first: 5/1/2027, 05-01-27, 5 Jan 2027, or 2027-01-05.
export function readDay(text: string) {
  const t = text.trim().toLowerCase(), iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t), p = /^(\d{1,2})[-/. ]+(\d{1,2}|[a-z]{3,9})[-/. ,]+(\d{4}|\d{2})$/.exec(t);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : p ? [p[3], /^\d/.test(p[2]) ? p[2] : String(MONTHS.indexOf(p[2].slice(0, 3)) + 1), p[1]] : ["", "", ""];
  const day = `${y.length === 2 ? "20" + y : y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return isDay(day) ? day : "";
}
const COLS = { name: /name/, phone: /phone|mobile|number|contact|whatsapp/, plan: /plan|package|membership/, ends: /end|expir|valid|till|until|due ?date/, due: /^due|dues|pending|balance/ };
export type Row = { name: string; phone: string; plan: string; ends: string; due: number; problem: string; line: number };
export function readMembers(text: string, plans: string[], known: string[]): { rows: Row[]; problem: string } {
  const cells = readCells(text), head = (cells[0] ?? []).map((c) => c.toLowerCase()), at: Record<string, number> = {};
  for (const [k, look] of Object.entries(COLS)) at[k] = head.findIndex((c, i) => look.test(c) && !Object.values(at).includes(i));
  if (at.name < 0 || at.ends < 0) return { rows: [], problem: "The first row must have headings, with at least Name and End date." };
  const seen = new Set(known);
  return { problem: cells.length < 2 ? "There are no members under the headings." : "", rows: cells.slice(1).map((c, i) => {
    const get = (k: string) => (at[k] < 0 ? "" : c[at[k]] ?? ""), name = clean(get("name"), 80), phone = cleanPhone(get("phone")), typed = clean(get("plan")).toLowerCase(), ends = readDay(get("ends")), money = get("due").replace(/[₹,\s]|rs\.?/gi, "").replace(/\.0+$/, "");
    const plan = plans.find((p) => p.toLowerCase() === typed) ?? (!typed ? plans[0] : ""), due = money === "" || money === "-" ? 0 : /^\d{1,7}$/.test(money) ? Number(money) : NaN, id = phone + "|" + name.toLowerCase();
    const problem = nameProblem(name) || (phone && phoneProblem(phone) ? "Check the mobile number" : "") || (!plan ? `No plan called "${clean(get("plan"), 30)}"` : "") || (!ends ? "Check the end date" : "") || (Number.isNaN(due) ? "Check the dues" : "") || (seen.has(id) ? "Already in the list" : "");
    if (!problem) seen.add(id);
    return { name, phone, plan: plan || clean(get("plan"), 30), ends, due: due || 0, problem, line: i + 2 };
  }) };
}
