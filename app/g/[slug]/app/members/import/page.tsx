import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { gymPage } from "@/lib/session";
import { getMembers, getPlans } from "@/lib/store";
import { addDays, today } from "@/lib/rules";
import { Importer } from "./importer";
export const metadata: Metadata = { title: "Bring in members" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug, "pay"); if (!h.may.canWrite) redirect(`${h.base}/members`);
  const [plans, members] = await h.db(async (tx) => [await getPlans(tx), await getMembers(tx)] as const);
  return <Importer base={h.base} slug={h.gym.slug} soon={addDays(today(), 30)} plans={plans.map((p) => p.name)} known={members.map((m) => m.phone + "|" + m.name.toLowerCase())} />;
}
