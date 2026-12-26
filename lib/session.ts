// Who is using the app right now, for pages and actions.
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { inGym, sql, type Tx } from "./db";
import { isAdminToken, openSession, readSession, type Gym, type Session } from "./accounts";
import { Stop } from "./store";
import { access, extras, fullSettings, type Right } from "./rules";

const options = (days: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: days * 86400 });
export async function startSession(kind: "owner" | "staff" | "admin", ownerId: string | null, gymId: string | null, staffId: string | null = null) {
  const { token, days } = await openSession(kind, ownerId, gymId, staffId);
  (await cookies()).set(kind === "admin" ? "admin" : "owner", token, options(days));
}
export const tokenOf = async (kind: "owner" | "admin") => (await cookies()).get(kind)?.value;
export const currentSession = cache(async () => { const t = await tokenOf("owner"); return t ? readSession(t) : null; });
export const isAdmin = cache(async () => { const t = await tokenOf("admin"); return Boolean(t && (await isAdminToken(t))); });
// The server in front of the app adds the visitor's address at the end of this list; anything before it can be made up.
export const visitor = async () => (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

// `can` is what this person may do. The owner may do everything, unless the front desk has the app.
export type Can = Record<Right | "owner", boolean>;
export type Here = Session & { who: string; can: Can; has: ReturnType<typeof extras>; settings: ReturnType<typeof fullSettings>; may: ReturnType<typeof access>; base: string; db: <T>(work: (tx: Tx) => Promise<T>) => Promise<T> };
function here(s: Session): Here {
  const own = !s.staff && !s.desk, may = (r: Right) => (s.staff ? s.staff.rights.includes(r) : own || r !== "reports"), can = { owner: own, pay: may("pay"), discount: may("discount"), reports: may("reports") };
  const who = s.staff?.name ?? s.owner.name, by = !s.staff && s.desk ? "Front desk" : who;
  return { ...s, who, can, has: extras(s.gym), desk: !can.reports, settings: fullSettings(s.gym.settings), may: access(s.gym), base: `/g/${s.gym.slug}/app`, db: (work) => inGym(s.gym.id, work, by) };
}

// For pages. Sends people who aren't signed in to this gym to its sign-in page.
export async function gymPage(slug: string, need?: keyof Can): Promise<Here> {
  const s = await currentSession();
  if (!s || s.gym.slug !== slug) redirect(`/g/${encodeURIComponent(slug)}/login`);
  const h = here(s);
  if (need && !h.can[need]) redirect(`${h.base}/more${s.staff ? "" : "?owner=1"}`);
  return h;
}
// For actions. `write` stops changes after the trial, and `need` is what the person must be allowed to do.
const REFUSE: Record<keyof Can, string> = { owner: "Only the owner can do this.", pay: "Your login can't take payments. Ask the owner.", discount: "Your login can't give discounts. Ask the owner.", reports: "Your login can't see reports. Ask the owner." };
export function mustBeAble(h: Here, need: keyof Can) { if (!h.can[need]) throw new Stop(REFUSE[need]); }
export async function gymAction(slug: string, { write = true, need }: { write?: boolean; need?: keyof Can } = {}): Promise<Here> {
  const s = await currentSession();
  if (!s || s.gym.slug !== slug) throw new Stop("You've been signed out. Please sign in again.");
  const h = here(s);
  if (need) mustBeAble(h, need);
  if (write && !h.may.canWrite) throw new Stop(h.may.paused ? "This account is paused. Please contact us." : "Your free trial has ended, so nothing new can be saved. Book a demo to continue.");
  return h;
}
export const findGym = cache(async (slug: string) => (/^[a-z0-9-]{1,60}$/.test(slug) ? (await sql<Gym[]>`select * from gyms where slug = ${slug}`)[0] : undefined));

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
export async function attempt<T>(work: () => Promise<T>): Promise<Result<T>> {
  try { return { ok: true, data: await work() }; } catch (e) {
    if (e instanceof Stop) return { ok: false, error: e.message };
    if ((e as { digest?: string }).digest?.startsWith("NEXT_")) throw e;
    console.error(e);
    return { ok: false, error: "Something went wrong on our side. Nothing was saved. Please try again." };
  }
}
