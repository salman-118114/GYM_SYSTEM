import { currentPerson } from "@/lib/club";
import { words } from "@/lib/remind";
import { today } from "@/lib/rules";
export const dynamic = "force-dynamic";
// The words for an alert that just arrived, only for the person signed in on this phone.
export async function POST(req: Request) {
  const p = await currentPerson(); if (!p) return new Response(null, { status: 401 });
  const { title, body, tab } = await words(p, (await req.text()).slice(0, 1000), today());
  return Response.json({ title, body, url: tab ? `/club?tab=${tab}` : "/club" }, { headers: { "Cache-Control": "no-store" } });
}
