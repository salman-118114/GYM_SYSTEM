"use server";
import { revalidatePath } from "next/cache";
import { attempt, gymAction, mustBeAble, type Can, type Here } from "@/lib/session";
import * as a from "@/lib/accounts";
import * as s from "@/lib/store";
import { Stop } from "@/lib/store";
import { AUTO, clean, cleanText, personName, today, type AutoKey, type MessageKey, type Settings } from "@/lib/rules";
import { isColor, isStyle } from "@/lib/theme";
import { sql } from "@/lib/db";
import { newToken } from "@/lib/codes";
import { SITE_URL } from "@/lib/brand";
import * as staff from "@/lib/staff";
import * as online from "@/lib/online";
import { queueReceipt, queueWelcome } from "@/lib/whatsapp";
import { billByKey, billerOf, sendBill, type SendBill } from "@/lib/bills";
import * as enq from "@/lib/enquiries";
import { moneyAlerts } from "@/lib/watch";
import { gstinProblem } from "@/lib/rules";
import type { Tx } from "@/lib/db";
import { after } from "next/server";

// Checks who is asking, does the work, then refreshes the gym's screens.
const act = <T>(slug: string, rights: { write?: boolean; need?: keyof Can }, work: (h: Here) => Promise<T>) => attempt(async () => {
  const h = await gymAction(slug, rights), result = await work(h);
  revalidatePath(`/g/${h.gym.slug}/app`, "layout");
  return result;
});
const saveSettings = (h: Here, change: Partial<Settings>) => sql`update gyms set settings = ${sql.json({ ...h.settings, ...change } as never)} where id = ${h.gym.id}`;

const pay = { need: "pay" as const };
// The receipt just made, ready to send, and whether WhatsApp is already sending one by itself.
export type Saved = { left: number; bill: SendBill | null; auto: boolean };
async function saved(tx: Tx, h: Here, f: { key: string; memberId: string; mode: string }, amount: number, left: number): Promise<Saved> {
  const auto = await queueReceipt(tx, h.gym, f.memberId, f.key, amount, f.mode), b = await billByKey(tx, f.key);
  return { left, bill: b && b.member_id === f.memberId ? sendBill(b, (await s.getMember(tx, f.memberId))!.phone, h.settings, h.gym.name) : null, auto };
}
export const addMember = async (slug: string, f: s.NewMember) => act(slug, pay, (h) => { if (f.discount) mustBeAble(h, "discount"); return h.db(async (tx) => {
  const id = await s.addMember(tx, today(), f, billerOf(h.gym));
  await queueWelcome(tx, h.gym, id); await queueReceipt(tx, h.gym, id, f.key, f.paid, f.mode);
  return id;
}); });
export const importMembers = async (slug: string, key: string, rows: s.OldMember[]) => act(slug, pay, (h) => h.db((tx) => s.importMembers(tx, today(), key, rows)));
export const collectDue = async (slug: string, f: Parameters<typeof s.collectDue>[2]) => act(slug, pay, async (h) => { const done = await h.db(async (tx) => saved(tx, h, f, f.amount, await s.collectDue(tx, today(), f, billerOf(h.gym)))); after(() => online.closeOpen(h.gym, f.memberId)); return done; });
export const renew = async (slug: string, f: Parameters<typeof s.renew>[2]) => act(slug, pay, async (h) => { if (f.discount) mustBeAble(h, "discount"); const done = await h.db(async (tx) => saved(tx, h, f, f.paid, (await s.renew(tx, today(), f, billerOf(h.gym))).left)); after(() => online.closeOpen(h.gym, f.memberId)); return done; });
export const sellTraining = async (slug: string, f: s.Training) => act(slug, pay, async (h) => { if (f.discount) mustBeAble(h, "discount"); const done = await h.db(async (tx) => saved(tx, h, f, f.paid, (await s.sellTraining(tx, today(), h.settings.trainers, f, billerOf(h.gym))).left)); after(() => online.closeOpen(h.gym, f.memberId)); return done; });
export const freezePlan = async (slug: string, f: Parameters<typeof s.freezePlan>[4]) => act(slug, pay, async (h) => { const ends = await h.db((tx) => s.freezePlan(tx, today(), h.settings.freezeMostDays, h.settings.freezeReasons, f)); after(() => online.closeOpen(h.gym, f.memberId)); return ends; });
export const endFreeze = async (slug: string, id: string) => act(slug, pay, (h) => h.db(async (tx) => { await s.endFreeze(tx, today(), id); return (await s.getMember(tx, id))!.ends; }));

