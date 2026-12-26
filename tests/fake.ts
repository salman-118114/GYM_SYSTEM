// Stand-ins for Razorpay and WhatsApp, so the tests never reach the real ones. Import this before anything from lib/.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
// A second lock: from here on, nothing in the tests can call anything but this computer.
const real = globalThis.fetch;
globalThis.fetch = (async (to: Parameters<typeof fetch>[0], init?: RequestInit) => { const host = new URL(to instanceof Request ? to.url : String(to)).hostname; if (host !== "127.0.0.1") throw new Error(`The tests tried to reach ${host}`); return real(to, init); }) as typeof fetch;
type Reply = { status?: number; body: unknown };
export const rz = { links: new Map<string, any>(), refunds: [] as any[], down: false, calls: [] as string[] };
// New numbers on every run, so runs side by side never take each other's.
const run = String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
export const PHONE = `555${run}1`, PHONE2 = `555${run}2`;
export const wa = { sent: [] as any[], templates: new Map<string, string>(), reply: null as null | (() => Reply), down: false };
const server = createServer((req, res) => {
  let text = ""; req.on("data", (d) => (text += d)); req.on("end", () => {
    const url = new URL(req.url!, "http://x"), body = text ? JSON.parse(text) : null, send = (r: Reply) => { res.writeHead(r.status ?? 200, { "Content-Type": "application/json" }); res.end(JSON.stringify(r.body)); };
    if (url.pathname.startsWith("/rz")) {
      const path = url.pathname.slice(3); rz.calls.push(`${req.method} ${path}`);
      if (rz.down) return send({ status: 502, body: {} });
      const [, secret] = Buffer.from(req.headers.authorization!.slice(6), "base64").toString().split(":");
      if (secret !== "right-secret-123") return send({ status: 401, body: { error: { description: "Authentication failed" } } });
      if (path === "/payments") return send({ body: { items: [] } });
      if (path === "/refunds") return send({ body: { items: Number(url.searchParams.get("skip")) ? [] : rz.refunds } });
      if (path === "/payment_links") { const l = { ...body, id: `plink_${rz.links.size + 1}${Date.now()}`, status: "created", amount_paid: 0, payments: null, short_url: `http://pay.test/${body.reference_id}` }; rz.links.set(l.id, l); return send({ body: l }); }
      const [, id, cancel] = /^\/payment_links\/([^/]+)(\/cancel)?$/.exec(path) ?? [], l = rz.links.get(id!);
      if (!l) return send({ status: 400, body: { error: { description: "not found" } } });
      if (cancel) { if (l.status !== "created") return send({ status: 400, body: { error: { description: "can't cancel" } } }); l.status = "cancelled"; }
      return send({ body: l });
    }
    if (wa.down) return send({ status: 503, body: { error: { code: 131000, message: "down" } } });
    if (/\/phone_numbers$/.test(url.pathname)) return send({ body: { data: [{ id: PHONE, display_phone_number: "+91 90000 00001" }, { id: PHONE2, display_phone_number: "+91 90000 00002" }] } });
    if (/\/subscribed_apps$/.test(url.pathname)) return send({ body: { success: true } });
    if (/\/message_templates$/.test(url.pathname)) { if (req.method === "POST") { wa.templates.set(body.name, "PENDING"); return send({ body: { id: "1", status: "PENDING" } }); } return send({ body: { data: [...wa.templates].map(([name, status]) => ({ name, status })) } }); }
    if (/\/messages$/.test(url.pathname)) { if (wa.reply) return send(wa.reply()); wa.sent.push({ from: url.pathname, ...body }); return send({ body: { messages: [{ id: `wamid.${wa.sent.length}.${Date.now()}` }] } }); }
    send({ status: 404, body: { error: { code: 100, message: "?" } } });
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); server.unref();
const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
Object.assign(process.env, { RAZORPAY_API: `${at}/rz`, WHATSAPP_API: `${at}/wa`, SECRETS_KEY: "only-for-tests-only-for-tests-only-for-tests", WHATSAPP_APP_SECRET: "app-secret", WHATSAPP_VERIFY_TOKEN: "verify-me", WHATSAPP_TOKEN: "" });
// Marks a payment page as paid, the way Razorpay would.
export const payNow = (id: string, payment = `pay_${Math.random().toString(36).slice(2)}`) => { const l = rz.links.get(id); Object.assign(l, { status: "paid", amount_paid: l.amount, payments: [{ payment_id: payment, status: "captured" }] }); return payment; };
