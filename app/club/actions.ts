"use server";
import { revalidatePath } from "next/cache";
import { allowed } from "@/lib/accounts";
import { cookies } from "next/headers";
import * as c from "@/lib/club";
import { attempt, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
const mine = <T>(work: (p: c.Person) => Promise<T>) => attempt(async () => {
  const p = await c.currentPerson(); if (!p) throw new Stop("You've been signed out. Please sign in again.");
  const r = await work(p); revalidatePath("/club"); return r;
});
export const join = async (f: { name: string; phone: string; password: string; website?: string }) => attempt(async () => {
  if (f.website) throw new Stop("Please reload the page and try again."); // a hidden box that only bots fill in
  if (!(await allowed(`club-join:${await visitor()}`, 30, 60))) throw new Stop("Too many people joined from here. Please wait an hour.");
  await c.keepIn(await c.join(f));
});
export const enter = async (phone: string, password: string) => attempt(async () => { await c.keepIn(await c.enter(String(phone), String(password), await visitor())); });
export const leave = async () => attempt(async () => { const t = await c.clubToken(); if (t) await c.leave(t); (await cookies()).delete("club"); });
export const savePlan = async (f: c.PlanForm) => mine(async (p) => { await c.savePlan(p.id, f); });
export const mark = async (when: "today" | "yesterday", went: boolean) => mine(async (p) => { await c.mark(p.id, when, Boolean(went)); });
export const addPass = async (link: string) => mine(async (p) => { await c.addPass(p.id, String(link)); });
export const dropPass = async () => mine(async (p) => { await c.dropPass(p.id); });
export const removeMe = async () => mine(async (p) => { await c.removePerson(p.id); (await cookies()).delete("club"); });
export const newPassword = async (token: string, password: string) => attempt(async () => { await c.useClubReset(String(token), String(password)); });
