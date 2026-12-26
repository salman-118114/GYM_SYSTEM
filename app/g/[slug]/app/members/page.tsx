import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { gymPage } from "@/lib/session";
import { getMembers, getPlans } from "@/lib/store";
import { planLeft, shortDate, statusOf, today, plural } from "@/lib/rules";
import { Head } from "../parts";
import { MemberList } from "./list";
export const metadata: Metadata = { title: "Members" };
export default async function Members({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug), day = today(), add = h.may.canWrite && h.can.pay, [members, plans] = await h.db(async (tx) => [await getMembers(tx), await getPlans(tx)] as const);
  return <div className="members"><Head title="Members" note={plural(members.length, "member")}>{add && <Link className="btn main add" href={`${h.base}/members/new`} ><Icon name="plus" />Add member</Link>}</Head>
    {members.length ? <MemberList base={h.base} rows={members.map((m) => { const s = statusOf(m, day, h.settings.graceDays); return { id: m.id, name: m.name, phone: m.phone, plan: m.plan_name, kind: s.kind, text: s.text, ends: `${m.ends < day ? "Ended" : "Until"} ${shortDate(m.ends)}`, left: planLeft(m, day, plans), ended: m.ends < day, due: m.due > 0 }; })} />
      : <section className="card blank"><i className="badge"><Icon name="people" /></i><h2>Add your first members</h2><p className="note wide-text">New people join with a plan and payment. If your gym already has members, bring them in with their end dates so nobody has to join again.</p>{add && <div className="sheet-acts"><Link className="btn main" href={`${h.base}/members/import`}>Bring in current members</Link><Link className="btn soft" href={`${h.base}/members/new`}>Add a new member</Link></div>}</section>}
    {members.length > 0 && add && <p style={{ marginTop: 24 }}><Link className="linklike" href={`${h.base}/members/import`}>Bring in current members from Excel</Link></p>}</div>;
}
