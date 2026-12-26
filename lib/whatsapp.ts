// WhatsApp messages that send themselves, a Premium feature, through WhatsApp's official Cloud API.
// Messages wait in the `messages` table. A small job (lib/jobs.ts) sends them, and WhatsApp tells us at /api/whatsapp what happened.
import { createHmac, timingSafeEqual } from "node:crypto";
import { inGym, sql, type Tx } from "./db";
import { SITE_URL } from "./brand";
import { AUTO, addDays, cleanPhone, dayOf, extras, firstName, followLists, fullSettings, hourNow, isFrozen, longDate, type AutoKey, type Member } from "./rules";
import { getMember, getMembers, getReminded, isId, markReminded, Stop } from "./store";
import { seal, unseal } from "./secret";
import type { Gym } from "./accounts";

const api = () => (process.env.WHATSAPP_API || "https://graph.facebook.com/v27.0").replace(/\/$/, "");
export const KINDS = Object.keys(AUTO) as AutoKey[];

/* The wordings. WhatsApp approves these once for each gym, so a change here needs a new name (…_v2). */
type Wording = { name: string; category: "utility" | "marketing"; text: string; example: string[]; button?: string };
export const WORDINGS: Record<AutoKey, Wording> = {
  joined: { name: "racklane_welcome_v1", category: "utility", button: "Open my pass", example: ["Asha", "Iron Yard Fitness", "Monthly", "30 January 2027"], text: "Hi {{1}}, welcome to {{2}}! Your {{3}} plan is valid until {{4}}. Open your pass below and show the QR at the gate to check in." },
  receipt: { name: "racklane_receipt_v1", category: "utility", button: "Open my pass", example: ["Asha", "Iron Yard Fitness", "1,500", "UPI", "Monthly", "30 January 2027"], text: "Hi {{1}}, {{2}} has received your payment of ₹{{3}} by {{4}}. Your {{5}} plan is valid until {{6}}. Thank you." },
  due: { name: "racklane_due_v1", category: "utility", button: "See details", example: ["Asha", "500", "Monthly", "Iron Yard Fitness"], text: "Hi {{1}}, a payment of ₹{{2}} is pending on your {{3}} plan at {{4}}. Open the link below for the details." },
  expiring: { name: "racklane_ending_v1", category: "utility", button: "See my plan", example: ["Asha", "Monthly", "Iron Yard Fitness", "30 January 2027"], text: "Hi {{1}}, your {{2}} plan at {{3}} ends on {{4}}. Renew before then to keep training without a break." },
  absent: { name: "racklane_miss_you_v1", category: "marketing", example: ["Asha", "Iron Yard Fitness", "20 January 2027"], text: "Hi {{1}}, we haven't seen you at {{2}} since {{3}}. Is everything okay? Reply here and we'll help you get back." }
};
const FOOTER = "Reply STOP to stop these messages.";
export const showWords = (kind: AutoKey, words: string[]) => WORDINGS[kind].text.replace(/\{\{(\d)\}\}/g, (all, n) => words[n - 1] ?? all);

/* Talking to WhatsApp */
class WaError extends Error { constructor(public code: number, message: string, public sure: boolean) { super(message); } }
async function call(token: string, method: "GET" | "POST", path: string, body?: object) {
  let r: Response;
  try { r = await fetch(api() + path, { method, headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12_000), redirect: "error" }); }
  // `sure` means the message certainly didn't go out. After a timeout nobody knows, so it is never sent again.
  catch (e) { const code = (e as { cause?: { code?: string } }).cause?.code ?? ""; throw new WaError(0, "WhatsApp couldn't be reached.", ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(code)); }
  const data = await r.json().catch(() => null) as Record<string, any> | null;
  if (!r.ok || !data || data.error) throw new WaError(Number(data?.error?.code) || r.status, String(data?.error?.error_data?.details || data?.error?.error_user_msg || data?.error?.message || `Error ${r.status}`).slice(0, 300), Boolean(data?.error));
  return data;
}
const SLOW_DOWN = [4, 80007, 130429, 131056], ACCOUNT = [10, 190, 200, 368, 131031, 131042, 133010];
const accountProblem = (code: number) => code === 131042 ? "Add a payment method in your WhatsApp Business account. Messages can't go out until then." : code === 368 || code === 131031 ? "WhatsApp has limited this account. Check it in WhatsApp Manager." : "WhatsApp needs connecting again. Please contact us.";
const explain = (code: number, text = "") => ({ 0: "We couldn't confirm this one went out, so it wasn't sent again.", 131026: "This number isn't on WhatsApp, or can't get messages.", 131030: "This number isn't on WhatsApp's test list.", 131049: "WhatsApp held this back to limit how many messages they get.", 131050: "They've stopped messages from businesses.", 130403: "They've blocked the gym's number.", 132001: "WhatsApp hasn't approved this wording yet.", 132015: "WhatsApp has paused this wording." } as Record<number, string>)[code] ?? `WhatsApp couldn't send it (${code}). ${text}`.trim().slice(0, 200);

