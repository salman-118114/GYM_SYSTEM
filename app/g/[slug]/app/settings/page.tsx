import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { getPlans } from "@/lib/store";
import { clock, dayOf, fullSite, longDate, shortDate, today } from "@/lib/rules";
import { siteOf } from "@/lib/accounts";
import { getStaff } from "@/lib/staff";
import { KINDS, WORDINGS, messageCounts, recentMessages, showWords } from "@/lib/whatsapp";
import { isTest } from "@/lib/online";
import * as P from "./premium";
import { lookOf } from "@/components/themed";
import { Tabs } from "@/components/ui";
import { SITE_URL } from "@/lib/brand";
import { Head, Sums } from "../parts";
import * as F from "./forms";
export const metadata: Metadata = { title: "Settings" };
export default async function Settings({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ part?: string }> }) {
  const h = await gymPage((await params).slug, "owner"), g = h.gym, slug = g.slug;
  const [plans, photos] = await h.db(async (tx) => [await getPlans(tx), (await tx`select id from images where kind = 'photo' order by created_at`).map((r) => r.id as string)] as const);
  const premium = h.has.premium, [staff, more] = premium ? await Promise.all([getStaff(g.id), h.db(async (tx) => ({ rows: await recentMessages(tx), counts: await messageCounts(tx, today()) }))]) : [[], null];
  // Staff and online payments only show with Premium, so Basic stays as simple as it was.
  const names = ["Look", "Plans", "Gym", ...(premium ? ["Staff", "Payments"] : []), "Messages", "Website", "Rules", "Account"], parts = names.map((n) => n.toLowerCase());
  const planName = g.plan === "trial" ? "Free trial" : g.plan === "basic" ? "Basic" : "Premium";
  return <div className="page"><Head title="Settings" back={`${h.base}/more`} note={g.name} />{!h.may.canWrite && <p className="verdict warn" style={{ marginBottom: 12 }}>You can look at your settings, but not change them until your plan starts.</p>}
    <Tabs names={names} param={parts} label="Settings" className="settings" start={Math.max(0, parts.indexOf((await searchParams).part ?? ""))}>
      <F.LookForm slug={slug} look={lookOf(g)} />
      <F.PlansForm key={plans.map((p) => p.id + p.price + p.name + p.days).join()} slug={slug} plans={plans} />
      <F.GymForm slug={slug} gym={{ name: g.name, area: g.area, city: g.city, phone: g.phone, opens: g.opens, closes: g.closes }} />
      {premium && <P.StaffForm key="staff" slug={slug} staff={staff.map((p) => ({ ...p }))} link={`${SITE_URL}/g/${slug}/login`} />}
      {premium && <P.PayForm key="pay" slug={slug} keyId={g.pay_key} test={isTest(g.pay_key)} />}
      <div className="stack">{more && <P.AutoForm slug={slug} auto={h.settings.auto} number={g.wa_number} ready={g.wa_ready} problem={g.wa_problem} words={Object.fromEntries(KINDS.map((k) => [k, showWords(k, [WORDINGS[k].example[0], ...WORDINGS[k].example.slice(1).map((x) => (x === "Iron Yard Fitness" ? g.name : x))])])) as Record<(typeof KINDS)[number], string>} counts={more.counts} rows={more.rows.map((r) => ({ id: r.id, name: r.name, url: `${h.base}/members/${r.member_id}`, kind: r.kind, status: r.status, problem: r.problem, at: `${shortDate(dayOf(r.created_at))}, ${clock(r.created_at)}` }))} />}<F.MessagesForm slug={slug} messages={h.settings.messages} /></div>
      <F.SiteForm slug={slug} site={fullSite(g.site)} status={g.site_status} trial={h.may.trial} photos={photos} link={siteOf(g)} own={h.has.domain ? "on" : g.domain && premium ? "soon" : premium ? "ask" : ""} />
      <F.RulesForm slug={slug} settings={h.settings} />
      <div className="stack"><section className="card"><h2>Your plan</h2><Sums rows={[["Plan", planName], ...(g.plan === "trial" ? [["Days left", String(h.may.daysLeft)]] : g.paid_until ? [["Paid until", longDate(g.paid_until)]] : []) as [string, string][], ["Your login", h.owner.email]]} /></section>{!premium && <P.AskPremium slug={slug} />}<F.SecurityForm slug={slug} hasPin={Boolean(g.pin_hash)} /></div>
    </Tabs></div>;
}
