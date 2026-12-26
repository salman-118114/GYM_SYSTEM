import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { gymPage } from "@/lib/session";
import { getMembers, getPlans } from "@/lib/store";
import { getEnquiry } from "@/lib/enquiries";
import { today } from "@/lib/rules";
import { AddMember } from "./form";
export const metadata: Metadata = { title: "Add member" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }) {
  const h = await gymPage((await params).slug, "pay"); if (!h.may.canWrite) redirect(`${h.base}/members`);
  const from = (await searchParams).from, [plans, members, asked] = await h.db(async (tx) => [await getPlans(tx), await getMembers(tx), await getEnquiry(tx, from)] as const);
  return <AddMember asked={asked && { name: asked.name, phone: asked.phone, note: asked.note }} base={h.base} slug={h.gym.slug} day={today()} plans={plans} reasons={h.can.discount ? h.settings.discountReasons : null} phones={Object.fromEntries(members.filter((m) => m.phone).map((m) => [m.phone, [m.id, m.name] as [string, string]]))} />;
}
