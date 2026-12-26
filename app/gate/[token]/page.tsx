import type { Metadata } from "next";
import { Themed, lookOf } from "@/components/themed";
import { gymAtGate } from "@/lib/accounts";
import { access } from "@/lib/rules";
import { Gate } from "./gate";
export const metadata: Metadata = { title: "Gate", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, gym = await gymAtGate(token);
  if (!gym) return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>This gate link doesn't work any more</h1><p className="lead">Open the new link from the Check in page of your gym's app.</p></main></Themed>;
  return <Themed look={lookOf(gym)} className="gate-page"><Gate token={token} look={lookOf(gym)} open={access(gym).canWrite} /></Themed>;
}
