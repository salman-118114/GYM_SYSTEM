"use server";
import { addRequest, allowed } from "@/lib/accounts";
import { attempt, visitor } from "@/lib/session";
import { Stop } from "@/lib/store";
import { clean, cleanPhone, phoneProblem } from "@/lib/rules";
export const askDemo = async (f: { name: string; gym: string; phone: string; time: string; website: string; premium?: boolean }) => attempt(async () => {
  if (f.website) return; // a hidden box that only bots fill in
  const phone = cleanPhone(f.phone);
  if (clean(f.name).length < 2) throw new Stop("Enter your name.");
  if (phoneProblem(phone)) throw new Stop(phoneProblem(phone));
  if (!(await allowed(`demo:${await visitor()}`, 5, 60))) throw new Stop("We already have your request. We'll call you soon.");
  await addRequest(f.premium ? "premium" : "demo", { name: f.name, gymName: f.gym, phone, note: clean(f.time) && `Good time: ${clean(f.time, 200)}` });
});