type Link = { wa_phone_id: string; wa_account_id: string; wa_token: string | null };
const tokenOf = (l: Pick<Link, "wa_token">) => { let t = process.env.WHATSAPP_TOKEN; if (l.wa_token) try { t = unseal(l.wa_token); } catch { throw new WaError(190, "The saved token can't be read.", true); } if (!t) throw new Stop("Enter the gym's WhatsApp token."); return t; };
const linkOf = async (gymId: string) => (await sql<Link[]>`select wa_phone_id, wa_account_id, wa_token from connections where gym_id = ${gymId} and wa_phone_id is not null`)[0];

/* Connecting, from the admin page */
export async function connectWhatsApp(gymId: string, f: { phoneId: string; accountId: string; token: string }) {
  const phoneId = String(f.phoneId).trim(), accountId = String(f.accountId).trim(), token = String(f.token ?? "").trim();
  if (!/^\d{5,25}$/.test(phoneId) || !/^\d{5,25}$/.test(accountId)) throw new Stop("Both IDs are numbers. Copy them from WhatsApp Manager.");
  if (!isId(gymId) || !(await sql`select 1 from gyms where id = ${gymId} and plan = 'premium'`).length) throw new Stop("WhatsApp messages come with Premium.");
  const saved = token ? seal(token) : null, use = tokenOf({ wa_token: saved });
  let number = "";
  try {
    const list = await call(use, "GET", `/${accountId}/phone_numbers?fields=id,display_phone_number&limit=100`), mine = (list.data as { id: string; display_phone_number: string }[] | undefined)?.find((p) => p.id === phoneId);
    if (!mine) throw new Stop("This phone number doesn't belong to that WhatsApp account.");
    number = mine.display_phone_number;
    await call(use, "POST", `/${accountId}/subscribed_apps`);
  } catch (e) { if (e instanceof WaError) throw new Stop(e.code === 0 ? "WhatsApp couldn't be reached. Please try again." : `WhatsApp said no: ${e.message}`); throw e; }
  try {
    await sql`insert into connections (gym_id, wa_phone_id, wa_account_id, wa_token) values (${gymId}, ${phoneId}, ${accountId}, ${saved})
      on conflict (gym_id) do update set wa_phone_id = excluded.wa_phone_id, wa_account_id = excluded.wa_account_id, wa_token = excluded.wa_token, wa_checked_at = null`;
  } catch (e) { if ((e as { constraint_name?: string }).constraint_name === "connections_wa_phone_id_key") throw new Stop("Another gym already uses this number."); throw e; }
  await sql`update gyms set wa_number = ${number}, wa_ready = '{}', wa_problem = null where id = ${gymId}`;
  await askApproval(gymId);
  return number;
}
export async function disconnectWhatsApp(gymId: string) {
  if (!isId(gymId)) throw new Stop("This gym can't be found.");
  await sql`update connections set wa_phone_id = null, wa_account_id = null, wa_token = null, wa_checked_at = null where gym_id = ${gymId}`;
  await sql`update gyms set wa_number = null, wa_ready = '{}', wa_problem = null where id = ${gymId}`;
  await sql`update messages set status = 'skipped', problem = 'WhatsApp was disconnected.' where gym_id = ${gymId} and status = 'waiting'`;
}
// Sends any wording WhatsApp doesn't have yet for approval, and remembers which ones are ready to use.
export async function askApproval(gymId: string) {
  const l = await linkOf(gymId); if (!l) return;
  const token = tokenOf(l);
  await sql`update connections set wa_checked_at = now() where gym_id = ${gymId}`;
  try {
    const have = new Map(((await call(token, "GET", `/${l.wa_account_id}/message_templates?fields=name,status&limit=250`)).data as { name: string; status: string }[] ?? []).map((t) => [t.name, String(t.status).toUpperCase()]));
    for (const k of KINDS) if (!have.has(WORDINGS[k].name)) {
      const w = WORDINGS[k], t = await call(token, "POST", `/${l.wa_account_id}/message_templates`, { name: w.name, language: "en", category: w.category, parameter_format: "positional", components: [
        { type: "body", text: w.text, example: { body_text: [w.example] } }, { type: "footer", text: FOOTER },
        ...(w.button ? [{ type: "buttons", buttons: [{ type: "url", text: w.button, url: `${SITE_URL}/p/{{1}}`, example: [`${SITE_URL}/p/ABCDEFGH2345`] }] }] : [])] });
      have.set(w.name, String(t.status ?? "PENDING").toUpperCase());
    }
    await sql`update gyms set wa_ready = ${KINDS.filter((k) => have.get(WORDINGS[k].name) === "APPROVED")}, wa_problem = null where id = ${gymId}`;
  } catch (e) { if (!(e instanceof WaError)) throw e; await sql`update gyms set wa_problem = ${ACCOUNT.includes(e.code) ? accountProblem(e.code) : `WhatsApp couldn't check the wordings: ${e.message}`.slice(0, 300)} where id = ${gymId}`; }
}

/* Adding to the queue */
type For = Pick<Gym, "id" | "name" | "settings" | "plan" | "paused" | "wa_number" | "wa_ready" | "pay_key">;
const sends = (g: For, k: AutoKey) => { const auto = fullSettings(g.settings).auto; return extras(g).whatsapp && auto.agreed && auto[k] && g.wa_ready.includes(k); };
// Welcomes and receipts answer something the member just did, so they only wait if it's night.
const daytime = (now: Date) => { const h = hourNow(now), at = (day: string) => new Date(`${day}T06:00:00+05:30`), day = dayOf(now); return h < 6 ? at(day) : h >= 22 ? at(addDays(day, 1)) : now; };
async function add(tx: Tx, g: For, k: AutoKey, m: Member, ref: string, words: string[], sendAfter: Date) {
  if (!m.phone || m.whatsapp_off) return false;
  return (await tx`insert into messages (gym_id, member_id, kind, ref, phone, words, send_after) values (${g.id}, ${m.id}, ${k}, ${ref}, ${m.phone}, ${tx.json(words)}, ${sendAfter}) on conflict do nothing returning id`).length > 0;
}
export async function queueWelcome(tx: Tx, g: For, memberId: string, now = new Date()) {
  const m = sends(g, "joined") && (await getMember(tx, memberId));
  if (m) await add(tx, g, "joined", m, m.id, [firstName(m.name), g.name, m.plan_name, longDate(m.ends)], daytime(now));
}
// True when the receipt will go out by itself, so nobody has to send it.
export async function queueReceipt(tx: Tx, g: For, memberId: string, ref: string, amount: number, mode: string, now = new Date()) {
  const m = amount > 0 && sends(g, "receipt") && (await getMember(tx, memberId));
  return m ? add(tx, g, "receipt", m, ref, [firstName(m.name), g.name, amount.toLocaleString("en-IN"), mode === "Online" ? "online payment" : mode, m.plan_name, longDate(m.ends)], daytime(now)) : false;
}
// Reminders go out between 10 am and 7 pm. Each has a short window, so switching them on doesn't message everyone with an old balance.
export async function queueReminders(g: For, now = new Date()) {
  const hour = hourNow(now); if (hour < 10 || hour >= 19 || !(["due", "expiring", "absent"] as const).some((k) => sends(g, k))) return 0;
  const day = dayOf(now), absent = fullSettings(g.settings).absentAfterDays;
  return inGym(g.id, async (tx) => {
    const lists = followLists(await getMembers(tx), day, absent), byHand = new Set(await getReminded(tx, day)); let n = 0;
    const put = async (k: "due" | "expiring" | "absent", from: number, to: number, ref: (m: Member) => string, words: (m: Member) => string[]) => {
      if (!sends(g, k)) return;
      for (const { member: m, days } of lists[k]) if (days >= from && days <= to && !byHand.has(`${k}-${m.id}`) && (await add(tx, g, k, m, ref(m), words(m), now))) { await markReminded(tx, day, m.id, k); n++; }
    };
    await put("due", 3, 9, (m) => `${m.id}:${m.due_since}`, (m) => [firstName(m.name), m.due.toLocaleString("en-IN"), m.plan_name, g.name]);
    await put("expiring", 0, 3, (m) => `${m.id}:${m.ends}`, (m) => [firstName(m.name), m.plan_name, g.name, longDate(m.ends)]);
    await put("absent", absent, absent + 6, (m) => `${m.id}:${m.seen_on ?? m.joined_on}`, (m) => [firstName(m.name), g.name, longDate(m.seen_on ?? m.joined_on)]);
    return n;
  });
}

/* Sending */
type Waiting = { id: string; gym_id: string; member_id: string; kind: AutoKey; ref: string; phone: string; words: string[]; tries: number; created_at: Date };
// Takes messages out of the queue before sending, so two copies of the app can't send the same one.
export async function sendWaiting(now = new Date(), only?: string) {
  await sql`update messages set status = 'failed', problem = ${explain(0)} where status = 'sending' and claimed_at < now() - interval '10 minutes'`;
  let sent = 0;
  for (let round = 0; round < 20; round++) {
    const batch = await sql<Waiting[]>`update messages set status = 'sending', tries = tries + 1, claimed_at = now() where id in (
      select m.id from messages m join gyms g on g.id = m.gym_id where m.status = 'waiting' and m.send_after <= ${now} ${only ? sql`and m.gym_id = ${only}` : sql``}
      order by m.send_after limit 10 for update of m skip locked) returning id, gym_id, member_id, kind, ref, phone, words, tries, created_at`;
    if (!batch.length) break;
    sent += (await Promise.all(batch.map((m) => sendOne(m, now)))).filter(Boolean).length;
  }
  return sent;
}
// Things can change while a message waits, so it is checked once more just before it goes.
async function stillRight(g: Gym, m: Waiting, now: Date) {
  if (now.getTime() - m.created_at.getTime() > 864e5) return "It waited more than a day, so it wasn't sent.";
  if (!sends(g, m.kind)) return "These messages were switched off.";
  const who = await inGym(g.id, (tx) => getMember(tx, m.member_id));
  if (!who || who.whatsapp_off) return "They asked for no messages.";
  if (m.kind === "due" && !who.due) return "They had already paid.";
  if (m.kind === "expiring" && m.ref !== `${who.id}:${who.ends}`) return "Their end date has changed.";
  if ((m.kind === "expiring" || m.kind === "absent") && isFrozen(who, dayOf(now))) return "Their plan is frozen.";
  if (m.kind === "absent" && m.ref !== `${who.id}:${who.seen_on ?? who.joined_on}`) return "They had already come in.";
  return "";
}
async function sendOne(m: Waiting, now: Date) {
  try {
    const [g] = await sql<Gym[]>`select * from gyms where id = ${m.gym_id}`, why = await stillRight(g, m, now), l = await linkOf(g.id);
    if (why || !l) { await sql`update messages set status = 'skipped', problem = ${why || "WhatsApp was disconnected."} where id = ${m.id}`; return false; }
    const w = WORDINGS[m.kind], [{ code }] = await sql`select code from members where id = ${m.member_id}`;
    const r = await call(tokenOf(l), "POST", `/${l.wa_phone_id}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to: `+91${m.phone}`, type: "template", template: { name: w.name, language: { code: "en" }, components: [
      { type: "body", parameters: m.words.map((text) => ({ type: "text", text })) }, ...(w.button ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }] : [])] } });
    await sql`update messages set status = 'sent', wa_id = ${r.messages?.[0]?.id ?? null}, problem = null where id = ${m.id}`;
    if (g.wa_problem) await sql`update gyms set wa_problem = null where id = ${g.id}`;
    return true;
  } catch (e) {
    if (!(e instanceof WaError)) { console.error(e); await sql`update messages set status = 'failed', problem = ${explain(0)} where id = ${m.id}`; return false; }
    const wait = ACCOUNT.includes(e.code) ? 60 : SLOW_DOWN.includes(e.code) || (e.code === 0 && e.sure) ? 5 * m.tries : 0;
    if (ACCOUNT.includes(e.code)) await sql`update gyms set wa_problem = ${accountProblem(e.code)} where id = ${m.gym_id}`;
    if (wait && m.tries < 6) await sql`update messages set status = 'waiting', problem = ${explain(e.code === 0 ? 131000 : e.code, e.message)}, send_after = ${new Date(now.getTime() + wait * 6e4)} where id = ${m.id}`;
    else await sql`update messages set status = 'failed', problem = ${explain(e.code, e.message)} where id = ${m.id}`;
    return false;
  }
}

/* What WhatsApp tells us */
export function realCall(body: string, signature: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET; if (!secret || !signature?.startsWith("sha256=")) return false;
  const got = Buffer.from(signature.slice(7), "hex"), want = createHmac("sha256", secret).update(body).digest();
  return got.length === want.length && timingSafeEqual(got, want);
}
const STEP: Record<string, string[]> = { sent: ["sending"], delivered: ["sending", "sent"], read: ["sending", "sent", "delivered"], failed: ["sending", "sent"] };
export async function heard(data: any) {
  for (const entry of data?.entry ?? []) for (const { field, value } of entry?.changes ?? []) {
    if (field === "message_template_status_update") { const [c] = await sql`select gym_id from connections where wa_account_id = ${String(entry.id)}`; if (c) await sql`update connections set wa_checked_at = null where wa_account_id = ${String(entry.id)}`; continue; }
    if (field !== "messages") continue;
    const [c] = await sql`select gym_id from connections where wa_phone_id = ${String(value?.metadata?.phone_number_id ?? "")}`; if (!c) continue;
    for (const s of value.statuses ?? []) if (STEP[s?.status]) {
      const code = Number(s.errors?.[0]?.code) || 0;
      // News can arrive out of order. A message that was read never goes back to delivered.
      await sql`update messages set status = ${s.status}, problem = ${s.status === "failed" ? explain(code || 131000, s.errors?.[0]?.title) : null} where gym_id = ${c.gym_id} and wa_id = ${String(s.id)} and status in ${sql(STEP[s.status])}`;
      if (s.status === "failed" && ACCOUNT.includes(code)) await sql`update gyms set wa_problem = ${accountProblem(code)} where id = ${c.gym_id}`;
    }
    for (const m of value.messages ?? []) {
      const said = String(m?.text?.body ?? m?.button?.text ?? "").trim().toLowerCase().replace(/[.!]+$/, ""), phone = cleanPhone(String(m?.from ?? ""));
      if (phone.length === 10 && ["stop", "stop all", "unsubscribe", "start"].includes(said)) await sql`update members set whatsapp_off = ${said !== "start"} where gym_id = ${c.gym_id} and phone = ${phone}`;
    }
  }
}

/* For the owner's settings */
export type Sent = { id: string; name: string; member_id: string; kind: AutoKey; status: string; problem: string | null; created_at: Date };
export const recentMessages = (tx: Tx) => tx<Sent[]>`select m.id, p.name, m.member_id, m.kind, m.status, m.problem, m.created_at from messages m join members p on p.id = m.member_id order by m.created_at desc limit 40`;
export const messageCounts = async (tx: Tx, day: string) => (await tx<{ sent: number; failed: number }[]>`select count(*) filter (where status in ('sent', 'delivered', 'read'))::int as sent, count(*) filter (where status = 'failed')::int as failed from messages where created_at >= (${day.slice(0, 7) + "-01"}::date::timestamp at time zone 'Asia/Kolkata')`)[0];
