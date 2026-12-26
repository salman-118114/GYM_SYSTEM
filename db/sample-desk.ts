// Adds examples of freezes, personal training, enquiries and receipts to the sample gym.
import { billerOf } from "../lib/bills";
import { inGym, sql } from "../lib/db";
import { saveEnquiry } from "../lib/enquiries";
import { addDays, fullSettings, isFrozen, renewedUntil, today, type Settings } from "../lib/rules";
import * as s from "../lib/store";
import type { Gym } from "../lib/accounts";
export async function addDeskSamples(gymId: string) {
  const day = today(), key = () => crypto.randomUUID(), [gym] = await sql<Gym[]>`select * from gyms where id = ${gymId}`, trainers = ["Ravi Kumar", "Sana Begum"], bill = billerOf(gym);
  await sql`update gyms set settings = ${sql.json({ ...fullSettings(gym.settings), trainers } as Settings as never)} where id = ${gymId}`;
  await inGym(gymId, async (tx) => {
    await s.savePlans(tx, [{ name: "PT 1 month", days: 30, price: 6000 }, { name: "PT 3 months", days: 90, price: 16000 }], "training");
    const packs = await s.getPackages(tx), fit = (await s.getMembers(tx)).filter((m) => daysTo(day, m.ends) > 12 && !m.pt_ends && !m.freeze_to && m.seen_on !== day).slice(0, 7);
    for (const [i, on] of [-27, -24, -9, -2, 0].entries()) { const m = fit[i], p = packs[i === 3 ? 1 : 0], d = addDays(day, on); if (!m) break; await s.sellTraining(tx, d, trainers, { key: key(), memberId: m.id, planId: p.id, trainer: trainers[i % 2], paid: i === 2 ? 3000 : p.price, mode: "UPI", discount: null, expectPrice: p.price, expectUntil: renewedUntil({ ends: d }, d, p.days) }, bill); }
    for (const [i, reason] of ["Travelling", "Injury or illness"].entries()) { const m = fit[5 + i]; if (m && !isFrozen(m, day)) await s.freezePlan(tx, day, 30, [], { key: key(), memberId: m.id, from: day, days: i ? 7 : 15, reason, expectEnds: m.ends }); }
    const ask = (ago: number, name: string, phone: string, source: string, note: string, follow: number) => saveEnquiry(tx, addDays(day, -ago), { key: key(), name, phone, source, note, followOn: addDays(day, Math.max(follow, -ago)) });
    await ask(3, "Kavya Nair", "9700000101", "Walk-in", "Wants the evening batch. Asked about the quarterly price.", -1); await ask(1, "Farhan Ali", "9700000102", "Instagram", "Weight loss, first time in a gym", 0); await ask(0, "Srinivas Goud", "9700000103", "Phone call", "", 1); await ask(5, "Anita Desai", "9700000104", "A member", "Joins after her exams", 9);
  });
}
const daysTo = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
