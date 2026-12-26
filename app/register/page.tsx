import type { Metadata } from "next";
import "../_css/app.css";
import { PRODUCT } from "@/lib/brand";
import { isColor, isStyle } from "@/lib/theme";
import { Register } from "./register";
export const metadata: Metadata = { title: `Start free for 7 days | ${PRODUCT}`, description: "Register your gym and get an app with your own name, logo and colours in a few minutes. No card needed." };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { name, color, style } = await searchParams;
  return <Register product={PRODUCT} start={{ name: (typeof name === "string" ? name : "").slice(0, 40), color: isColor("#" + color) ? "#" + color : "#f5b301", style: isStyle(style) ? style : "iron", logo: null }} />;
}
