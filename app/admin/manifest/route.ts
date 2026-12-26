import { PRODUCT } from "@/lib/brand";
// Lets the admin page be saved to a phone's home screen. iPhones only give alerts to saved pages.
export const GET = () => Response.json({ name: `${PRODUCT} admin`, short_name: "Admin", id: "/admin", start_url: "/admin", scope: "/admin", display: "standalone", background_color: "#f0f0f0", theme_color: "#f0f0f0", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] }, { headers: { "Content-Type": "application/manifest+json" } });
