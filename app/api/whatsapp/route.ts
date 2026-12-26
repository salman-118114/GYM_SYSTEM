import { sameText } from "@/lib/codes";
import { heard, realCall } from "@/lib/whatsapp";
export const dynamic = "force-dynamic";
// WhatsApp checks this address once when it is set up.
export function GET(req: Request) {
  const q = new URL(req.url).searchParams, want = process.env.WHATSAPP_VERIFY_TOKEN;
  return want && q.get("hub.mode") === "subscribe" && sameText(q.get("hub.verify_token") ?? "", want) ? new Response(q.get("hub.challenge") ?? "") : new Response("No", { status: 403 });
}
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 3_500_000) return new Response("Too large", { status: 413 });
  const body = await req.text();
  if (!realCall(body, req.headers.get("x-hub-signature-256"))) return new Response("No", { status: 401 });
  let data; try { data = JSON.parse(body); } catch { return new Response("Not JSON", { status: 400 }); }
  await heard(data); // if this fails, WhatsApp gets an error and sends it again
  return new Response("OK");
}
