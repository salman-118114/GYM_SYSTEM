import { findGym } from "@/lib/session";
import { themeVars } from "@/lib/theme";
// Lets the owner save the app to a phone's home screen with the gym's own name and logo.
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const g = await findGym((await params).slug); if (!g) return new Response("Not found", { status: 404 });
  const v = themeVars(g.style, g.color), home = `/g/${g.slug}/app`;
  return Response.json({ name: g.name, short_name: g.name.slice(0, 12), id: home, start_url: home, scope: `/g/${g.slug}/`, display: "standalone", background_color: v["--bg"], theme_color: v["--bg"], icons: [{ src: `/g/${g.slug}/icon`, sizes: "512x512", type: "image/png", purpose: "any" }] }, { headers: { "Content-Type": "application/manifest+json" } });
}