/* Enquiries. Anyone who can use the app can save one. */
export const saveEnquiry = async (slug: string, f: Parameters<typeof enq.saveEnquiry>[2]) => act(slug, {}, (h) => h.db((tx) => enq.saveEnquiry(tx, today(), f)));
export const followLater = async (slug: string, id: string, f: { followOn: string; note: string }) => act(slug, {}, (h) => h.db((tx) => enq.followLater(tx, today(), id, f)));
export const closeEnquiry = async (slug: string, id: string, reason: string) => act(slug, {}, (h) => h.db((tx) => enq.closeEnquiry(tx, today(), id, reason)));
export const reopenEnquiry = async (slug: string, id: string) => act(slug, {}, (h) => h.db((tx) => enq.reopenEnquiry(tx, today(), id)));
export const editMember = async (slug: string, id: string, name: string, phone: string) => act(slug, {}, (h) => h.db((tx) => s.editMember(tx, id, name, phone)));
export const replaceCode = async (slug: string, id: string) => act(slug, {}, (h) => h.db((tx) => s.replaceCode(tx, id)));
export const markReminded = async (slug: string, id: string, list: string) => act(slug, {}, (h) => h.db((tx) => s.markReminded(tx, today(), id, list)));
export const setWhatsapp = async (slug: string, id: string, off: boolean) => act(slug, {}, (h) => h.db((tx) => { if (!s.isId(id)) throw new Stop("This member can't be found."); return tx`update members set whatsapp_off = ${Boolean(off)} where id = ${id}`; }).then(() => {}));
export const deskCheckIn = async (slug: string, id: string) => act(slug, {}, (h) => h.db((tx) => s.checkIn(tx, { id }, h.settings)));
export const addExpense = async (slug: string, f: Parameters<typeof s.addExpense>[3]) => act(slug, pay, (h) => h.db((tx) => s.addExpense(tx, today(), h.settings.expenseTypes, f)));
// Everything "Find anyone" needs, fetched when it is opened.
export const quickList = async (slug: string) => attempt(async () => {
  const h = await gymAction(slug, { write: false }), day = today();
  return h.db(async (tx) => ({ day, members: await s.getMembers(tx), plans: await s.getPlans(tx), reasons: h.can.discount ? h.settings.discountReasons : null, canPay: h.can.pay, grace: h.settings.graceDays }));
});
// The count goes in first and the answer comes back, so nobody can see the expected amount before counting.
export const compareCash = async (slug: string, counted: number) => attempt(async () => {
  const h = await gymAction(slug, pay);
  if (!Number.isInteger(counted) || counted < 0) throw new Stop("Enter the cash you counted.");
  return h.db((tx) => s.getDrawer(tx, today()));
});
export const closeDay = async (slug: string, f: Parameters<typeof s.closeDay>[2]) => act(slug, pay, (h) => h.db((tx) => s.closeDay(tx, today(), f)));

