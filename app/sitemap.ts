import { SITE_URL } from "@/lib/brand";
import { sql } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap() { const gyms = await sql`select slug from gyms where site_status = 'live' and plan <> 'trial' and not paused`; return ["/", "/register", ...gyms.map((g) => `/g/${g.slug}`)].map((p) => ({ url: SITE_URL + p })); }
