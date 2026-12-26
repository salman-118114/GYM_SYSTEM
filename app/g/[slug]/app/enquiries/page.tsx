import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { enquiryFigures, getEnquiries } from "@/lib/enquiries";
import { monthAfter, monthName, today } from "@/lib/rules";
import { Head, Sums } from "../parts";
import { EnquiryList, NewEnquiry } from "./work";
export const metadata: Metadata = { title: "Enquiries" };
export default async function Enquiries({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ new?: string }> }) {
  const h = await gymPage((await params).slug), day = today(), month = day.slice(0, 7), [rows, n] = await h.db(async (tx) => [await getEnquiries(tx, day), await enquiryFigures(tx, month + "-01", monthAfter(month) + "-01")] as const);
  const start = (await searchParams).new === "1";
  return <div className="page"><Head title="Enquiries" back={`${h.base}/more`} note="People who asked about joining">{h.may.canWrite && <NewEnquiry key={String(start)} slug={h.gym.slug} day={day} start={start} />}</Head>
    <div className="stack"><section className="card"><EnquiryList slug={h.gym.slug} base={h.base} gym={h.gym.name} day={day} rows={rows.map((r) => ({ ...r }))} template={h.settings.messages.enquiry} canWrite={h.may.canWrite} canJoin={h.may.canWrite && h.can.pay} by={h.has.premium} /></section>
      <section className="card"><h2>Asked in {monthName(month)}</h2><Sums rows={[["Enquiries", String(n.asked)], ["Joined so far", String(n.joined)]]} /></section></div></div>;
}
