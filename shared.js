// Used by every page: sample data store, gym choice, membership status and check-in rules.
const $ = (id) => document.getElementById(id);
const rupees = (n) => "₹" + n.toLocaleString("en-IN");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const initials = (name) => { const parts = name.split(" "); return (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : "")).toUpperCase(); };
// For anything staff type freely, before it goes into a page.
const esc = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const planNamed = (name) => GYMS[gymId].plans.find((p) => p.name === name);
function dateAfter(data, days) {
  const date = new Date(data.today + "T12:00:00");
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}
const endsWhen = (days) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);
const clock = (mins) => `${Math.floor(mins / 60) % 12 || 12}:${String(Math.floor(mins % 60)).padStart(2, "0")} ${mins < 720 ? "am" : "pm"}`;

// The demo day runs from 7:45 pm. When it reaches 10 pm the gym closes and the sample data starts fresh.
const OPENS_AT = 19 * 60 + 45, CLOSES_AT = 22 * 60;
// Each gym keeps its own data. Change the number whenever the shape of the sample data changes.
const storeKey = () => `gym-demo-4-${gymId}`;
try { ["gym-demo-1", "gym-demo-2", "gym-demo-3"].forEach((key) => localStorage.removeItem(key)); } catch {}
const memory = {}; // used when the browser blocks storage
const demoMinutes = (data) => OPENS_AT + (Date.now() - data.startedAt) / 60000;

function readData() {
  let data = memory[gymId];
  try { data = JSON.parse(localStorage.getItem(storeKey())); } catch {}
  if (!data || demoMinutes(data) >= CLOSES_AT) {
    data = { ...structuredClone(window.SAMPLE), startedAt: Date.now() };
    saveData(data);
  }
  return data;
}
function saveData(data) {
  memory[gymId] = data;
  try { localStorage.setItem(storeKey(), JSON.stringify(data)); } catch {}
}

// What the owner changed in Settings, on top of gyms.js.
const SETTINGS = "gym-settings-1";
const STARTING = structuredClone(GYMS);
function readSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS)) || {}; } catch { return {}; } }
function applySettings() {
  const saved = readSettings();
  for (const id in STARTING) {
    const start = structuredClone(STARTING[id]);
    GYMS[id] = { ...start, ...saved[id], messages: { ...start.messages, ...saved[id]?.messages } };
  }
}
function saveSettings(id, values) {
  const saved = readSettings();
  if (values) saved[id] = values; else delete saved[id];
  try { localStorage.setItem(SETTINGS, JSON.stringify(saved)); } catch { return false; }
  applySettings();
  return true;
}
applySettings();

let gymId = new URLSearchParams(location.search).get("gym");
if (!GYMS[gymId]) { try { gymId = localStorage.getItem("gym"); } catch {} }
if (!GYMS[gymId]) gymId = "iron";

// Owner sees everything. Front desk does not see profit, reports or settings.
// This only tidies the screen: real protection needs staff logins.
let role = "owner";
try { if (localStorage.getItem("role") === "desk") role = "desk"; } catch {}

const sum = (items) => items.reduce((total, item) => total + item.amount, 0);
const TODAY = new Date(SAMPLE.today + "T12:00:00");
const monthName = (back) => new Date(TODAY.getFullYear(), TODAY.getMonth() - back, 1).toLocaleDateString("en-IN", { month: "long" });
const onDay = (day) => `${day} ${TODAY.toLocaleDateString("en-IN", { month: "short" })}`;
// Reads what staff typed: "1,500" is 1500, anything that isn't a whole number is NaN.
const wholeNumber = (text) => { const t = text.replace(/[,\s]/g, ""); return /^\d+$/.test(t) ? Number(t) : NaN; };

// Letters from any language, spaces, dots, hyphens and apostrophes.
// Names are placed into every page as text, so symbols such as < and & must never get in.
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
const cleanName = (text) => text.trim().replace(/\s+/g, " ");
const cleanPhone = (text) => text.replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
const nameProblem = (name) => (!name ? "Enter the member's name." : NAME.test(name) ? "" : "Use letters only in the name.");
const phoneProblem = (phone) => (/^[6-9]\d{9}$/.test(phone) ? "" : "Enter a 10-digit mobile number.");
const waLink = (person, text) => `https://wa.me/${person.phone ? "91" + person.phone : ""}?text=${encodeURIComponent(text)}`;

