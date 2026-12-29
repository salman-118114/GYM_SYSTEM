import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { getMembers, getPlans, getReminded, getRhythm } from "@/lib/store";
import { followLists, plural, rupees, slowingDown, today, type ListKey } from "@/lib/rules";
import { Plate, Roll } from "@/components/roll";
import { FollowUp } from "../follow-up";
import { Head } from "../parts";
export const metadata: Metadata = { title: "Dues" };
export default async function Dues({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ list?: string }> }) {
  const h = await gymPage((await params).slug), day = today(), [members, plans, reminded, rhythm] = await h.db(async (tx) => [await getMembers(tx), await getPlans(tx), await getReminded(tx, day), await getRhythm(tx, day)] as const), { due, expiring, ended, absent } = followLists(members, day, h.settings.absentAfterDays), slowing = slowingDown(members, rhythm, day, h.settings.absentAfterDays);
  const late = due.filter((r) => r.days > 7).length;
  return <div className="page"><Head title="Dues and renewals" /><section className="tile take num"><Plate /><h2>To collect</h2><p className="value"><Roll text={rupees(due.reduce((t, r) => t + r.member.due, 0))} /></p><p>{due.length ? `From ${plural(due.length, "member")}${late ? `, ${late} more than a week late` : ""}` : "Everyone has paid up"}</p></section>
    <section className="card"><FollowUp base={h.base} slug={h.gym.slug} gym={h.gym.name} day={day} lists={{ due, expiring, ended, slowing: slowing.rows, absent }} learning={!slowing.ready} start={(await searchParams).list as ListKey} plans={plans} reasons={h.can.discount ? h.settings.discountReasons : null} canPay={h.can.pay} messages={h.settings.messages} reminded={reminded} canWrite={h.may.canWrite} /></section></div>;
}
