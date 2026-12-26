import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { getPlans } from "@/lib/store";
import { fullSite, longDate } from "@/lib/rules";
import { lookOf } from "@/components/themed";
import { Tabs } from "@/components/ui";
import { SITE_URL } from "@/lib/brand";
import { Head, Sums } from "../parts";
import * as F from "./forms";
export const metadata: Metadata = { title: "Settings" };
const PARTS = ["look", "plans", "gym", "messages", "website", "rules", "account"];
export default async function Settings({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ part?: string }> }) {
  const h = await gymPage((await params).slug, true), g = h.gym, slug = g.slug;
  const [plans, photos] = await h.db(async (tx) => [await getPlans(tx), (await tx`select id from images where kind = 'photo' order by created_at`).map((r) => r.id as string)] as const);
  const planName = g.plan === "trial" ? "Free trial" : g.plan === "basic" ? "Basic" : "Premium";
  return <div className="page"><Head title="Settings" back={`${h.base}/more`} note={g.name} />{!h.may.canWrite && <p className="verdict warn" style={{ marginBottom: 12 }}>You can look at your settings, but not change them until your plan starts.</p>}
    <Tabs names={["Look", "Plans", "Gym", "Messages", "Website", "Rules", "Account"]} param={PARTS} label="Settings" className="settings" start={Math.max(0, PARTS.indexOf((await searchParams).part ?? ""))}>
      <F.LookForm slug={slug} look={lookOf(g)} />
      <F.PlansForm key={plans.map((p) => p.id + p.price + p.name + p.days).join()} slug={slug} plans={plans} />
      <F.GymForm slug={slug} gym={{ name: g.name, area: g.area, city: g.city, phone: g.phone, opens: g.opens, closes: g.closes }} />
      <F.MessagesForm slug={slug} messages={h.settings.messages} />
      <F.SiteForm slug={slug} site={fullSite(g.site)} status={g.site_status} trial={h.may.trial} photos={photos} link={`${SITE_URL}/g/${slug}`} />
      <F.RulesForm slug={slug} settings={h.settings} />
      <div className="stack"><section className="card"><h2>Your plan</h2><Sums rows={[["Plan", planName], ...(g.plan === "trial" ? [["Days left", String(h.may.daysLeft)]] : g.paid_until ? [["Paid until", longDate(g.paid_until)]] : []) as [string, string][], ["Your login", h.owner.email]]} /></section><F.SecurityForm slug={slug} hasPin={Boolean(g.pin_hash)} /></div>
    </Tabs></div>;
}
