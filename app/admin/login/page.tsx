import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Themed } from "@/components/themed";
import { PRODUCT } from "@/lib/brand";
import { isAdmin } from "@/lib/session";
import { AdminLogin } from "../ui";
export const metadata: Metadata = { title: "Admin", robots: { index: false } };
export default async function Page() { if (await isAdmin()) redirect("/admin"); return <Themed look={{ style: "power", color: "#f5b301" }}><main className="form-page"><p className="product">{PRODUCT}</p><h1>Admin sign in</h1><AdminLogin /></main></Themed>; }
