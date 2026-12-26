"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import * as a from "@/lib/accounts";
import { attempt, isAdmin, startSession, tokenOf, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
import { SITE_URL } from "@/lib/brand";
const act = <T>(work: () => Promise<T>) => attempt(async () => { if (!(await isAdmin())) throw new Stop("Please sign in again."); const r = await work(); revalidatePath("/admin"); return r; });
export const adminLogin = async (email: string, password: string) => attempt(async () => { await a.adminSignIn(email, password, await visitor()); await startSession("admin", null, null); });
export async function adminLogout() { const t = await tokenOf("admin"); if (t) await a.endSession(t); (await cookies()).delete("admin"); redirect("/admin/login"); }
export const extendTrial = async (id: string, days: number) => act(() => a.extendTrial(id, days));
export const setPlan = async (id: string, plan: string, until: string) => act(() => a.setPlan(id, plan, until));
export const setPaused = async (id: string, paused: boolean) => act(async () => { await a.setPaused(id, Boolean(paused)); });
export const setSite = async (id: string, live: boolean) => act(() => a.setSite(id, Boolean(live)));
export const setDone = async (id: string, done: boolean) => act(async () => { await a.setDone(id, Boolean(done)); });
export const makeReset = async (id: string) => act(async () => `${SITE_URL}/reset/${await a.makeReset(id)}`);
