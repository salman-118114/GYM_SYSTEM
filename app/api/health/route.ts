import { sql } from "@/lib/db";
export const dynamic = "force-dynamic";
// The server and the uptime alert both check this address.
export async function GET() {
  try { await sql`select 1`; return Response.json({ ok: true }); } catch { return Response.json({ ok: false }, { status: 503 }); }
}
