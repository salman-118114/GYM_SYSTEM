import type { Metadata, Viewport } from "next";
import { gymPage, findGym } from "@/lib/session";
import { Mark, Themed, lookOf } from "@/components/themed";
import { Toaster } from "@/components/ui";
import { Dock, Side, TrialBar } from "./shell";
import { DeskSwitch, SignOut } from "./more/buttons";
import { Quick } from "./quick";
import { themeVars } from "@/lib/theme";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const g = await findGym((await params).slug), icon = g?.logo_id ? `/img/${g.logo_id}` : `/g/${g?.slug}/icon`;
  return { title: { default: g?.name ?? "Gym", template: `%s | ${g?.name ?? "Gym"}` }, manifest: `/g/${g?.slug}/manifest`, icons: { icon, apple: icon }, appleWebApp: { capable: true, title: g?.name }, robots: { index: false } };
}
export async function generateViewport({ params }: P): Promise<Viewport> { const g = await findGym((await params).slug); return { themeColor: themeVars(g?.style ?? "iron", g?.color ?? "")["--bg"] }; }
export default async function Layout({ children, params }: P & { children: React.ReactNode }) {
  const h = await gymPage((await params).slug), slug = h.gym.slug, look = lookOf(h.gym);
  const trial = <TrialBar slug={slug} trial={h.may.trial} paused={h.may.paused} canWrite={h.may.canWrite} daysLeft={h.may.daysLeft} />;
  return <Themed look={look} className="shell">
    <Side base={h.base} can={h.can} training={h.settings.trainers.length > 0} gym={<><Mark look={look} /><p className="gym-name">{h.gym.name}</p></>} foot={<>{trial}<div className="side-foot">{h.staff ? <p className="side-who">{h.who}</p> : <DeskSwitch slug={slug} desk={h.desk} hasPin={Boolean(h.gym.pin_hash)} openNow={false} small />}<SignOut slug={slug} small /></div></>} />
    <div className="body"><div className="phone-only">{trial}</div><main className="app">{children}</main></div>
    <Dock base={h.base} /><Quick base={h.base} slug={slug} canWrite={h.may.canWrite} canPay={h.can.pay} /><Toaster /></Themed>;
}
