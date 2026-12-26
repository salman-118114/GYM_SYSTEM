// Gyms, owners and sign-in. This part works across gyms, so it is kept away from the gym screens.
import { sql, inGym } from "./db";
import { checkSecret, hashSecret, hashToken, newToken, sameText } from "./codes";
import { START_PLANS, addDays, clean, cleanPhone, emailProblem, extras, isDay, passwordProblem, phoneProblem, today, type GymPlan, type Right, type Settings, type Site } from "./rules";
import { SITE_URL, TRIAL_DAYS } from "./brand";
import { isColor, isStyle } from "./theme";
import { Stop, isId } from "./store";

export type Gym = {
  id: string; slug: string; name: string; area: string; city: string; phone: string; opens: string; closes: string; style: string; color: string; logo_id: string | null;
  plan: GymPlan; trial_ends_at: Date; paid_until: string | null; paused: boolean; pin_hash: string | null; gate_token: string;
  settings: Partial<Settings>; site: Partial<Site>; site_status: "none" | "requested" | "live"; last_active_at: Date; created_at: Date;
  domain: string | null; domain_on: boolean; wa_number: string | null; wa_ready: string[]; wa_problem: string | null; pay_key: string | null;
};
// Member passes and the website use the gym's own address when it has one.
export const addressOf = (g: Gym) => { const d = extras(g).domain; return d ? `https://${d}` : SITE_URL; };
export const siteOf = (g: Gym) => { const d = extras(g).domain; return d ? `https://${d}` : `${SITE_URL}/g/${g.slug}`; };

// The address of a gate screen works like a key. Anything that can't be one is not looked up.
export const gymAtGate = async (token: unknown) => (typeof token === "string" && /^[\w-]{16,64}$/.test(token) ? (await sql<Gym[]>`select * from gyms where gate_token = ${token}`)[0] : undefined);

// Counts tries under a name and says no after too many. Kept in the database so a restart doesn't reset it.
export async function allowed(key: string, most: number, minutes: number) {
  await sql`delete from attempts where at < now() - interval '1 day'`;
  await sql`insert into attempts (key) values (${key})`;
  const [{ n }] = await sql`select count(*)::int as n from attempts where key = ${key} and at > now() - ${minutes + " minutes"}::interval`;
  return n <= most;
}
export const forgive = (key: string) => sql`delete from attempts where key = ${key}`;

const slugOf = (name: string) => name.normalize("NFKD").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "gym";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function checkGym(f: { name: string; area: string; city: string; phone: string; opens: string; closes: string }) {
  const g = { name: clean(f.name, 40), area: clean(f.area, 60), city: clean(f.city, 40), phone: cleanPhone(f.phone), opens: f.opens, closes: f.closes };
  if (g.name.length < 2) throw new Stop("Enter your gym's name.");
  if (g.area.length < 2) throw new Stop("Enter the area your gym is in.");
  if (g.city.length < 2) throw new Stop("Enter the city.");
  if (phoneProblem(g.phone)) throw new Stop(phoneProblem(g.phone));
  if (!TIME.test(g.opens) || !TIME.test(g.closes)) throw new Stop("Choose when the gym opens and closes.");
  return g;
}

// Only real PNG, JPEG or WebP pictures, checked by their first bytes. SVG is refused because it can carry scripts.
export function readImage(dataUrl: string, mostKb: number) {
  const data = Buffer.from(/^data:image\/\w+;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)?.[1] ?? "", "base64");
  const head = data.subarray(0, 12).toString("latin1");
  const type = head.startsWith("\x89PNG\r\n\x1a\n") ? "image/png" : head.startsWith("\xff\xd8\xff") ? "image/jpeg" : head.startsWith("RIFF") && head.endsWith("WEBP") ? "image/webp" : null;
  if (!type) throw new Stop("Use a PNG, JPG or WebP picture.");
  if (data.length > mostKb * 1024) throw new Stop("This picture is too large.");
  return { type, data };
}
export async function saveLogo(gymId: string, dataUrl: string | null) {
  const image = dataUrl ? readImage(dataUrl, 600) : null;
  const id = await inGym(gymId, async (tx) => {
    await tx`delete from images where kind = 'logo'`;
    return image && (await tx`insert into images (gym_id, kind, type, data) values (${gymId}, 'logo', ${image.type}, ${image.data}) returning id`)[0].id;
  });
  await sql`update gyms set logo_id = ${id} where id = ${gymId}`;
}

