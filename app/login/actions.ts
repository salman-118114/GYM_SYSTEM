"use server";
import { redirect } from "next/navigation";
import { addRequest, allowed, endSession, signIn, useReset } from "@/lib/accounts";
import { attempt, startSession, tokenOf, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
import { cleanPhone, emailProblem, clean } from "@/lib/rules";
import { cookies } from "next/headers";

export const login = async (email: string, password: string, slug = "") => attempt(async () => {
  const me = await signIn(email, password, await visitor(), clean(slug, 60));
  await startSession(me.staffId ? "staff" : "owner", me.ownerId, me.gymId, me.staffId);
  return me.slug;
});
export async function logout(to: string) {
  const token = await tokenOf("owner");
  if (token) await endSession(token);
  (await cookies()).delete("owner");
  redirect(/^\/g\/[a-z0-9-]+\/login$/.test(to) ? to : "/login");
}
// Says the same thing whether or not the email is known, so it can't be used to look people up.
export const askReset = async (email: string, phone: string) => attempt(async () => {
  if (emailProblem(clean(email))) throw new Stop(emailProblem(clean(email)));
  if (!(await allowed(`forgot:${await visitor()}`, 5, 60))) throw new Stop("Too many requests. Please wait an hour.");
  await addRequest("password", { name: clean(email), phone: cleanPhone(phone), note: "Forgot their password. Check it is really the owner before sending a link." });
});
export const newPassword = async (token: string, password: string) => attempt(() => useReset(token, password));