/* Owner only */
const owner = { need: "owner" as const };
// Only the owner can clear this, so staff can't hide who is sharing a pass.
export const clearScans = async (slug: string, id: string, upTo: Date) => act(slug, owner, (h) => h.db((tx) => s.clearScans(tx, id, upTo)));
export const clearAlert = async (slug: string, key: string) => act(slug, owner, async (h) => {
  // Only alerts still on show are remembered, so this list never grows.
  const now = (await h.db((tx) => moneyAlerts(tx, today(), h.settings.bigDiscount))).map((x) => x.key);
  await saveSettings(h, { alertsCleared: now.filter((k) => k === key || h.settings.alertsCleared.includes(k)) });
});
export const saveGym = async (slug: string, f: Parameters<typeof a.checkGym>[0]) => act(slug, owner, async (h) => {
  const g = a.checkGym(f);
  await sql`update gyms set name = ${g.name}, area = ${g.area}, city = ${g.city}, phone = ${g.phone}, opens = ${g.opens}, closes = ${g.closes} where id = ${h.gym.id}`;
});
export const saveLook = async (slug: string, f: { style: string; color: string; logo: string | null }) => act(slug, owner, async (h) => {
  if (!isStyle(f.style) || !isColor(f.color)) throw new Stop("Choose a style and a colour.");
  if (f.logo?.startsWith("data:")) await a.saveLogo(h.gym.id, f.logo); else if (!f.logo && h.gym.logo_id) await a.saveLogo(h.gym.id, null);
  await sql`update gyms set style = ${f.style}, color = ${f.color} where id = ${h.gym.id}`;
});
export const savePlans = async (slug: string, rows: Parameters<typeof s.savePlans>[1]) => act(slug, owner, async (h) => { await h.db((tx) => s.savePlans(tx, rows)); await saveSettings(h, { plansChecked: true }); });
export const saveTraining = async (slug: string, f: { packages: Parameters<typeof s.savePlans>[1]; trainers: string[] }) => act(slug, owner, async (h) => {
  const trainers = [...new Set((Array.isArray(f.trainers) ? f.trainers : []).map((x) => personName(x)).filter((x) => x.length > 1))];
  if (trainers.length > 30 || trainers.some((x) => x.length > 40)) throw new Stop("Add up to 30 trainers, with short names.");
  if (f.packages?.length && !trainers.length) throw new Stop("Add at least one trainer.");
  await h.db((tx) => s.savePlans(tx, f.packages, "training")); await saveSettings(h, { trainers });
});
export const saveBilling = async (slug: string, f: Settings["bill"]) => act(slug, owner, async (h) => {
  const bill = { gstin: clean(f.gstin, 20).replace(/\s/g, "").toUpperCase(), legalName: clean(f.legalName, 100), address: clean(f.address, 200) };
  if (bill.gstin) {
    if (gstinProblem(bill.gstin)) throw new Stop(gstinProblem(bill.gstin));
    if (bill.legalName.length < 3) throw new Stop("Enter the name on your GST certificate.");
    if (bill.address.length < 10) throw new Stop("Enter the full address on your GST certificate.");
  }
  await saveSettings(h, { bill });
});
const list = (items: unknown, what: string) => {
  const l = [...new Set((Array.isArray(items) ? items : []).map((x) => clean(x, 40)).filter((x) => x.length > 1 && x.toLowerCase() !== "other"))];
  if (!l.length || l.length > 12) throw new Stop(`Keep between 1 and 12 ${what}.`);
  return l;
};
const within = (n: unknown, from: number, to: number, what: string) => { if (!Number.isInteger(n) || (n as number) < from || (n as number) > to) throw new Stop(`${what}: enter a number from ${from} to ${to}.`); return n as number; };
export const saveRules = async (slug: string, f: Pick<Settings, "absentAfterDays" | "graceDays" | "repeatScanHours" | "bigDiscount" | "discountReasons" | "expenseTypes" | "freezeMostDays" | "freezeReasons">) => act(slug, owner, (h) => saveSettings(h, {
  absentAfterDays: within(f.absentAfterDays, 2, 60, "Absent after"), graceDays: within(f.graceDays, 0, 30, "Extra days"), repeatScanHours: within(f.repeatScanHours, 0, 12, "Second scan"), bigDiscount: within(f.bigDiscount, 1, 100, "Big discount"),
  freezeMostDays: within(f.freezeMostDays, 0, 180, "Freeze days"), freezeReasons: list(f.freezeReasons, "freeze reasons"),
  discountReasons: list(f.discountReasons, "discount reasons"), expenseTypes: list(f.expenseTypes, "expense types")
}));
export const saveMessages = async (slug: string, f: Record<MessageKey, string>) => act(slug, owner, (h) => {
  const messages = { ...h.settings.messages };
  for (const k of Object.keys(messages) as MessageKey[]) {
    const text = cleanText(f[k], 600);
    if (text.length < 5) throw new Stop("A message can't be empty.");
    if ((k === "joined" || k === "resend") && !text.includes("{link}")) throw new Stop("Keep {link} in the welcome and QR messages. Without it the member won't get their QR.");
    if (k === "receipt" && !text.includes("{link}")) throw new Stop("Keep {link} in the receipt message. It opens the receipt.");
    messages[k] = text;
  }
  return saveSettings(h, { messages });
});
export const hideChecklist = async (slug: string) => act(slug, owner, (h) => saveSettings(h, { checklistHidden: true }));
export const newGateLink = async (slug: string) => act(slug, owner, async (h) => { await sql`update gyms set gate_token = ${newToken()} where id = ${h.gym.id}`; });
export const changePassword = async (slug: string, now: string, next: string) => act(slug, { write: false }, (h) => { if (!h.staff) mustBeAble(h, "owner"); return a.changePassword(h.staff ? { staffId: h.staff.id } : { ownerId: h.owner.id }, now, next, h.tokenHash); });