// Members who need something, worked out fresh each time so no list can fall behind.
const asRow = (p, days) => ({ id: p.id, name: p.name, plan: p.plan, days, amount: planNamed(p.plan).price });
const LISTS = {
  due: (data) => data.due,
  expiring: (data) => data.people.filter((p) => p.endsIn >= 0 && p.endsIn <= 7).map((p) => asRow(p, p.endsIn)).sort((a, b) => a.days - b.days),
  absent: (data) => data.people.filter((p) => p.endsIn >= 0 && p.seen >= GYMS[gymId].rules.absentAfterDays).map((p) => asRow(p, p.seen)).sort((a, b) => b.days - a.days),
  ended: (data) => data.people.filter((p) => p.endsIn < 0).map((p) => asRow(p, -p.endsIn)).sort((a, b) => a.days - b.days)
};
const planCounts = (data) => GYMS[gymId].plans.map(({ name }) => ({ name, count: data.people.filter((p) => p.endsIn >= 0 && p.plan === name).length }));

// The cash drawer today: what it started with, what came in, what went out.
function drawer(data) {
  const day = Number(data.today.slice(8));
  const last = data.closings.find((c) => c.day < day);
  const opening = last ? last.leave : 0;
  const cashIn = sum(data.payments.filter((p) => p.mode === "Cash"));
  const cashOut = sum(data.expenses.filter((x) => x.mode === "Cash" && x.day === day));
  return { day, opening, cashIn, cashOut, expected: opening + cashIn - cashOut };
}

// What staff see about a member. The gate screen never shows these words.
function statusOf(data, person) {
  const { graceDays } = GYMS[gymId].rules;
  const due = data.due.find((m) => m.id === person.id);
  const ends = person.endsIn;
  if (ends < -graceDays) return { kind: "bad", text: `Expired ${plural(-ends, "day")} ago` };
  if (due) return { kind: "warn", text: `${rupees(due.amount)} due` };
  if (ends < 0) return { kind: "warn", text: `Ended ${plural(-ends, "day")} ago` };
  if (ends <= 7) return { kind: "warn", text: `Ends ${endsWhen(ends)}` };
  return { kind: "good", text: "Active" };
}

const MODES = ["UPI", "Cash", "Card"];

// 12 random characters, without look-alikes such as 0/O and 1/I. This is all a QR contains.
function newCode(data) {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  while (code.length < 12) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < 248) code += letters[n % 31]; // 248 = 31 x 8, so every letter is equally likely
  }
  return data.people.some((p) => p.code === code) ? newCode(data) : code;
}

// Adds to the list the owner sees. `discount` is { price, reason }, or null when none was given.
function recordDiscount(data, { id, name, plan }, on, full, discount) {
  if (!discount) return;
  data.discounts.unshift({ id, name, plan, on, full, amount: full - discount.price, reason: discount.reason, day: Number(data.today.slice(8)) });
}

// Saves the member, their payment and any balance together, so the dashboard always adds up.
function addMember({ name, phone, plan, paid, mode, discount }) {
  const data = readData();
  const { days, price: full } = planNamed(plan);
  const price = discount ? discount.price : full;
  const person = { id: Math.max(...data.people.map((p) => p.id)) + 1, name, phone, plan, endsIn: days, code: newCode(data) };
  data.people.push(person);
  if (paid) data.payments.push({ id: person.id, name, amount: paid, mode });
  if (paid < price) data.due.push({ id: person.id, name, plan, amount: price - paid, days: 0 });
  recordDiscount(data, person, "joining", full, discount);
  data.members.joined += 1;
  saveData(data);
  return person;
}

// One scan at the gate. Returns the member and the outcome: good, warn, bad, repeat or unknown.
function checkIn(code) {
  const data = readData();
  const person = data.people.find((p) => p.code === code.trim().toUpperCase());
  if (!person) return { outcome: "unknown" };
  const now = demoMinutes(data);
  const last = data.checkins.find((c) => c.id === person.id && !c.flag);
  const { kind } = statusOf(data, person);
  const repeat = kind !== "bad" && last && now - last.at < GYMS[gymId].rules.repeatScanHours * 60;
  const flag = kind === "bad" ? "expired" : repeat ? "repeat" : undefined;

  // Holding the same rejected code up again should not fill the staff list.
  if (flag && data.checkins[0].id === person.id && data.checkins[0].flag === flag) data.checkins.shift();
  data.checkins.unshift({ id: person.id, at: now, flag });
  if (!flag) {
    data.hours.counts[Math.floor(now / 60) - data.hours.from] += 1;
    person.seen = 0;
  }
  saveData(data);
  return { outcome: repeat ? "repeat" : kind, person, lastAt: last?.at };
}

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3200);
}