export type Registration = {
  owner: string; phone: string; email: string; password: string;
  gym: string; area: string; city: string; opens: string; closes: string; style: string; color: string; logo: string | null;
};
export async function emailOrPhoneTaken(email: string, phone: string) {
  const [row] = await sql`select email = ${email.toLowerCase()} as email from owners where email = ${email.toLowerCase()} or phone = ${phone} order by 1 desc limit 1`;
  return row ? (row.email ? "email" : "phone") : null;
}
const TAKEN = { email: "This email already has a gym here. Sign in instead.", phone: "This mobile number already has a gym here. Sign in instead." };
export function checkOwner(f: { owner: string; phone: string; email: string; password: string }) {
  const o = { name: clean(f.owner, 60), phone: cleanPhone(f.phone), email: clean(f.email, 200).toLowerCase(), password: String(f.password ?? "") };
  const problem = (o.name.length < 2 ? "Enter your name." : "") || phoneProblem(o.phone) || emailProblem(o.email) || passwordProblem(o.password);
  if (problem) throw new Stop(problem);
  return o;
}
export async function registerGym(f: Registration) {
  const o = checkOwner(f), g = checkGym({ name: f.gym, area: f.area, city: f.city, phone: f.phone, opens: f.opens, closes: f.closes });
  if (!isStyle(f.style) || !isColor(f.color)) throw new Stop("Choose a style and a colour.");
  if (f.logo) readImage(f.logo, 600);
  const taken = await emailOrPhoneTaken(o.email, o.phone);
  if (taken) throw new Stop(TAKEN[taken]);
  const password = await hashSecret(o.password), base = slugOf(g.name);
  for (let i = 1; i <= 50; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    try {
      const made = await sql.begin(async (tx) => {
        const [gym] = await tx`insert into gyms (slug, name, area, city, phone, opens, closes, style, color, trial_ends_at, gate_token)
          values (${slug}, ${g.name}, ${g.area}, ${g.city}, ${g.phone}, ${g.opens}, ${g.closes}, ${f.style}, ${f.color}, now() + ${TRIAL_DAYS + " days"}::interval, ${newToken()}) returning id, slug`;
        const [owner] = await tx`insert into owners (gym_id, name, email, phone, password_hash) values (${gym.id}, ${o.name}, ${o.email}, ${o.phone}, ${password}) returning id`;
        for (const [n, p] of START_PLANS.entries()) await tx`insert into plans (gym_id, name, days, price, position) values (${gym.id}, ${p.name}, ${p.days}, ${p.price}, ${n})`;
        return { gymId: gym.id as string, slug: gym.slug as string, ownerId: owner.id as string };
      });
      if (f.logo) await saveLogo(made.gymId, f.logo);
      return made;
    } catch (e) {
      const clash = (e as { constraint_name?: string }).constraint_name;
      if (clash === "gyms_slug_key") continue;
      if (clash === "owners_email_key") throw new Stop(TAKEN.email);
      if (clash === "owners_phone_key") throw new Stop(TAKEN.phone);
      throw e;
    }
  }
  throw new Stop("Please choose a slightly different gym name.");
}

/* Sign-in */
const DAYS = { owner: 30, staff: 30, admin: 1, reset: 1 };
export async function openSession(kind: keyof typeof DAYS, ownerId: string | null, gymId: string | null, staffId: string | null = null) {
  const token = newToken();
  await sql`delete from sessions where expires_at < now()`;
  await sql`insert into sessions (token_hash, kind, owner_id, gym_id, staff_id, expires_at) values (${hashToken(token)}, ${kind}, ${ownerId}, ${gymId}, ${staffId}, now() + ${DAYS[kind] + " days"}::interval)`;
  return { token, days: DAYS[kind] };
}
export const endSession = (token: string) => sql`delete from sessions where token_hash = ${hashToken(token)}`;

