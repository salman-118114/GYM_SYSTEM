"use server";
import { revalidatePath } from "next/cache";
import { attempt, gymAction, mustBeAble, type Can, type Here } from "@/lib/session";
import * as a from "@/lib/accounts";
import * as s from "@/lib/store";
import { Stop } from "@/lib/store";
import { AUTO, clean, cleanText, today, type AutoKey, type MessageKey, type Settings, type Site } from "@/lib/rules";
import { isColor, isStyle } from "@/lib/theme";
import { sql } from "@/lib/db";
import { newToken } from "@/lib/codes";
import { SITE_URL } from "@/lib/brand";
import * as staff from "@/lib/staff";
import * as online from "@/lib/online";
import { queueReceipt, queueWelcome } from "@/lib/whatsapp";
import { after } from "next/server";

// Checks who is asking, does the work, then refreshes the gym's screens.
const act = <T>(slug: string, rights: { write?: boolean; need?: keyof Can }, work: (h: Here) => Promise<T>) => attempt(async () => {
  const h = await gymAction(slug, rights), result = await work(h);
  revalidatePath(`/g/${h.gym.slug}/app`, "layout");
  return result;
});
const saveSettings = (h: Here, change: Partial<Settings>) => sql`update gyms set settings = ${sql.json({ ...h.settings, ...change } as never)} where id = ${h.gym.id}`;

const pay = { need: "pay" as const };
export const addMember = async (slug: string, f: s.NewMember) => act(slug, pay, (h) => { if (f.discount) mustBeAble(h, "discount"); return h.db(async (tx) => {
  const id = await s.addMember(tx, today(), f);
  await queueWelcome(tx, h.gym, id); await queueReceipt(tx, h.gym, id, f.key, f.paid, f.mode);
  return id;
}); });
export const importMembers = async (slug: string, key: string, rows: s.OldMember[]) => act(slug, pay, (h) => h.db((tx) => s.importMembers(tx, today(), key, rows)));
export const collectDue = async (slug: string, f: Parameters<typeof s.collectDue>[2]) => act(slug, pay, async (h) => { const left = await h.db(async (tx) => { const d = await s.collectDue(tx, today(), f); await queueReceipt(tx, h.gym, f.memberId, f.key, f.amount, f.mode); return d; }); after(() => online.closeOpen(h.gym, f.memberId)); return left; });
export const renew = async (slug: string, f: Parameters<typeof s.renew>[2]) => act(slug, pay, async (h) => { if (f.discount) mustBeAble(h, "discount"); const done = await h.db(async (tx) => { const r = await s.renew(tx, today(), f); await queueReceipt(tx, h.gym, f.memberId, f.key, f.paid, f.mode); return r; }); after(() => online.closeOpen(h.gym, f.memberId)); return done; });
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
const list = (items: unknown, what: string) => {
  const l = [...new Set((Array.isArray(items) ? items : []).map((x) => clean(x, 40)).filter((x) => x.length > 1 && x.toLowerCase() !== "other"))];
  if (!l.length || l.length > 12) throw new Stop(`Keep between 1 and 12 ${what}.`);
  return l;
};
const within = (n: unknown, from: number, to: number, what: string) => { if (!Number.isInteger(n) || (n as number) < from || (n as number) > to) throw new Stop(`${what}: enter a number from ${from} to ${to}.`); return n as number; };
export const saveRules = async (slug: string, f: Pick<Settings, "absentAfterDays" | "graceDays" | "repeatScanHours" | "discountReasons" | "expenseTypes">) => act(slug, owner, (h) => saveSettings(h, {
  absentAfterDays: within(f.absentAfterDays, 2, 60, "Absent after"), graceDays: within(f.graceDays, 0, 30, "Extra days"), repeatScanHours: within(f.repeatScanHours, 0, 12, "Second scan"),
  discountReasons: list(f.discountReasons, "discount reasons"), expenseTypes: list(f.expenseTypes, "expense types")
}));
export const saveMessages = async (slug: string, f: Record<MessageKey, string>) => act(slug, owner, (h) => {
  const messages = { ...h.settings.messages };
  for (const k of Object.keys(messages) as MessageKey[]) {
    const text = cleanText(f[k], 600);
    if (text.length < 5) throw new Stop("A message can't be empty.");
    if ((k === "joined" || k === "resend") && !text.includes("{link}")) throw new Stop("Keep {link} in the welcome and QR messages. Without it the member won't get their QR.");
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

/* The gym's free website */
const link = (text: unknown, hosts: RegExp, what: string) => {
  const t = clean(text, 400); if (!t) return "";
  try { const u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t); if (hosts.test(u.hostname)) return "https://" + u.host + u.pathname + u.search; } catch {}
  throw new Stop(what);
};
export const saveSite = async (slug: string, f: Site, request: boolean) => act(slug, owner, async (h) => {
  const site = { about: cleanText(f.about, 600), address: clean(f.address, 200),
    map: link(f.map, /(^|\.)(google\.(com|[a-z]{2}|com?\.[a-z]{2})|goo\.gl)$/i, "Paste the link from Google Maps."), instagram: link(f.instagram, /(^|\.)instagram\.com$/i, "Paste your Instagram page's link.") };
  await sql`update gyms set site = ${sql.json(site)} where id = ${h.gym.id}`;
  if (!request || h.gym.site_status !== "none") return;
  if (h.may.trial) throw new Stop("Your details are saved. The free website starts with the Basic plan, so book a demo first.");
  await sql`update gyms set site_status = 'requested' where id = ${h.gym.id}`;
  await a.addRequest("website", { gymId: h.gym.id, name: h.owner.name, phone: h.owner.phone, gymName: h.gym.name, note: `Preview: ${a.siteOf(h.gym)}` });
});
export const addPhoto = async (slug: string, dataUrl: string) => act(slug, owner, async (h) => {
  const image = a.readImage(dataUrl, 900);
  await h.db(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${h.gym.id}))`; // one at a time, so several uploads at once can't pass the limit
    if ((await tx`select id from images where kind = 'photo'`).length >= 6) throw new Stop("You can have up to 6 photos.");
    await tx`insert into images (gym_id, kind, type, data) values (${h.gym.id}, 'photo', ${image.type}, ${image.data})`;
  });
});
export const removePhoto = async (slug: string, id: string) => act(slug, owner, (h) => h.db((tx) => { if (!s.isId(id)) throw new Stop("This photo can't be found."); return tx`delete from images where id = ${id} and kind = 'photo'`; }).then(() => {}));
export const bookDemo = async (slug: string, note: string) => act(slug, { write: false }, (h) => a.addRequest("demo", { gymId: h.gym.id, name: h.owner.name, phone: h.owner.phone, gymName: h.gym.name, note }));
