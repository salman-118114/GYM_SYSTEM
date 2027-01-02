import { PRODUCT } from "@/lib/brand";
// Lets the Club be saved to a phone's home screen. iPhones only give reminders to saved pages.
export const GET = () => Response.json({ name: `${PRODUCT} Club`, short_name: "Club", id: "/club", start_url: "/club", scope: "/club", display: "standalone", background_color: "#101012", theme_color: "#101012", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] }, { headers: { "Content-Type": "application/manifest+json" } });
