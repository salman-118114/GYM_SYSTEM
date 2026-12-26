import { ImageResponse } from "next/og";
import { sql } from "@/lib/db";
import { findGym } from "@/lib/session";
import { initials } from "@/lib/rules";
import { onColor } from "@/lib/theme";
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const g = await findGym((await params).slug); if (!g) return new Response("Not found", { status: 404 });
  const [logo] = g.logo_id ? await sql`select type, data from images where id = ${g.logo_id} and type <> 'image/webp'` : [], text = initials(g.name), plain = /^[\x20-\x7e]+$/.test(text) ? text : "G";
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: logo ? "#ffffff" : g.color, color: onColor(g.color), fontSize: 230, fontWeight: 700 }}>{logo ? <img src={`data:${logo.type};base64,${logo.data.toString("base64")}`} width={440} height={440} style={{ objectFit: "contain" }} /> : plain}</div>, { width: 512, height: 512, headers: { "Cache-Control": "public, max-age=3600" } });
}