const WRONG = "The email, mobile number or password isn't right.";
// Owners sign in with their email or mobile number, and staff with their mobile number. `slug` is the gym whose sign-in page it was.
export async function signIn(login: string, password: string, from: string, slug = "") {
  const typed = clean(login, 200).toLowerCase(), phone = typed.includes("@") ? "" : cleanPhone(typed), email = phone || typed;
  if (!(await allowed(`login:${email}`, 8, 15)) || !(await allowed(`login-from:${from}`, 40, 15))) throw new Stop("Too many tries. Please wait 15 minutes, or ask us for a new password.");
  const [owner] = await sql`select o.id, o.gym_id, o.password_hash, g.slug from owners o join gyms g on g.id = o.gym_id where o.email = ${typed} or (${phone} <> '' and o.phone = ${phone})`;
  const staff = phone ? await sql`select s.id, s.gym_id, s.password_hash, s.active, g.slug, g.plan from staff s join gyms g on g.id = s.gym_id where s.phone = ${phone} order by g.slug = ${slug} desc, s.active desc, s.created_at limit 5` : [];
  const secret = String(password).slice(0, 200);
  // On a gym's own page, a login for that gym comes first. Someone can own one gym and work at another.
  const all = [...(owner ? [{ ...owner, owner: true }] : []), ...staff.map((s) => ({ ...s, owner: false }))].sort((a, b) => Number((b as unknown as { slug: string }).slug === slug) - Number((a as unknown as { slug: string }).slug === slug)) as unknown as { id: string; gym_id: string; password_hash: string; slug: string; owner: boolean; active?: boolean; plan?: GymPlan }[];
  let me: (typeof all)[number] | undefined;
  for (const x of all.length ? all : [undefined]) if (await checkSecret(secret, x?.password_hash)) { me = x; break; }
  if (!me) throw new Stop(WRONG);
  if (!me.owner && !me.active) throw new Stop("This login is switched off. Please ask the owner.");
  if (!me.owner && me.plan !== "premium") throw new Stop("Staff logins aren't part of your gym's plan right now. Please ask the owner.");
  await forgive(`login:${email}`);
  return { ownerId: me.owner ? me.id : null, staffId: me.owner ? null : me.id, gymId: me.gym_id, slug: me.slug };
}
export async function adminSignIn(email: string, password: string, from: string) {
  const [e, p] = [process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD];
  if (!e || !p || p.length < 12) throw new Stop("The admin login isn't set up yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (12 characters or more) on the server.");
  if (!(await allowed(`admin:${from}`, 8, 15)) || !(await allowed("admin", 60, 15))) throw new Stop("Too many tries. Please wait 15 minutes.");
  const same = [sameText(clean(email).toLowerCase(), e.toLowerCase()), sameText(String(password), p)];
  if (!same.every(Boolean)) throw new Stop(WRONG);
  await forgive(`admin:${from}`);
}
export type Session = { kind: "owner"; gym: Gym; owner: { id: string; name: string; email: string; phone: string }; desk: boolean; tokenHash: string; staff: { id: string; name: string; phone: string; rights: Right[] } | null };
export async function readSession(token: string): Promise<Session | null> {
  const [s] = await sql`select token_hash, owner_id, staff_id, gym_id, desk from sessions where token_hash = ${hashToken(token)} and kind in ('owner', 'staff') and expires_at > now()`;
  if (!s) return null;
  const [staff] = s.staff_id ? await sql`select id, name, phone, rights from staff where id = ${s.staff_id} and active` : [];
  const [owner] = s.staff_id ? await sql`select id, name, email, phone, gym_id from owners where gym_id = ${s.gym_id} order by created_at limit 1` : await sql`select id, name, email, phone, gym_id from owners where id = ${s.owner_id}`;
  const [gym] = await sql<Gym[]>`select * from gyms where id = ${owner.gym_id}`;
  if (s.staff_id && (!staff || gym.plan !== "premium")) return null; // switched off, or back on Basic
  if (Date.now() - gym.last_active_at.getTime() > 6e5) await sql`update gyms set last_active_at = now() where id = ${gym.id}`;
  return { kind: "owner", gym, owner: owner as unknown as Session["owner"], desk: s.desk, tokenHash: s.token_hash, staff: (staff ?? null) as unknown as Session["staff"] };
}
export const isAdminToken = async (token: string) => (await sql`select 1 from sessions where token_hash = ${hashToken(token)} and kind = 'admin' and expires_at > now()`).length > 0;

/* Owner PIN. It hides profit, reports and settings while the front desk is using the app. */
export async function setPin(gymId: string, pin: string) {
  if (!/^\d{4,6}$/.test(pin)) throw new Stop("Use 4 to 6 numbers.");
  await sql`update gyms set pin_hash = ${await hashSecret(pin)} where id = ${gymId}`;
}
export const setDesk = (tokenHash: string, desk: boolean) => sql`update sessions set desk = ${desk} where token_hash = ${tokenHash}`;
export async function checkPin(gym: Gym, pin: string) {
  if (!(await allowed(`pin:${gym.id}`, 5, 15))) throw new Stop("Too many tries. Wait 15 minutes, or sign out and sign in with your password.");
  if (!(await checkSecret(String(pin).slice(0, 20), gym.pin_hash))) throw new Stop("That PIN isn't right.");
  await forgive(`pin:${gym.id}`);
}
export async function changePassword(who: { ownerId: string } | { staffId: string }, now: string, next: string, keep: string) {
  const own = "ownerId" in who, id = own ? who.ownerId : who.staffId, table = sql(own ? "owners" : "staff"), column = sql(own ? "owner_id" : "staff_id");
  if (!(await allowed(`change:${id}`, 8, 15))) throw new Stop("Too many tries. Please wait 15 minutes.");
  const [o] = await sql`select password_hash from ${table} where id = ${id}`;
  if (!(await checkSecret(String(now).slice(0, 200), o?.password_hash))) throw new Stop("Your current password isn't right.");
  if (passwordProblem(next)) throw new Stop(passwordProblem(next));
  await sql`update ${table} set password_hash = ${await hashSecret(next)} where id = ${id}`;
  await sql`delete from sessions where ${column} = ${id} and token_hash <> ${keep}`; // signs out every other device
}
export const readReset = async (token: string) => (await sql`select s.owner_id, g.name, g.style, g.color, g.logo_id from sessions s join gyms g on g.id = s.gym_id where s.token_hash = ${hashToken(token)} and s.kind = 'reset' and s.expires_at > now()`)[0];
export async function useReset(token: string, password: string) {
  if (passwordProblem(password)) throw new Stop(passwordProblem(password));
  const hash = await hashSecret(password);
  await sql.begin(async (tx) => {
    const [s] = await tx`delete from sessions where token_hash = ${hashToken(token)} and kind = 'reset' and expires_at > now() returning owner_id`;
    if (!s) throw new Stop("This link has been used or is too old. Ask us for a new one.");
    await tx`update owners set password_hash = ${hash} where id = ${s.owner_id}`;
    await tx`delete from sessions where owner_id = ${s.owner_id}`;
  });
}

