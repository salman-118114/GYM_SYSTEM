import { SITE_URL } from "@/lib/brand";
export const dynamic = "force-dynamic"; // settings are read on the server, not at build time
export default function sitemap() { return ["/", "/register"].map((p) => ({ url: SITE_URL + p })); }
