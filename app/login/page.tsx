import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "../_css/app.css";
import { PRODUCT } from "@/lib/brand";
import { Plate } from "@/components/roll";
import { Themed } from "@/components/themed";
import { currentSession } from "@/lib/session";
import { LoginForm } from "./forms";
export const metadata: Metadata = { title: `Sign in | ${PRODUCT}` };
export default async function Page() {
  const s = await currentSession();
  if (s) redirect(`/g/${s.gym.slug}/app`);
  return <Themed look={{ style: "power", color: "#f5b301" }} className="door"><div className="door-side"><Plate /><Link className="gym-name" href="/">{PRODUCT}</Link><p>Your gym, run from one place.</p></div><main className="form-page"><h1>Sign in to your gym</h1><LoginForm /><p className="note" style={{ marginTop: 24 }}>New here? <Link className="linklike" href="/register">Start your free 7 days</Link></p></main></Themed>;
}
