"use server";
import { allowed, type Gym } from "@/lib/accounts";
import { sql } from "@/lib/db";
import { checkPay, startPay } from "@/lib/online";
import { attempt, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
// The code in a member's own link works like a key, for that member only.
async function member(code: string) {
  const [m] = typeof code === "string" && /^[A-Z0-9]{12}$/.test(code) ? await sql`select id, gym_id from members where code = ${code}` : [];
  if (!m) throw new Stop("This pass isn't valid any more. Ask the front desk for a new link.");
  return { id: m.id as string, gym: (await sql<Gym[]>`select * from gyms where id = ${m.gym_id}`)[0] };
}
export const pay = async (code: string, kind: "due" | "renew", planId?: string) => attempt(async () => {
  const m = await member(code);
  if (!(await allowed(`pay:${m.id}`, 12, 60)) || !(await allowed(`pay-from:${await visitor()}`, 60, 60))) throw new Stop("Too many tries. Please wait an hour, or pay at the front desk.");
  return startPay(m.gym, m.id, { kind: kind === "renew" ? "renew" : "due", planId: String(planId ?? "") });
});
export const paid = async (code: string) => attempt(async () => {
  const m = await member(code);
  if (!(await allowed(`paid:${m.id}`, 120, 60))) throw new Stop("Please wait a little, then reload the page.");
  return checkPay(m.gym, m.id);
});
