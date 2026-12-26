import type { Metadata } from "next";
import { gymPage } from "@/lib/session";
import { getClosings, getDrawer } from "@/lib/store";
import { rupees, shortDate, today, weekDate } from "@/lib/rules";
import { Head } from "../parts";
import { CashCount } from "./count";
import { verdict } from "./verdict";
export const metadata: Metadata = { title: "Cash closing" };
export default async function Cash({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug, "pay"), day = today(), [past, drawer] = await h.db(async (tx) => [await getClosings(tx), await getDrawer(tx, day)] as const), now = past.find((c) => c.day === day) ?? null;
  // Only says whether cash moved after closing; the expected amount is never sent before the count.
  const moved = Boolean(now && (now.cash_in !== drawer.cash_in || now.cash_out !== drawer.cash_out));
  return <div className="page"><Head title="Cash closing" note={weekDate(day)} back={`${h.base}/more`} /><div className="halves"><section className="card" aria-label="Today's count"><CashCount key={now ? `${now.counted}-${now.leave}` : "open"} slug={h.gym.slug} closed={now} moved={moved} canWrite={h.may.canWrite} /></section>
    <section className="card"><h2>Past days</h2><ul>{past.map((c) => { const [tone, text] = verdict(c.counted - (c.opening + c.cash_in - c.cash_out)); return <li className="row off-row" key={c.day}><div className="who"><strong>{shortDate(c.day)}</strong><span className="num">Counted {rupees(c.counted)}{c.reason && `, ${c.reason}`}</span></div><span className={`state ${tone} num`}>{text}</span></li>; })}{!past.length && <li className="empty">Your closings will show here.</li>}</ul></section></div></div>;
}
