import type { Metadata } from "next";
import Link from "next/link";
import { Plate } from "@/components/roll";
import { Themed } from "@/components/themed";
import { PRODUCT } from "@/lib/brand";
import { daysWent, planOf, publicPerson } from "@/lib/club";
import { tally } from "@/lib/club-rules";
import { firstName, today } from "@/lib/rules";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${PRODUCT} Club`, robots: { index: false, follow: false } };
// What a friend sees after scanning. Never the fee, any amount of money, the mobile number or the gym.
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const p = await publicPerson((await params).code.toUpperCase()), plan = p && (await planOf(p.id)), t = plan && tally(plan, (await daysWent(p)).went, today());
  return <Themed look={{ style: "power", color: "#f5b301" }}><main className="pass club"><div className="club-top"><Link className="club-name" href="/club">{PRODUCT} <b>Club</b></Link></div>
    <section className="pass-top"><Plate /><h1>{!p ? "This QR isn't in the Club" : t && t.visits ? `${firstName(p.name)} went ${t.visits === 1 ? "once" : `${t.visits} times`}` : `${firstName(p.name)} is just starting`}</h1><p>{!p ? "The account may have been deleted." : !t ? "No gym plan added yet." : t.streak > 1 ? `${t.streak} gym days in a row, without a miss.` : t.missed ? `Missed ${t.missed} so far. Give them a push.` : "Not a single miss so far."}</p></section>
    <section className="card"><h2>What is your gym costing you?</h2><p className="note">Enter your fee and see what each day is worth. Free, for any gym.</p><Link className="btn main go" href={p ? `/club?via=${p.invite}` : "/club"}>Try it with my fee</Link></section></main></Themed>;
}
