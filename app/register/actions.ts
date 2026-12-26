"use server";
import { allowed, checkOwner, emailOrPhoneTaken, registerGym, type Registration } from "@/lib/accounts";
import { attempt, startSession, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";

// Checked after the first step, so nobody fills in everything only to learn their email is taken.
export const checkFirst = async (f: { owner: string; phone: string; email: string; password: string }) => attempt(async () => {
  if (!(await allowed(`check:${await visitor()}`, 40, 60))) throw new Stop("Too many tries. Please wait an hour, or contact us.");
  const o = checkOwner(f), taken = await emailOrPhoneTaken(o.email, o.phone);
  if (taken) throw new Stop(`This ${taken === "email" ? "email" : "mobile number"} already has a gym here. Sign in instead.`);
});
export const register = async (f: Registration & { website?: string }) => attempt(async () => {
  if (f.website) throw new Stop("Please reload the page and try again."); // a hidden box that only bots fill in
  if (!(await allowed(`register:${await visitor()}`, 10, 60))) throw new Stop("Too many gyms were registered from here. Please wait an hour, or contact us.");
  const made = await registerGym(f);
  await startSession("owner", made.ownerId, made.gymId);
  return made.slug;
});
