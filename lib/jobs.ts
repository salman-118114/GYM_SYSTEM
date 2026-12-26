// The small job behind the Premium features. It runs inside the app once a minute, and does nothing when no gym needs it.
import { sql } from "./db";
import type { Gym } from "./accounts";
import { checkPayments, checkRefunds } from "./online";
import { askApproval, queueReminders, sendWaiting } from "./whatsapp";
const safely = async (what: string, work: () => Promise<unknown>) => { try { await work(); } catch (e) { console.error(`${what}:`, (e as Error).message); } };
export async function tick(now = new Date()) {
  const gyms = await sql<(Gym & { ask: boolean; refunds: boolean })[]>`select g.*, g.wa_number is not null and (c.wa_checked_at is null or c.wa_checked_at < now() - interval '1 hour') as ask,
    g.pay_key is not null and (c.refunds_checked_at is null or c.refunds_checked_at < now() - interval '1 hour') as refunds from gyms g join connections c on c.gym_id = g.id where g.wa_number is not null or g.pay_key is not null`;
  for (const g of gyms) {
    const on = g.plan === "premium" && !g.paused;
    if (g.ask && on) await safely("WhatsApp wordings", () => askApproval(g.id));
    if (g.wa_number && on) await safely("WhatsApp reminders", () => queueReminders(g, now));
    if (g.refunds) await safely("Refunds", () => checkRefunds(g, now));
  }
  await safely("Online payments", () => checkPayments());
  await safely("WhatsApp messages", () => sendWaiting(now));
}
let busy = false;
export function startJobs() {
  const store = globalThis as unknown as { gymJobs?: NodeJS.Timeout };
  if (store.gymJobs) return;
  store.gymJobs = setInterval(async () => { if (busy) return; busy = true; try { await tick(); } catch (e) { console.error("Jobs:", (e as Error).message); } finally { busy = false; } }, 60_000);
}
