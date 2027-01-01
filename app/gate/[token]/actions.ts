"use server";
import { inGym, sql } from "@/lib/db";
import { gymAtGate } from "@/lib/accounts";
import { access, clock, firstName, fullSettings, initials } from "@/lib/rules";
import { checkIn } from "@/lib/store";
import { gateCode } from "@/lib/club";
export type GateResult = { outcome: "good" | "warn" | "bad" | "repeat" | "unknown" | "closed" | "club"; first?: string; mark?: string; at?: string };
// Sends back a first name only, and never why someone should see the desk.
export async function scan(token: string, code: string): Promise<GateResult> {
  const gym = await gymAtGate(token);
  if (!gym || !access(gym).canWrite) return { outcome: "closed" };
  const { code: pass, stranger } = await gateCode(String(code), gym.id);
  if (stranger) return { outcome: "club", first: firstName(stranger), mark: initials(stranger) }; // in the Club, but no pass for this gym added
  const settings = fullSettings(gym.settings), r = await inGym(gym.id, (tx) => checkIn(tx, { code: pass }, settings));
  return { outcome: r.outcome, first: r.name && firstName(r.name), mark: r.name && initials(r.name), at: r.outcome === "repeat" && r.lastAt ? clock(r.lastAt) : undefined };
}
export async function gateReady(token: string) { const gym = await gymAtGate(token); if (gym) await sql`update gyms set settings = settings || '{"gateOpened": true}'::jsonb where id = ${gym.id}`; }
