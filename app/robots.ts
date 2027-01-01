import { SITE_URL } from "@/lib/brand";
export const dynamic = "force-dynamic"; // settings are read on the server, not at build time
export default function robots() { return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/gate/", "/p/", "/r/", "/reset/", "/c/", "/club/reset/"] }, sitemap: `${SITE_URL}/sitemap.xml` }; }
