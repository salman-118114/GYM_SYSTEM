import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { gymPage } from "@/lib/session";
import { getClosings, getExpenses, getMembers } from "@/lib/store";
import { toCall } from "@/lib/enquiries";
import { plural, rupees, today } from "@/lib/rules";
import { Head } from "../parts";
import type { Can } from "@/lib/session";
import { DeskSwitch, OwnPassword, SignOut } from "./buttons";
export const metadata: Metadata = { title: "More" };
export default async function More({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ owner?: string }> }) {
  const h = await gymPage((await params).slug), day = today();
  const [call, training, closed, spent] = await h.db(async (tx) => [await toCall(tx, day), (await getMembers(tx)).filter((m) => m.pt_ends && m.pt_ends >= day).length, (await getClosings(tx, 1))[0]?.day === day, (await getExpenses(tx, day, "9999-01-01")).reduce((t, x) => t + x.amount, 0)] as const);
  const items: [string, string, string, IconName, (keyof Can)?][] = [["checkin", "Check in", "Gate screen, and members without a phone", "scan"], ["enquiries", "Enquiries", call ? `${call} to follow up today` : "People who asked about joining", "phone"], ...(h.settings.trainers.length ? [["training", "Personal training", training ? `${plural(training, "member")} training now` : "Nobody at the moment", "weight"] as [string, string, string, IconName]] : []), ["cash", "Cash closing", closed ? "Closed for today" : "Count the drawer at the end of the day", "cash", "pay"], ["expenses", "Expenses", spent ? `${rupees(spent)} spent today` : "Nothing spent today", "receipt", "pay"], ["reports", "Reports", "This month compared with last month", "chart", "reports"], ["settings", "Settings", "Look, plans, bills, messages and rules", "sliders", "owner"]];
  return <div className="page"><Head title="More" note={!h.staff && h.desk ? "Front desk mode" : `Signed in as ${h.who}`} />
    <div className="menu">{items.filter(([, , , , need]) => !need || h.can[need]).map(([url, name, note, icon]) => <Link key={url} href={`${h.base}/${url}`}><i className="badge"><Icon name={icon} /></i><strong>{name}</strong><span className="num">{note}</span><Icon name="next" /></Link>)}{h.staff ? <OwnPassword slug={h.gym.slug} /> : <DeskSwitch slug={h.gym.slug} desk={h.desk} hasPin={Boolean(h.gym.pin_hash)} openNow={(await searchParams).owner === "1"} />}</div>
    <SignOut slug={h.gym.slug} /></div>;
}
