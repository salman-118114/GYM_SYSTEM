// Small rules shared by the server and the screens. Nothing here touches the database.
export const rupees = (n: number) => (n < 0 ? "−" : "") + "₹" + Math.abs(n).toLocaleString("en-IN");
export const plural = (n: number, word: string) => `${n.toLocaleString("en-IN")} ${word}${n === 1 ? "" : "s"}`;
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

/* What each gym can change */
export type ListKey = "due" | "expiring" | "ended" | "absent";
export type MessageKey = ListKey | "joined" | "resend";
export type Settings = {
  absentAfterDays: number; graceDays: number; repeatScanHours: number;
  discountReasons: string[]; expenseTypes: string[];
  messages: Record<MessageKey, string>;
  plansChecked: boolean; gateOpened: boolean; checklistHidden: boolean;
  auto: Record<AutoKey | "agreed", boolean>;
};
/* Premium. WhatsApp messages the app can send by itself, and what a staff login may do. */
export const AUTO = { joined: "Welcome, with QR", receipt: "Payment receipt", due: "Payment pending", expiring: "Plan ending soon", absent: "We miss you" } as const;
export type AutoKey = keyof typeof AUTO;
export const RIGHTS = { pay: ["Take payments", "Add members, collect dues, renew, add expenses and close the cash"], discount: ["Give discounts", "Lower a price, with a reason"], reports: ["See reports", "Profit, expenses and monthly figures"] } as const;
export type Right = keyof typeof RIGHTS;
export const START_SETTINGS: Settings = {
  absentAfterDays: 7, graceDays: 0, repeatScanHours: 2,
  discountReasons: ["Student", "Friend or family", "Festival offer", "Couple or group"],
  expenseTypes: ["Salaries", "Rent", "Electricity", "Repairs", "Supplies"],
  messages: {
    joined: "Hi {first}, welcome to {gym}! Your {plan} plan is valid until {date}. Show this QR at the gate to check in: {link}",
    resend: "Hi {first}, here is your check-in QR for {gym}. Open this link and show it at the gate: {link}",
    due: "Hi {first}, ₹{amount} is pending on your {plan} plan at {gym}. You can pay by UPI or at the desk. Thanks!",
    expiring: "Hi {first}, your {plan} plan at {gym} ends {when}. Renew for ₹{amount} and keep your streak going.",
    absent: "Hi {first}, we haven't seen you at {gym} for {days} days. Everything okay? Tell us when you're coming and we'll plan a session.",
    ended: "Hi {first}, your {plan} plan at {gym} ended on {date}. Come back any time: it is ₹{amount} to start again."
  },
  plansChecked: false, gateOpened: false, checklistHidden: false,
  auto: { joined: false, receipt: false, due: false, expiring: false, absent: false, agreed: false }
};
export const fullSettings = (saved: Partial<Settings> | null | undefined): Settings => ({ ...START_SETTINGS, ...saved, messages: { ...START_SETTINGS.messages, ...saved?.messages }, auto: { ...START_SETTINGS.auto, ...saved?.auto } });
export const START_PLANS = [
  { name: "Monthly", days: 30, price: 1500 }, { name: "Quarterly", days: 90, price: 4000 },
  { name: "Half-yearly", days: 180, price: 7000 }, { name: "Yearly", days: 365, price: 12000 }
];
export type Site = { about: string; address: string; map: string; instagram: string };
export const fullSite = (saved: Partial<Site> | null | undefined): Site => ({ about: "", address: "", map: "", instagram: "", ...saved });

