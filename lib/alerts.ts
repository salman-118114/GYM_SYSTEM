// Tells us on our own phones and computers when a request arrives, with the browser's built-in notifications.
// The alert itself carries no names or numbers. The device then asks this server for them, and only gets them if it's signed in to /admin.
import { createPrivateKey, generateKeyPairSync, sign, type webcrypto } from "node:crypto";
import { SITE_URL } from "./brand";
import { sql } from "./db";
import { Stop } from "./store";
const b64 = (x: string | Buffer) => Buffer.from(x).toString("base64url");
async function key() {
  const read = async () => (await sql`select value from server_keys where name = 'alerts'`)[0]?.value as webcrypto.JsonWebKey | undefined;
  let k = await read();
  if (!k) { await sql`insert into server_keys (name, value) values ('alerts', ${sql.json(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }) as never)}) on conflict do nothing`; k = (await read())!; }
  return { jwk: k, open: b64(Buffer.concat([Buffer.from([4]), Buffer.from(k.x!, "base64url"), Buffer.from(k.y!, "base64url")])) };
}
export const alertKey = async () => (await key()).open;
export async function addDevice(endpoint: string) {
  let ok = false; try { ok = new URL(endpoint).protocol === "https:" && endpoint.length < 1000; } catch {}
  if (!ok) throw new Stop("This browser can't get alerts.");
  await sql`insert into admin_devices (endpoint) values (${endpoint}) on conflict do nothing`;
}
export const removeDevice = (endpoint: string) => sql`delete from admin_devices where endpoint = ${String(endpoint)}`;
// Only the browsers' own alert services. Anyone can join the Club, so this keeps our server from being sent to other addresses.
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;
export function alertHost(endpoint: string) { try { const u = new URL(endpoint); return u.protocol === "https:" && !u.port && !u.username && HOSTS.test(u.hostname) && endpoint.length < 1000; } catch { return false; } }
export async function push(endpoint: string, seconds = 14400): Promise<"sent" | "gone" | "failed"> {
  const k = await key(), secret = createPrivateKey({ key: k.jwk, format: "jwk" });
  const body = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE_URL }))}`;
  try {
    const r = await fetch(endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000), headers: { TTL: String(seconds), Urgency: "high", Authorization: `vapid t=${body}.${b64(sign("sha256", Buffer.from(body), { key: secret, dsaEncoding: "ieee-p1363" }))}, k=${k.open}` } });
    if (r.status === 404 || r.status === 410) return "gone"; // alerts were turned off on that device
    if (!r.ok) console.error("Alert refused", r.status, (await r.text()).slice(0, 200));
    return r.ok ? "sent" : "failed";
  } catch (e) { console.error("Alert not sent", (e as Error).message); return "failed"; }
}
// Returns how many devices were reached.
export async function alertAdmin(only?: string) {
  const to = await sql`select endpoint from admin_devices ${only ? sql`where endpoint = ${only}` : sql``}`;
  const got = await Promise.all(to.map(async ({ endpoint }) => { const r = await push(endpoint, 86400); if (r === "gone") await removeDevice(endpoint); return r === "sent"; }));
  return got.filter(Boolean).length;
}
