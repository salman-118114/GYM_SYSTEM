// Small rules shared by the server and the screens. Nothing here touches the database.
export const rupees = (n: number) => (n < 0 ? "−" : "") + "₹" + Math.abs(n).toLocaleString("en-IN");
export const plural = (n: number, word: string, many = word + "s") => `${n.toLocaleString("en-IN")} ${n === 1 ? word : many}`;
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ([...parts[0]][0] + (parts.length > 1 ? [...parts.at(-1)!][0] : "")).toUpperCase();
};
export const firstName = (name: string) => name.split(" ")[0];
export const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (all, key) => String(values[key] ?? all));

/* Dates. A day is always text such as "2026-12-24", in Indian time. */
export const dayOf = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export const today = () => dayOf(new Date());
const utc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
export const addDays = (day: string, n: number) => new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 864e5);
const show = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...options }).format(utc(day));
export const longDate = (day: string) => show(day, { day: "numeric", month: "long", year: "numeric" });
export const shortDate = (day: string) => show(day, { day: "numeric", month: "short" });
export const weekDate = (day: string) => show(day, { weekday: "long", day: "numeric", month: "long" });
export const monthName = (month: string) => show(month + "-01", { month: "long" });
export const monthBefore = (month: string) => addDays(month + "-01", -1).slice(0, 7);
export const monthAfter = (month: string) => addDays(month + "-01", 32).slice(0, 7);
export const clock = (at: Date | string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(at));
export const clockText = (time: string) => { const [h, m] = time.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
// Minutes after midnight in India, and back to words.
export const minuteOf = (at: Date) => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at).split(":").map(Number); return h * 60 + m; };
export const minuteText = (at: number) => clockText(`${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`);
export const endsWhen = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);
export const isDay = (day: unknown): day is string => typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(utc(day)) && new Date(utc(day)).toISOString().slice(0, 10) === day;

