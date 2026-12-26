import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Plate } from "@/components/roll";
import { Mark, Themed, lookOf } from "@/components/themed";
import { siteOf } from "@/lib/accounts";
import { PRODUCT, SITE_URL } from "@/lib/brand";
import { inGym } from "@/lib/db";
import { clockText, dayOf, fullSite, plural, rupees, waLink } from "@/lib/rules";
import { currentSession, findGym, isAdmin } from "@/lib/session";
import { getPlans } from "@/lib/store";
type P = { params: Promise<{ slug: string }> };
const live = (g: { site_status: string; plan: string; paused: boolean }) => g.site_status === "live" && g.plan !== "trial" && !g.paused;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const g = await findGym((await params).slug); if (!g) return { title: "Not found" };
  return { title: `${g.name}, ${g.area} ${g.city} | Gym plans and timings`, description: fullSite(g.site).about.slice(0, 155) || `${g.name} is a gym in ${g.area}, ${g.city}. See plans, prices and timings.`, robots: { index: live(g) }, alternates: { canonical: siteOf(g) }, icons: { icon: `/g/${g.slug}/icon` } };
}
export default async function GymSite({ params }: P) {
  const g = await findGym((await params).slug); if (!g) notFound();
  const look = lookOf(g), isLive = live(g), preview = !isLive && ((await currentSession())?.gym.id === g.id || (await isAdmin()));
  // Until the website is published, visitors only see the name and the staff sign-in.
  if (!isLive && !preview) return <Themed look={look}><main className="form-page"><div className="top"><Mark look={look} /><p className="gym-name">{g.name}</p></div><h1>{g.area}, {g.city}</h1><p className="lead">Members, use the pass link your gym sent you on WhatsApp.</p><a className="btn main go" href={`${SITE_URL}/g/${g.slug}/login`}>Staff sign in</a></main></Themed>;
  const [plans, photos] = await inGym(g.id, async (tx) => [await getPlans(tx), (await tx`select id from images where kind = 'photo' order by created_at`).map((r) => r.id as string)] as const), site = fullSite(g.site), wa = waLink(g.phone, `Hi ${g.name}, I'd like to know more about joining.`), map = site.map || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${g.name} ${site.address || g.area} ${g.city}`)}`;
  return <Themed look={look}>{preview && <div className="trial"><span>Preview. Only you can see this until it's published.</span></div>}
    <header className={`gs-hero ${photos[0] ? "photo" : ""}`}>{photos[0] ? <img src={`/img/${photos[0]}`} alt="" /> : <Plate />}<div>{look.logo && <Mark look={look} />}<h1>{g.name}</h1><p>{g.area}, {g.city}. Open {clockText(g.opens)} to {clockText(g.closes)}.</p><div className="gs-acts"><a className="btn main" href={wa}>Ask on WhatsApp</a><a className="btn soft" href={`tel:+91${g.phone}`}>Call us</a></div></div></header>
    <main className="gs"><section><h2>Plans</h2><ul className="gs-plans num">{plans.map((p) => <li key={p.id}><span>{p.name}<small>{plural(p.days, "day")}</small></span><b>{rupees(p.price)}</b></li>)}</ul></section>
      {site.about && <section><h2>About us</h2><p className="gs-about">{site.about}</p></section>}
      {photos.length > 1 && <section><h2>Inside {g.name}</h2><div className="gs-photos">{photos.slice(1).map((id) => <img key={id} src={`/img/${id}`} alt={`Inside ${g.name}`} loading="lazy" />)}</div></section>}
      <section className="gs-two"><div><h2>Visit us</h2><p className="gs-about">{site.address || `${g.area}, ${g.city}`}</p><div className="gs-acts"><a className="btn soft" href={map} rel="noopener">Get directions</a>{site.instagram && <a className="btn soft" href={site.instagram} rel="noopener">Instagram</a>}</div></div><div><h2>Timings</h2><p className="gs-about">{clockText(g.opens)} to {clockText(g.closes)}<br />+91 {g.phone}</p></div></section>
      <footer><span>© {dayOf(new Date()).slice(0, 4)} {g.name}</span><a href={`${SITE_URL}/g/${g.slug}/login`}>Staff sign in</a><a href={SITE_URL}>Made with {PRODUCT}</a></footer></main></Themed>;
}
