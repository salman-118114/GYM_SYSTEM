// Makes one example gym with two months of made-up history, for trying the app and for demos.
// Local use only: it stops unless the database is on this computer. Login: SAMPLE_EMAIL and SAMPLE_PASSWORD in .env.
import { registerGym } from "../lib/accounts";
import { newCode } from "../lib/codes";
import { inGym, sql } from "../lib/db";
import { addDays, monthBefore, today } from "../lib/rules";
import { addDeskSamples } from "./sample-desk";
const { DATABASE_URL = "", SAMPLE_EMAIL: email = "", SAMPLE_PASSWORD: password = "" } = process.env;
if (!["localhost", "127.0.0.1"].includes(new URL(DATABASE_URL).hostname)) throw new Error("The sample gym is only for a local database.");
if (!email || !password) throw new Error("Set SAMPLE_EMAIL and SAMPLE_PASSWORD in .env first.");
let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1)), pick = <T>(xs: T[]) => xs[int(0, xs.length - 1)];
const FIRST = ["Aarav", "Meera", "Rohit", "Fatima", "Imran", "Sneha", "Vikram", "Neha", "Arjun", "Divya", "Karthik", "Pooja", "Sameer", "Lakshmi", "Rahul", "Ayesha", "Nikhil", "Swathi", "Harish", "Zoya", "Manoj", "Priya"], LAST = ["Reddy", "Khan", "Verma", "Pillai", "Rao", "Joshi", "Shaikh", "Naidu", "Iyer", "Gupta"];
await sql`delete from gyms where id in (select gym_id from owners where email = ${email})`;
const g = await registerGym({ owner: "Sample Owner", phone: "9000000001", email, password, gym: "Iron Yard Fitness", area: "Nagole", city: "Hyderabad", opens: "05:30", closes: "22:00", style: "iron", color: "#f5b301", logo: null });
await sql`update gyms set created_at = now() - interval '62 days' where id = ${g.gymId}`;
const day = today(), start = addDays(day, -61);
await inGym(g.gymId, async (tx) => {
  const id = g.gymId, plans = await tx`select id, name, days, price from plans order by position`, now = new Date();
  for (let i = 0; i < 90; i++) {
    const plan = pick([plans[0], plans[0], plans[0], plans[1], plans[1], plans[plans.length - 1]]), joined = addDays(start, int(0, i < 60 ? 24 : 61)), name = `${FIRST[i % FIRST.length]} ${LAST[(i + Math.floor(i / 22)) % LAST.length]}`;
    const [m] = await tx`insert into members (gym_id, name, phone, code, joined_on) values (${id}, ${name}, ${"98" + String(10000000 + i * 7919)}, ${newCode()}, ${joined}) returning id`;
    let from = joined, kind = "joining", active = joined;
    while (from <= day) {
      const cut = rand() < 0.1 ? 200 : 0, price = plan.price - cut, ends = addDays(from, plan.days), part = rand() < 0.12;
      const [s] = await tx`insert into memberships (gym_id, member_id, plan_id, plan_name, kind, sold_on, ends, full_price, price, discount_reason) values (${id}, ${m.id}, ${plan.id}, ${plan.name}, ${kind}, ${from}, ${ends}, ${plan.price}, ${price}, ${cut ? pick(["Student", "Festival offer"]) : null}) returning id`;
      await tx`insert into payments (gym_id, member_id, membership_id, amount, mode, paid_on) values (${id}, ${m.id}, ${s.id}, ${part ? Math.floor(price / 200) * 100 : price}, ${pick(["UPI", "UPI", "UPI", "Cash", "Cash", "Card"])}, ${from})`;
      active = ends; if (rand() < 0.2) break; from = ends; kind = "renewal";
    }
    if (rand() < 0.08) continue;
    const quiet = rand() < 0.12 ? int(8, 20) : 0;
    for (let d = addDays(day, -20) > joined ? addDays(day, -20) : joined; d <= addDays(day, -quiet) && d <= active; d = addDays(d, 1)) if (rand() < 0.62) {
      const at = new Date(`${d}T${String(pick([6, 6, 7, 7, 8, 9, 11, 17, 18, 18, 19, 19, 20])).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00+05:30`);
      if (at < now) await tx`insert into checkins (gym_id, member_id, at, result) values (${id}, ${m.id}, ${at}, 'good')`;
    }
  }
  for (const month of [day.slice(0, 7), monthBefore(day.slice(0, 7))].map((m) => m + "-01")) for (const [type, amount, mode] of [["Rent", 28000, "Bank"], ["Electricity", 5200, "UPI"], ["Salaries", 22000, "Bank"]] as const) await tx`insert into expenses (gym_id, spent_on, type, amount, mode) values (${id}, ${month}, ${type}, ${amount}, ${mode})`;
  let opening = 2000;
  for (let i = 9; i > 0; i--) {
    const d = addDays(day, -i), [{ cash }] = await tx`select coalesce(sum(amount), 0)::int as cash from payments where mode = 'Cash' and paid_on = ${d}`, short = i === 4 ? 100 : 0;
    await tx`insert into closings (gym_id, day, opening, cash_in, cash_out, counted, leave, reason) values (${id}, ${d}, ${opening}, ${cash}, 0, ${opening + cash - short}, ${Math.min(2000, opening + cash - short)}, ${short ? "Change given twice" : ""})`; opening = Math.min(2000, opening + cash - short);
  }
});
await addDeskSamples(g.gymId);
console.log(`Sample gym is ready: /g/${g.slug}/app`);
await sql.end();
