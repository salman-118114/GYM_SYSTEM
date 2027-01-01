import type { Metadata } from "next";
import { Themed } from "@/components/themed";
import { NewPassword } from "../../parts";
export const metadata: Metadata = { title: "New password", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><h1>Choose a new password</h1><NewPassword token={(await params).token} /></main></Themed>;
}