// Demo bar at the top of each page. It would not exist in the real product.
let repaint = () => {};
const PUBLIC = ["gate.html", "member.html"];
function paintDemoBar() {
  const here = document.body.dataset.page;
  document.documentElement.dataset.gym = gymId;
  document.documentElement.dataset.role = role;
  $("demo").innerHTML = `<nav aria-label="Demo pages">${[["index.html", "Dashboard"], ["gate.html", "Gate"], ["member.html", "Member QR"]].map(([url, name]) =>
    `<a href="${url}" ${here === url ? 'aria-current="page"' : ""}>${name}</a>`).join("")}</nav>
    <div role="group" aria-label="Preview as gym">${Object.entries(GYMS).map(([id, gym]) => `<button data-set="${id}" aria-pressed="${id === gymId}">${esc(gym.name)}</button>`).join("")}<button data-reset>Reset</button></div>
    ${PUBLIC.includes(here) ? "" : `<div role="group" aria-label="See it as">${[["owner", "Owner"], ["desk", "Front desk"]].map(([id, name]) => `<button data-role-set="${id}" aria-pressed="${id === role}">${name}</button>`).join("")}</div>`}`;
}

// The main menu. `data-nav` on the page says which item it belongs to.
const NAV = [
  ["index.html", "Today", '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'],
  ["members.html", "Members", '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 010 6.500M18 14.500c2.300.8 3.500 2.800 3.500 5.500"/>'],
  ["gate.html", "Check in", '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 12l3 3 5-6"/>'],
  ["dues.html", "Dues", '<path d="M7 4h10M7 8h10M7 4c8 0 8 9 0 9l8 7"/>'],
  ["more.html", "More", '<path d="M4 7h16M4 12h16M4 17h16"/>']
];
function paintNav() {
  $("nav").innerHTML = NAV.map(([url, name, icon]) => `<a href="${url}" ${document.body.dataset.nav === url ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}</a>`).join("");
}
if ($("nav")) paintNav();

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const pageHead = (title, note, back) => `<header class="top">${back ? `<a class="btn soft back" href="${back}" aria-label="Back">${BACK}</a>` : `<div class="mark" aria-hidden="true">${esc(GYMS[gymId].mark)}</div>`}<div><h1>${title}</h1><p>${note}</p></div></header>`;
// Draws the message and returns true when the front desk opens an owner page.
function ownerOnly(title) {
  if (role === "owner") return false;
  $("page").innerHTML = `${pageHead(title, esc(GYMS[gymId].name), "more.html")}<p class="empty">Only the owner can see this page.</p>`;
  return true;
}

function setGym(id) {
  gymId = id;
  try { localStorage.setItem("gym", id); } catch {}
  paintDemoBar(); repaint();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("#demo button");
  if (!b) return;
  if (b.dataset.set) return setGym(b.dataset.set);
  if (b.dataset.roleSet) {
    role = b.dataset.roleSet;
    try { localStorage.setItem("role", role); } catch {}
    paintDemoBar();
    return repaint();
  }
  saveSettings(gymId, null);
  saveData({ ...structuredClone(window.SAMPLE), startedAt: Date.now() });
  paintDemoBar(); repaint("reset");
});
// The Back button can bring back a page exactly as it was left, before the latest changes.
window.addEventListener("pageshow", (e) => { if (e.persisted) repaint(); });
// Another tab changed something, such as a scan at the gate or a payment.
window.addEventListener("storage", (e) => {
  if (e.key === "gym" && GYMS[e.newValue]) { gymId = e.newValue; paintDemoBar(); repaint(); }
  if (e.key === SETTINGS) { applySettings(); paintDemoBar(); repaint("other-tab"); }
  if (e.key === storeKey()) repaint("other-tab");
});
