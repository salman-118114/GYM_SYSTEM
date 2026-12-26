import { randomUUID } from "node:crypto";
import { sql, inGym } from "../lib/db";
import { registerGym } from "../lib/accounts";
export const key = () => randomUUID();
const made: string[] = [];
export async function newGym(name = "Test Gym") {
  const phone = "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"), email = `t${randomUUID()}@example.test`;
  const g = await registerGym({ owner: "Asha Rao", phone, email, password: "correct-horse", gym: name, area: "Nagole", city: "Hyderabad", opens: "05:30", closes: "22:00", style: "iron", color: "#f5b301", logo: null });
  made.push(g.gymId);
  const plans = await inGym(g.gymId, (tx) => tx`select id, name, days, price from plans order by position`);
  return { ...g, email, phone, monthly: plans[0], quarterly: plans[1], db: <T>(w: Parameters<typeof inGym<T>>[1]) => inGym<T>(g.gymId, w) };
}
export async function finish() { if (made.length) await sql`delete from gyms where id in ${sql(made)}`; await sql.end(); }