/* Premium */
const premium = <T>(slug: string, work: (h: Here) => Promise<T>) => act(slug, owner, (h) => { if (!h.has.premium) throw new Stop("This comes with Premium."); return work(h); });
export const saveStaff = async (slug: string, f: Parameters<typeof staff.saveStaff>[1]) => premium(slug, (h) => staff.saveStaff(h.gym.id, f));
export const setStaffActive = async (slug: string, id: string, active: boolean) => premium(slug, (h) => staff.setStaffActive(h.gym.id, id, Boolean(active)));
export const saveAuto = async (slug: string, f: Settings["auto"]) => premium(slug, async (h) => {
  const auto = Object.fromEntries([...Object.keys(AUTO), "agreed"].map((k) => [k, f[k as AutoKey] === true])) as Settings["auto"];
  if (!auto.agreed && (Object.keys(AUTO) as AutoKey[]).some((k) => auto[k])) throw new Stop("Tick that your members have agreed to get these messages.");
  await saveSettings(h, { auto });
});
export const connectPay = async (slug: string, keyId: string, secret: string) => premium(slug, async (h) => {
  if (!(await a.allowed(`paykeys:${h.gym.id}`, 10, 15))) throw new Stop("Too many tries. Please wait 15 minutes.");
  await online.connectPay(h.gym, keyId, secret);
});
export const disconnectPay = async (slug: string) => act(slug, { ...owner, write: false }, (h) => online.disconnectPay(h.gym));
export const clearPayProblem = async (slug: string, id: string) => act(slug, owner, (h) => h.db((tx) => online.clearProblem(tx, id)));

/* Front desk mode */
export const toDesk = async (slug: string, pin?: string) => act(slug, { write: false }, async (h) => {
  if (h.staff) throw new Stop("This is for the owner's login.");
  if (!h.gym.pin_hash) { if (h.desk) throw new Stop("Only the owner can do this."); await a.setPin(h.gym.id, String(pin ?? "")); }
  await a.setDesk(h.tokenHash, true);
});
export const toOwner = async (slug: string, pin: string) => act(slug, { write: false }, async (h) => { if (h.staff) throw new Stop("Only the owner can do this."); await a.checkPin(h.gym, pin); await a.setDesk(h.tokenHash, false); });
export const changePin = async (slug: string, pin: string) => act(slug, { ...owner, write: false }, (h) => a.setPin(h.gym.id, pin));

/* Asking us for something */
export const answerSite = async (slug: string, answer: "yes" | "build" | "later") => act(slug, { ...owner, write: false }, async (h) => {
  await a.answerSite(h.gym.id, answer === "later");
  if (answer === "build") await a.addRequest("website", { gymId: h.gym.id, name: h.owner.name, phone: h.owner.phone, gymName: h.gym.name, note: "Pressed Build it with us" });
});
export const bookDemo = async (slug: string, note: string, premium = false) => act(slug, { write: false }, (h) => a.addRequest(premium ? "premium" : "demo", { gymId: h.gym.id, name: h.owner.name, phone: h.owner.phone, gymName: h.gym.name, note }));
