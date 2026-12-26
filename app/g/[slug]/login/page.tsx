import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "@/app/login/forms";
import { Plate } from "@/components/roll";
import { Mark, Themed, lookOf } from "@/components/themed";
import { PRODUCT } from "@/lib/brand";
import { currentSession, findGym } from "@/lib/session";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const g = await findGym((await params).slug); return { title: g ? `Sign in | ${g.name}` : "Not found", robots: { index: false } }; }
export default async function Page({ params }: P) {
  const g = await findGym((await params).slug), s = await currentSession();
  if (!g) notFound();
  if (s?.gym.id === g.id) redirect(`/g/${g.slug}/app`);
  const look = lookOf(g);
  return <Themed look={look} className="door"><div className="door-side"><Plate /><Mark look={look} /><p className="gym-name">{g.name}</p><p>{g.area}, {g.city}</p></div><main className="form-page"><h1>Staff sign in</h1><p className="lead">Members don't need to sign in. Use the pass link your gym sent you.</p><LoginForm slug={g.slug} /><p className="powered">Runs on {PRODUCT}</p></main></Themed>;
}