/* Trial and plans. A gym that can't write can still look at and download everything. */
export type GymPlan = "trial" | "basic" | "premium";
export function access(gym: { plan: GymPlan; trial_ends_at: Date; paused: boolean }, now = new Date()) {
  const left = gym.trial_ends_at.getTime() - now.getTime();
  const trial = gym.plan === "trial";
  return { trial, paused: gym.paused, canWrite: !gym.paused && (!trial || left > 0), daysLeft: trial ? Math.max(left > 0 ? 1 : 0, Math.ceil((left - 6e4) / 864e5)) : null };
}
// What a gym on Premium has switched on. Back on Basic, all of it stops and the records stay.
export type Extra = { plan: GymPlan; paused: boolean; domain: string | null; domain_on: boolean; wa_number: string | null; wa_ready: string[]; pay_key: string | null };
export const extras = (g: Extra) => { const premium = g.plan === "premium", on = premium && !g.paused; return { premium, domain: premium && g.domain_on ? g.domain : null, whatsapp: on && Boolean(g.wa_number), pay: on && Boolean(g.pay_key) }; };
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
};
export type Tone = "good" | "warn" | "bad";
export function statusOf(m: Pick<Member, "ends" | "due">, day: string, graceDays: number): { kind: Tone; text: string } {
  const left = daysBetween(day, m.ends);
  if (left < -graceDays) return { kind: "bad", text: `Expired ${plural(-left, "day")} ago` };
  if (m.due) return { kind: "warn", text: `${rupees(m.due)} due` };
  if (left < 0) return { kind: "warn", text: `Ended ${plural(-left, "day")} ago` };
  if (left <= 7) return { kind: "warn", text: `Ends ${endsWhen(left)}` };
  return { kind: "good", text: "Active" };
}
// How much of the plan is left, from 0 to 1, for the ring around a member.
export const planLeft = (m: Pick<Member, "ends" | "plan_id">, day: string, plans: { id: string; days: number }[]) => { const left = daysBetween(day, m.ends); return left < 0 ? 0 : Math.min(1, (left + 1) / (plans.find((p) => p.id === m.plan_id)?.days ?? 30)); };
// Matches the start of any part of a name, or part of a mobile number.
export function finds(typed: string) {
  const t = typed.trim().toLowerCase(), digits = t.replace(/\D/g, "");
  return (m: { name: string; phone: string }) => !t || m.name.toLowerCase().split(" ").some((_, i, all) => all.slice(i).join(" ").startsWith(t)) || (digits.length > 2 && m.phone.includes(digits));
}
// Plans can be renewed in their last 7 days, or any time after they end.
export const canRenew = (m: Pick<Member, "ends">, day: string) => daysBetween(day, m.ends) <= 7;
// Renewing early adds to the days left. After a plan has ended, the new one starts today.
export const renewedUntil = (m: Pick<Member, "ends">, day: string, planDays: number) => addDays(m.ends > day ? m.ends : day, planDays);

export type FollowRow = { member: Member; days: number };
export function followLists(members: Member[], day: string, absentAfter: number): Record<ListKey, FollowRow[]> {
  const left = (m: Member) => daysBetween(day, m.ends);
  // Someone who has never checked in counts from the day they joined.
  const away = (m: Member) => daysBetween(m.seen_on ?? m.joined_on, day);
  return {
    due: members.filter((m) => m.due > 0).map((m) => ({ member: m, days: daysBetween(m.due_since ?? day, day) })).sort((a, b) => b.days - a.days),
    expiring: members.filter((m) => left(m) >= 0 && left(m) <= 7).map((m) => ({ member: m, days: left(m) })).sort((a, b) => a.days - b.days),
    ended: members.filter((m) => left(m) < 0).map((m) => ({ member: m, days: -left(m) })).sort((a, b) => a.days - b.days),
    absent: members.filter((m) => left(m) >= 0 && away(m) >= absentAfter).map((m) => ({ member: m, days: away(m) })).sort((a, b) => b.days - a.days)
  };
}

// Excel runs cells that start with = + - or @ as formulas, so typed text gets a ' in front.
export const csv = (rows: (string | number)[][]) => "\ufeff" + rows.map((r) => r.map((v) => {
  const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${t.replace(/"/g, '""')}"`;
}).join(",")).join("\r\n");
