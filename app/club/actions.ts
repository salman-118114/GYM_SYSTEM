"use server";
import { revalidatePath } from "next/cache";
import { allowed } from "@/lib/accounts";
import { cookies } from "next/headers";
import * as c from "@/lib/club";
import * as crew from "@/lib/crew";
import * as r from "@/lib/remind";
import * as go from "@/lib/together";
import * as mv from "@/lib/move";
import { setPromise } from "@/lib/promise";
import { attempt, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
const mine = <T>(work: (p: c.Person) => Promise<T>) => attempt(async () => {
  const p = await c.currentPerson(); if (!p) throw new Stop("You've been signed out. Please sign in again.");
  const r = await work(p); revalidatePath("/club"); return r;
});
export const join = async (f: { name: string; phone: string; password: string; website?: string; via?: string }) => attempt(async () => {
  if (f.website) throw new Stop("Please reload the page and try again."); // a hidden box that only bots fill in
  if (!(await allowed(`club-join:${await visitor()}`, 30, 60))) throw new Stop("Too many people joined from here. Please wait an hour.");
  const from = await crew.inviteOf(f.via), token = await c.join(f, Boolean(from)); await c.keepIn(token);
  // If the crew filled up meanwhile, they are still in the Club, and the next page says why.
  if (from?.crew) try { await crew.joinCrew((await c.personBy(token))!.id, from.crew.code); } catch (e) { if (!(e instanceof Stop)) throw e; }
});
export const enter = async (phone: string, password: string) => attempt(async () => { await c.keepIn(await c.enter(String(phone), String(password), await visitor())); });
export const leave = async () => attempt(async () => { const t = await c.clubToken(); if (t) await c.leave(t); (await cookies()).delete("club"); });
export const savePlan = async (f: c.PlanForm) => mine(async (p) => { await c.savePlan(p.id, f); });
export const mark = async (when: "today" | "yesterday", went: boolean) => mine(async (p) => { await c.mark(p.id, when, Boolean(went)); });
export const addPass = async (link: string) => mine(async (p) => { await c.addPass(p.id, String(link)); });
export const dropPass = async () => mine(async (p) => { await c.dropPass(p.id); });
export const startCrew = async (name: string) => mine((p) => crew.startCrew(p.id, String(name)));
export const joinCrew = async (code: string) => mine((p) => crew.joinCrew(p.id, String(code)));
export const leaveCrew = async () => mine((p) => crew.leaveCrew(p.id));
export const removeMate = async (id: string) => mine((p) => crew.removeMate(p.id, String(id)));
// The alerts go out after the change is saved, and nobody waits for them.
const send = (notes: r.Note[]) => { r.tell(notes).catch((e) => console.error("Club alert:", (e as Error).message)); };
export const pushMate = async (id: string) => mine((p) => go.pushMate(p.id, String(id)));
export const setGoing = async (when: "today" | "tomorrow", at: number) => mine(async (p) => send(await go.setGoing(p.id, when === "tomorrow" ? "tomorrow" : "today", Number(at))));
export const joinGoing = async (id: string) => mine(async (p) => send(await go.joinGoing(p.id, String(id))));
export const notGoing = async () => mine(async (p) => send(await go.notGoing(p.id)));
export const startMove = async (kind: string) => mine((p) => mv.startMove(p, String(kind)));
export const finishMove = async () => mine((p) => mv.finishMove(p.id));
export const stopMove = async () => mine(async (p) => { await mv.stopMove(p.id); });
export const promise = async (which: "this" | "next", days: number) => mine((p) => setPromise(p, which === "next" ? "next" : "this", Number(days)));
export const reminderAt = async (endpoint: string) => attempt(async () => { const p = await c.currentPerson(); return p ? r.reminderAt(p.id, String(endpoint)) : null; });
export const remindMe = async (endpoint: string, hour: number, first: boolean) => attempt(async () => {
  const p = await c.currentPerson(); if (!p) throw new Stop("You've been signed out. Please sign in again.");
  if (!(await allowed(`club-remind:${p.id}`, 30, 60))) throw new Stop("Too many tries. Please wait an hour.");
  await r.remindMe(p.id, (await c.clubToken())!, String(endpoint), Number(hour)); // The first alert is sent at once. If it can't reach this phone, say so now, not by staying silent every evening.
  if (first && !(await r.reach(p.id, String(endpoint), true))) throw new Stop("We couldn't reach this phone. Please tap Remind me once more.");
});
export const remindOff = async (endpoint: string) => attempt(async () => { const p = await c.currentPerson(); if (p) await r.dropDevice(p.id, String(endpoint)); });
export const removeMe = async () => mine(async (p) => { await c.removePerson(p.id); (await cookies()).delete("club"); });
export const newPassword = async (token: string, password: string) => attempt(async () => { await c.useClubReset(String(token), String(password)); });
