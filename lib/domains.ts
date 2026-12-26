// A gym's own web address, a Premium feature. proxy.ts uses this to know whose page to show.
import { sql } from "./db";
import { SITE_URL } from "./brand";
import { Stop, isId } from "./store";

const HOST = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
export async function setDomain(gymId: string, typed: string) {
  const domain = String(typed).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (!isId(gymId)) throw new Stop("This gym can't be found.");
  if (!domain) { await sql`update gyms set domain = null, domain_on = false where id = ${gymId}`; return; }
  const own = new URL(SITE_URL).hostname, parent = own.split(".").slice(-2).join(".");
  if (!HOST.test(domain)) throw new Stop("Enter an address such as ironyardfitness.in.");
  if (domain === own || domain === parent) throw new Stop("This address is ours. Enter the gym's own.");
  if (!(await sql`select 1 from gyms where id = ${gymId} and plan = 'premium'`).length) throw new Stop("A gym's own web address comes with Premium.");
  try { await sql`update gyms set domain = ${domain}, domain_on = (domain_on and domain = ${domain}) where id = ${gymId}`; }
  catch (e) { if ((e as { constraint_name?: string }).constraint_name === "gyms_domain_key") throw new Stop("Another gym already uses this address."); throw e; }
}
// Passes and links move to the address only after it really opens this app, so a typing mistake can't break anyone's pass.
export async function checkDomain(gymId: string) {
  const [g] = isId(gymId) ? await sql`select domain, slug from gyms where id = ${gymId}` : [];
  if (!g?.domain) throw new Stop("Save the address first.");
  let found = "";
  try { const r = await fetch(`https://${g.domain}/api/whose`, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) }); found = ((await r.json()) as { gym?: string }).gym ?? ""; } catch {}
  const on = found === g.slug;
  await sql`update gyms set domain_on = ${on} where id = ${gymId}`;
  if (!on) throw new Stop(`https://${g.domain} doesn't open this app yet. Check its DNS record and that it's added in Dokploy with HTTPS. A new address can take a few hours.`);
}

type Found = { slug: string; ok: boolean } | null;
const known = new Map<string, { at: number; gym: Found }>();
export async function gymAt(host: string): Promise<Found> {
  const name = host.replace(/^www\./, ""), saved = known.get(name);
  if (saved && Date.now() - saved.at < 30_000) return saved.gym;
  const [g] = HOST.test(name) ? await sql`select slug, plan = 'premium' and not paused as ok from gyms where domain = ${name}` : [];
  if (known.size > 500) known.clear(); // made-up names can't fill the memory
  known.set(name, { at: Date.now(), gym: (g as unknown as Found) ?? null });
  return known.get(name)!.gym;
}