/* Requests that reach the admin panel */
export async function addRequest(kind: "demo" | "website" | "password", f: { name?: string; phone?: string; gymName?: string; note?: string; gymId?: string }) {
  if (f.gymId && (await sql`select 1 from requests where gym_id = ${f.gymId} and kind = ${kind} and not done`).length) return; // already waiting
  await sql`insert into requests (kind, gym_id, name, phone, gym_name, note) values (${kind}, ${f.gymId ?? null}, ${clean(f.name, 60)}, ${clean(f.phone, 200)}, ${clean(f.gymName, 60)}, ${clean(f.note, 300)})`;
}

/* Admin panel */
export type AdminGym = Gym & { owner_id: string; owner: string; email: string; owner_phone: string; members: number; visits_week: number };
export const adminGyms = () => sql<AdminGym[]>`
  select g.*, o.id as owner_id, o.name as owner, o.email, o.phone as owner_phone,
    (select count(*)::int from members m where m.gym_id = g.id) as members,
    (select count(*)::int from checkins c where c.gym_id = g.id and c.at > now() - interval '7 days') as visits_week
  from gyms g join lateral (select * from owners where gym_id = g.id order by created_at limit 1) o on true order by g.created_at desc`;
export type Request = { id: string; gym_id: string | null; kind: "demo" | "website" | "password"; name: string; phone: string; gym_name: string; note: string; done: boolean; created_at: Date; slug: string | null };
export const adminRequests = () => sql<Request[]>`select r.*, g.slug from requests r left join gyms g on g.id = r.gym_id order by r.done, r.created_at desc limit 200`;
const gymId = (id: string) => { if (!isId(id)) throw new Stop("This gym can't be found."); return id; };
export async function extendTrial(id: string, days: number) {
  if (![3, 7, 14].includes(days)) throw new Stop("Choose 3, 7 or 14 days.");
  await sql`update gyms set trial_ends_at = greatest(trial_ends_at, now()) + ${days + " days"}::interval where id = ${gymId(id)} and plan = 'trial'`;
}
export async function setPlan(id: string, plan: string, until: string) {
  if (plan !== "basic" && plan !== "premium") throw new Stop("Choose Basic or Premium.");
  if (!isDay(until) || until < today() || until > addDays(today(), 1100)) throw new Stop("Choose a date from today onwards.");
  await sql`update gyms set plan = ${plan}, paid_until = ${until}, paused = false where id = ${gymId(id)}`;
}
export const setPaused = (id: string, paused: boolean) => sql`update gyms set paused = ${paused} where id = ${gymId(id)}`;
export async function setSite(id: string, live: boolean) {
  const [g] = await sql`select plan from gyms where id = ${gymId(id)}`;
  if (live && g?.plan === "trial") throw new Stop("The free website starts with the Basic plan.");
  await sql`update gyms set site_status = ${live ? "live" : "none"} where id = ${id}`;
  if (live) await sql`update requests set done = true where gym_id = ${id} and kind = 'website'`;
}
export const setDone = (id: string, done: boolean) => sql`update requests set done = ${done} where id = ${gymId(id)}`;
export async function makeReset(id: string) {
  const [o] = await sql`select id from owners where gym_id = ${gymId(id)} order by created_at limit 1`;
  if (!o) throw new Stop("This gym can't be found.");
  await sql`delete from sessions where owner_id = ${o.id} and kind = 'reset'`;
  return (await openSession("reset", o.id, id)).token;
}