/* What people type */
export const clean = (text: unknown, max = 200) => (typeof text === "string" ? text : "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().replace(/\s+/g, " ").slice(0, max);
// Longer text keeps its line breaks, but hidden control characters from copied text are dropped.
export const cleanText = (text: unknown, max: number) => (typeof text === "string" ? text : "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").trim().slice(0, max);
export const cleanPhone = (text: unknown) => (typeof text === "string" ? text : "").replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
export const wholeNumber = (text: string) => { const t = text.replace(/[,\s₹]/g, ""); return /^\d{1,9}$/.test(t) ? Number(t) : NaN; };
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
// "meera pillai" becomes "Meera Pillai". Names that already have a capital letter are left as typed.
export const personName = (t: string) => { const n = clean(t, 80); return n === n.toLowerCase() ? n.replace(/(^|[\s.])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()) : n; };
export const nameProblem = (name: string) => (!name ? "Enter the name." : name.length > 60 ? "This name is too long." : NAME.test(name) ? "" : "Use letters only in the name.");
export const phoneProblem = (phone: string) => (/^[6-9]\d{9}$/.test(phone) ? "" : "Enter a 10-digit mobile number.");
export const emailProblem = (email: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200 ? "" : "Enter an email address, such as name@gmail.com.");
export const passwordProblem = (p: string) => (p.length < 8 ? "Use at least 8 characters." : p.length > 200 ? "This password is too long." : "");
export const waLink = (phone: string, text: string) => `https://wa.me/${phone ? (phone.length === 10 ? "91" + phone : phone) : ""}?text=${encodeURIComponent(text)}`;

export const MODES = ["UPI", "Cash", "Card"] as const;
export type Mode = (typeof MODES)[number];
export const EXPENSE_MODES = [...MODES, "Bank"] as const;
export const SOURCES = ["Walk-in", "Phone call", "Instagram", "Google", "A member", "Other"] as const;
export const LOST = ["Too costly", "Too far", "Joined another gym", "Not interested now", "Doesn't answer"] as const;

/* GST. Gym memberships are charged at 5%, half to the centre and half to the state, and prices already include it. */
export const GST_RATE = 5, GST_SAC = "999723";
// Half of the tax inside a price, in paise. Both halves are always equal, so the bill adds up to the paisa.
export const gstIn = (total: number) => Math.round((total * 100 * GST_RATE) / 2 / (100 + GST_RATE));
// India's financial year, April to March: "26-27".
export const yearOf = (day: string) => { const y = Number(day.slice(2, 4)) - (day.slice(5, 7) < "04" ? 1 : 0); return `${String(y).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}`; };
// The last letter of a GST number is worked out from the others, so a typing mistake is caught here.
export function gstinProblem(gstin: string) {
  const wrong = "Check the GST number. It has 15 letters and numbers, such as 36ABCDE1234F1Z5.";
  if (!/^(0[1-9]|[12]\d|3[0-8]|97)[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return wrong;
  const L = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", sum = [...gstin.slice(0, 14)].reduce((t, c, i) => { const v = L.indexOf(c) * (i % 2 ? 2 : 1); return t + Math.floor(v / 36) + (v % 36); }, 0);
  return L[(36 - (sum % 36)) % 36] === gstin[14] ? "" : wrong;
}

/* What each gym can change */
export type ListKey = "due" | "expiring" | "ended" | "slowing" | "absent";
export type MessageKey = ListKey | "joined" | "resend" | "receipt" | "enquiry" | "training";
export type Settings = {
  absentAfterDays: number; graceDays: number; repeatScanHours: number; bigDiscount: number;
  discountReasons: string[]; expenseTypes: string[];
  messages: Record<MessageKey, string>;
  freezeMostDays: number; freezeReasons: string[]; trainers: string[];
  bill: { gstin: string; legalName: string; address: string };
  alertsCleared: string[];
  plansChecked: boolean; gateOpened: boolean; checklistHidden: boolean;
  auto: Record<AutoKey | "agreed", boolean>;
};
/* Premium. WhatsApp messages the app can send by itself, and what a staff login may do. */
export const AUTO = { joined: "Welcome, with QR", receipt: "Payment receipt", due: "Payment pending", expiring: "Plan ending soon", absent: "We miss you" } as const;
export type AutoKey = keyof typeof AUTO;
export const RIGHTS = { pay: ["Take payments", "Add members, collect dues, renew, add expenses and close the cash"], discount: ["Give discounts", "Lower a price, with a reason"], reports: ["See reports", "Profit, expenses and monthly figures"] } as const;
export type Right = keyof typeof RIGHTS;
export const START_SETTINGS: Settings = {
  absentAfterDays: 7, graceDays: 0, repeatScanHours: 2, bigDiscount: 20,
  discountReasons: ["Student", "Friend or family", "Festival offer", "Couple or group"],
  expenseTypes: ["Salaries", "Rent", "Electricity", "Repairs", "Supplies"],
  freezeMostDays: 30, freezeReasons: ["Travelling", "Injury or illness", "Exams or work"], trainers: [],
  bill: { gstin: "", legalName: "", address: "" },
  messages: {
    joined: "Hi {first}, welcome to {gym}! Your {plan} plan is valid until {date}. Show this QR at the gate to check in: {link}",
    resend: "Hi {first}, here is your check-in QR for {gym}. Open this link and show it at the gate: {link}",
    due: "Hi {first}, ₹{amount} is pending on your {plan} plan at {gym}. You can pay by UPI or at the desk. Thanks!",
    expiring: "Hi {first}, your {plan} plan at {gym} ends {when}. Renew for ₹{amount} and keep your streak going.",
    slowing: "Hi {first}, we've seen less of you at {gym} lately. Is everything okay? If your timings or workout need a change, tell us and we'll help.",
    absent: "Hi {first}, we haven't seen you at {gym} for {days} days. Everything okay? Tell us when you're coming and we'll plan a session.",
    ended: "Hi {first}, your {plan} plan at {gym} ended on {date}. Come back any time: it is ₹{amount} to start again.",
    receipt: "Hi {first}, {gym} has received your payment of ₹{amount}. Here is your receipt: {link}",
    enquiry: "Hi {first}, thanks for asking about {gym}. Would you like to come in for a look around? Tell me a good time.",
    training: "Hi {first}, the last day of your personal training with {trainer} at {gym} is {date}. Shall we book the next month?"
  },
  alertsCleared: [],
  plansChecked: false, gateOpened: false, checklistHidden: false,
  auto: { joined: false, receipt: false, due: false, expiring: false, absent: false, agreed: false }
};
export const fullSettings = (saved: Partial<Settings> | null | undefined): Settings => ({ ...START_SETTINGS, ...saved, messages: { ...START_SETTINGS.messages, ...saved?.messages }, bill: { ...START_SETTINGS.bill, ...saved?.bill }, auto: { ...START_SETTINGS.auto, ...saved?.auto } });
export const START_PLANS = [
  { name: "Monthly", days: 30, price: 1500 }, { name: "Quarterly", days: 90, price: 4000 },
  { name: "Half-yearly", days: 180, price: 7000 }, { name: "Yearly", days: 365, price: 12000 }
];
export const KIND: Record<string, string> = { demo: "Call request", premium: "Premium", custom: "Custom app", website: "Wants a website", password: "New password" };

/* Trial and plans. A gym that can't write can still look at and download everything. */
export type GymPlan = "trial" | "basic" | "premium";
export function access(gym: { plan: GymPlan; trial_ends_at: Date; paused: boolean }, now = new Date()) {
  const left = gym.trial_ends_at.getTime() - now.getTime();
  const trial = gym.plan === "trial";
  return { trial, paused: gym.paused, canWrite: !gym.paused && (!trial || left > 0), daysLeft: trial ? Math.max(left > 0 ? 1 : 0, Math.ceil((left - 6e4) / 864e5)) : null };
}
// What a gym on Premium has switched on. Back on Basic, all of it stops and the records stay.
export type Extra = { plan: GymPlan; paused: boolean; wa_number: string | null; wa_ready: string[]; pay_key: string | null };
export const extras = (g: Extra) => { const premium = g.plan === "premium", on = premium && !g.paused; return { premium, whatsapp: on && Boolean(g.wa_number), pay: on && Boolean(g.pay_key) }; };
export const profitOf = (f: { collected: number; spent: number; refunded: number }) => f.collected - f.spent - f.refunded;
export const hourNow = (now = new Date()) => (now.getUTCHours() + Math.floor((now.getUTCMinutes() + 330) / 60)) % 24;

/* Members */
// Members keep a plan the gym has since removed, so they are counted together under one name.
export function byPlan(plans: { id: string; name: string }[], active: { plan_id: string }[]): [string, number][] {
  const rows = plans.map((p) => [p.name, active.filter((m) => m.plan_id === p.id).length] as [string, number]), rest = active.length - rows.reduce((t, r) => t + r[1], 0);
  return rest ? [...rows, ["Plans you removed", rest]] : rows;
}
export type Member = {
  id: string; name: string; phone: string; code: string; joined_on: string;
  plan_id: string; plan_name: string; ends: string; due: number; due_since: string | null; seen_on: string | null; whatsapp_off: boolean;
  freeze_from: string | null; freeze_to: string | null; // the newest freeze, even when it is over
  pt_plan_id: string | null; pt_plan: string | null; pt_trainer: string | null; pt_ends: string | null; // the newest personal training
};
export type Frozen = Partial<Pick<Member, "freeze_from" | "freeze_to">>;
// Frozen from the first day up to the day before they are back.
export const isFrozen = (m: Frozen, day: string) => Boolean(m.freeze_from && m.freeze_to && m.freeze_from <= day && day < m.freeze_to);
export const freezeAhead = (m: Frozen, day: string) => Boolean(m.freeze_from && m.freeze_to && day < m.freeze_from && m.freeze_from < m.freeze_to);
// Days of the plan still to use. They stand still while a plan is frozen.
export const daysLeft = (m: Pick<Member, "ends"> & Frozen, day: string) => daysBetween(isFrozen(m, day) ? m.freeze_to! : day, m.ends);
export type Tone = "good" | "warn" | "bad";
export function statusOf(m: Pick<Member, "ends" | "due"> & Frozen, day: string, graceDays: number): { kind: Tone; text: string } {
  if (isFrozen(m, day)) return { kind: "warn", text: `Frozen until ${shortDate(m.freeze_to!)}` };
  const left = daysBetween(day, m.ends);
  if (left < -graceDays) return { kind: "bad", text: `Expired ${plural(-left, "day")} ago` };
  if (m.due) return { kind: "warn", text: `${rupees(m.due)} due` };
  if (left < 0) return { kind: "warn", text: `Ended ${plural(-left, "day")} ago` };
  if (left <= 7) return { kind: "warn", text: `Ends ${endsWhen(left)}` };
  return { kind: "good", text: "Active" };
}
// How much of the plan is left, from 0 to 1, for the ring around a member.
export const planLeft = (m: Pick<Member, "ends" | "plan_id"> & Frozen, day: string, plans: { id: string; days: number }[]) => { const left = daysLeft(m, day); return left < 0 ? 0 : Math.min(1, (left + 1) / (plans.find((p) => p.id === m.plan_id)?.days ?? 30)); };
// Matches the start of any part of a name, or part of a mobile number.
export function finds(typed: string) {
  const t = typed.trim().toLowerCase(), digits = t.replace(/\D/g, "");
  return (m: { name: string; phone: string }) => !t || m.name.toLowerCase().split(" ").some((_, i, all) => all.slice(i).join(" ").startsWith(t)) || (digits.length > 2 && m.phone.includes(digits));
}
// Plans can be renewed in their last 7 days, or any time after they end. A frozen plan has to be running again first.
export const canRenew = (m: Pick<Member, "ends"> & Frozen, day: string) => !isFrozen(m, day) && daysBetween(day, m.ends) <= 7;
// Renewing early adds to the days left. After a plan has ended, the new one starts today.
export const renewedUntil = (m: Pick<Member, "ends">, day: string, planDays: number) => addDays(m.ends > day ? m.ends : day, planDays);

export type FollowRow = { member: Member; days: number; usual?: number };
export function followLists(members: Member[], day: string, absentAfter: number): Record<Exclude<ListKey, "slowing">, FollowRow[]> {
  const left = (m: Member) => daysBetween(day, m.ends);
  // Someone who has never checked in counts from the day they joined, and someone back from a freeze from the day it ended.
  const away = (m: Member) => Math.min(daysBetween(m.seen_on ?? m.joined_on, day), m.freeze_to && m.freeze_to <= day ? daysBetween(m.freeze_to, day) : Infinity);
  return {
    due: members.filter((m) => m.due > 0).map((m) => ({ member: m, days: daysBetween(m.due_since ?? day, day) })).sort((a, b) => b.days - a.days),
    expiring: members.filter((m) => !isFrozen(m, day) && left(m) >= 0 && left(m) <= 7).map((m) => ({ member: m, days: left(m) })).sort((a, b) => a.days - b.days),
    ended: members.filter((m) => left(m) < 0).map((m) => ({ member: m, days: -left(m) })).sort((a, b) => a.days - b.days),
    absent: members.filter((m) => !isFrozen(m, day) && left(m) >= 0 && away(m) >= absentAfter).map((m) => ({ member: m, days: away(m) })).sort((a, b) => b.days - a.days)
  };
}

// Members who still come, but half as often as they used to, or less. The last two weeks are compared with the four weeks before them.
// Days when nobody checked in at all don't count, so a holiday or a broken gate screen doesn't put everyone on the list.
export type Rhythm = { opened: { before: number; lately: number }; visits: { member_id: string; before: number; lately: number }[]; away: string[] };
export const RHYTHM = { lately: 14, before: 28, least: 8 };
export function slowingDown(members: Member[], r: Rhythm, day: string, absentAfter: number): { ready: boolean; rows: FollowRow[] } {
  if (r.opened.before < 14 || r.opened.lately < 7) return { ready: false, rows: [] };
  const seen = new Map(r.visits.map((v) => [v.member_id, v])), away = new Set(r.away), absent = new Set(followLists(members, day, absentAfter).absent.map((x) => x.member.id));
  const rows = members.flatMap((m) => {
    const v = seen.get(m.id); if (!v || v.before < RHYTHM.least || m.ends < day || away.has(m.id) || absent.has(m.id)) return [];
    const usual = (v.before / r.opened.before) * r.opened.lately;
    return v.lately <= usual / 2 ? [{ member: m, days: v.lately, usual: Math.round(usual) }] : [];
  });
  return { ready: true, rows: rows.sort((a, b) => b.usual - b.days - (a.usual - a.days)) };
}

// Excel runs cells that start with = + - or @ as formulas, so typed text gets a ' in front.
export const csv = (rows: (string | number)[][]) => "\ufeff" + rows.map((r) => r.map((v) => {
  const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${t.replace(/"/g, '""')}"`;
}).join(",")).join("\r\n");
