import type { Metadata } from "next";
import Link from "next/link";
import "../../_css/app.css";
import { ResetForm } from "@/app/login/forms";
import { Plate } from "@/components/roll";
import { Mark, Themed, lookOf } from "@/components/themed";
import { readReset } from "@/lib/accounts";
export const metadata: Metadata = { title: "New password", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, r = await readReset(token);
  if (!r) return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>This link doesn't work any more</h1><p className="lead">It may have been used, or it's more than a day old. Ask for a new one from the sign-in page.</p><Link className="btn main go" href="/login">Go to sign in</Link></main></Themed>;
  const look = lookOf(r as unknown as Parameters<typeof lookOf>[0]);
  return <Themed look={look} className="door"><div className="door-side"><Plate /><Mark look={look} /><p className="gym-name">{look.name}</p></div><main className="form-page"><h1>Choose a new password</h1><ResetForm token={token} /></main></Themed>;
}
