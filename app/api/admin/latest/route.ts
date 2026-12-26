import { sql } from "@/lib/db";
import { KIND } from "@/lib/rules";
import { isAdmin } from "@/lib/session";
export const dynamic = "force-dynamic";
// What the newest request says, for the alert on our own devices.
export async function GET() {
  if (!(await isAdmin())) return new Response(null, { status: 401 });
  const [r] = await sql`select kind, name, phone, gym_name from requests where not done order by created_at desc limit 1`;
  return Response.json(r ? { title: `${KIND[r.kind]}: ${r.gym_name || r.name || "New"}`, body: [r.gym_name && r.name, r.phone && `+91 ${r.phone}`].filter(Boolean).join(", ") } : { title: "Alerts are on", body: "New requests will show like this." }, { headers: { "Cache-Control": "no-store" } });
}
