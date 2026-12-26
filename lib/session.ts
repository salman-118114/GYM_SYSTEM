// Who is using the app right now, for pages and actions.
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { inGym, sql, type Tx } from "./db";
import { isAdminToken, openSession, readSession, type Gym, type Session } from "./accounts";
import { Stop } from "./store";
import { access, fullSettings } from "./rules";

const options = (days: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: days * 86400 });
export async function startSession(kind: "owner" | "admin", ownerId: string | null, gymId: string | null) {
  const { token, days } = await openSession(kind, ownerId, gymId);
  (await cookies()).set(kind, token, options(days));
}
export const tokenOf = async (kind: "owner" | "admin") => (await cookies()).get(kind)?.value;
export const currentSession = cache(async () => { const t = await tokenOf("owner"); return t ? readSession(t) : null; });
export const isAdmin = cache(async () => { const t = await tokenOf("admin"); return Boolean(t && (await isAdminToken(t))); });
// The server in front of the app adds the visitor's address at the end of this list; anything before it can be made up.
export const visitor = async () => (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

export type Here = Session & { settings: ReturnType<typeof fullSettings>; may: ReturnType<typeof access>; base: string; db: <T>(work: (tx: Tx) => Promise<T>) => Promise<T> };
const here = (s: Session): Here => ({ ...s, settings: fullSettings(s.gym.settings), may: access(s.gym), base: `/g/${s.gym.slug}/app`, db: (work) => inGym(s.gym.id, work) });

// For pages. Sends people who aren't signed in to this gym to its sign-in page.
export async function gymPage(slug: string, ownerOnly = false): Promise<Here> {
  const s = await currentSession();
  if (!s || s.gym.slug !== slug) redirect(`/g/${encodeURIComponent(slug)}/login`);
  if (ownerOnly && s.desk) redirect(`/g/${s.gym.slug}/app/more?owner=1`);
  return here(s);
}
// For actions. `write` stops changes after the trial, and `owner` stops the front desk.
export async function gymAction(slug: string, { write = true, owner = false } = {}): Promise<Here> {
  const s = await currentSession();
  if (!s || s.gym.slug !== slug) throw new Stop("You've been signed out. Please sign in again.");
  const h = here(s);
  if (owner && s.desk) throw new Stop("Only the owner can do this.");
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
