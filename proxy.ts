// Runs before every page. On a gym's own web address it shows only that gym's website and member passes.
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/brand";
import { gymAt } from "@/lib/domains";
const MAIN = new URL(SITE_URL).hostname;
export async function proxy(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().split(":")[0].toLowerCase(), path = req.nextUrl.pathname;
  if (!host || host === MAIN || host === "localhost" || /^[\d.]+$/.test(host)) return NextResponse.next();
  const gym = await gymAt(host).catch(() => null);
  if (!gym) return NextResponse.next();
  const home = `/g/${gym.slug}`, away = (to: string) => NextResponse.redirect(SITE_URL + to + (to === path ? req.nextUrl.search : ""), 307);
  if (path === "/api/whose") return NextResponse.json({ gym: gym.slug }, { headers: { "Cache-Control": "no-store" } });
  // Back on Basic, or paused: every old link still works, at the main address.
  if (!gym.ok) return away(path === "/" ? home : path);
  if (path === "/") return NextResponse.rewrite(new URL(home, req.url));
  if (path === home) return NextResponse.redirect(`https://${host}/`, 307);
  if (/^\/(p|img)\//.test(path) || path === `${home}/icon` || path === `${home}/manifest`) return NextResponse.next();
  return away(path); // sign-in, the app and the gate stay at the main address
}
export const config = { matcher: ["/((?!_next/|favicon\\.ico).*)"] };
