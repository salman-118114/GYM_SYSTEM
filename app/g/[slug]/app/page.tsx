import Link from "next/link";
import type { CSSProperties } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Plate, Ring, Roll } from "@/components/roll";
import { Mark, lookOf } from "@/components/themed";
import { gymPage } from "@/lib/session";
import * as s from "@/lib/store";
import { byPlan, MODES, clock, profitOf, daysBetween, firstName, followLists, initials, monthAfter, monthBefore, monthName, planLeft, plural, rupees, today, waLink, weekDate } from "@/lib/rules";
import { MonthChart } from "./charts";
import { FollowUp } from "./follow-up";
import { Bars, Sums } from "./parts";
import { payProblems } from "@/lib/online";
import { toCall } from "@/lib/enquiries";
import { SUPPORT_WHATSAPP } from "@/lib/brand";
import { ClearProblem, ClearScans, KeepFresh } from "./shell";
import { AskSite } from "./ask-site";
import { HideChecklist } from "./more/buttons";
export const dynamic = "force-dynamic";
const RESULT: Record<string, [string, string]> = { good: ["", ""], warn: ["", ""], expired: ["Plan ended", "bad"], repeat: ["Scanned again", "warn"] };

export default async function Today({ params }: { params: Promise<{ slug: string }> }) {
  const h = await gymPage((await params).slug), day = today(), month = day.slice(0, 7), last = monthBefore(month), n = Number(day.slice(8)), { gym, settings, base, desk, can } = h, write = h.may.canWrite;
  const d = await h.db(async (tx) => ({ members: await s.getMembers(tx), plans: await s.getPlans(tx), visits: await s.getVisits(tx, day), now: await s.monthFigures(tx, month, day), before: await s.monthFigures(tx, last, day), reminded: await s.getReminded(tx, day), paid: await s.getPayments(tx, day, "9999-01-01"), off: await s.getDiscounts(tx, month + "-01", monthAfter(month) + "-01"), closed: (await s.getClosings(tx, 1))[0]?.day === day, call: await toCall(tx, day), odd: can.owner ? await payProblems(tx) : [] }));
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date())), hello = `Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}${!h.staff && !can.owner ? "" : `, ${firstName(h.who)}`}`;
  const top = (note: string) => <header className="hello"><div className="hello-gym phone-only"><Mark look={lookOf(gym)} /><p className="gym-name">{gym.name}</p></div><div><p className="date">{weekDate(day)}</p><h1>{hello}</h1><p className="brief">{note}</p></div>{write && can.pay && d.members.length > 0 && <Link className="btn main add" href={`${base}/members/new`}><Icon name="plus" />Add member</Link>}</header>;

  const steps: { done: boolean; name: string; note: string; go: string; url: string; icon: IconName }[] = [
    { done: settings.plansChecked, name: "Check your plans and prices", note: "We filled in common ones. Change them to yours.", go: "Check plans", url: "/settings?part=plans", icon: "rupee" },
    { done: d.members.length > 0, name: "Bring in your members", note: "All together from Excel, or one at a time.", go: "Bring in members", url: "/members/import", icon: "people" },
    { done: settings.gateOpened, name: "Open the gate screen", note: "On any phone or tablet at your entrance.", go: "Set up the gate", url: "/checkin", icon: "scan" }];
  const left = steps.filter((x) => !x.done).length, next = steps.findIndex((x) => !x.done), setup = can.owner && !settings.checklistHidden && left > 0 && write;

  const askSite = can.owner && gym.ask_site_at && gym.ask_site_at <= new Date() && <AskSite slug={gym.slug} link={SUPPORT_WHATSAPP && waLink(SUPPORT_WHATSAPP, `Hey, I want to build a website for my gym, ${gym.name}, in ${gym.area}, ${gym.city}.`)} />;

  // On the first day there is nothing to report yet, so the screen shows what to do instead.
  if (setup && !d.members.length) return <><KeepFresh />{top(`${left === 3 ? "Three steps" : left === 2 ? "Two steps" : "One step"} and ${gym.name} is ready to run from here.`)}
    {askSite}<div className="first"><ol className="first-steps">{steps.map((x, i) => <li key={x.name} className={x.done ? "done" : i === next ? "next" : ""}><Link href={base + x.url}>{i === next && <Plate />}
      <span className="tick">{x.done ? <Icon name="check" /> : <b>{i + 1}</b>}</span>
      <div className="first-pic num" aria-hidden="true">{i === 0 ? d.plans.slice(0, 3).map((p) => <span key={p.id}>{p.name}<b>{rupees(p.price)}</b></span>) : i === 1 ? [["RV", .8], ["FK", .45], ["MP", .2]].map(([t, l]) => <Ring key={t as string} text={t as string} left={l as number} />) : <i className="first-gate"><Icon name="scan" /></i>}</div>
      <h2>{x.name}</h2><p>{x.done ? "Done" : x.note}</p><span className="first-go">{x.done ? "Look again" : x.go}<Icon name="next" /></span></Link></li>)}</ol>
      <section className="after"><h2>What this page shows once your first member joins</h2><ul>{([["rupee", "Money in today, by UPI, cash and card"], ["people", "Who owes you, and whose plan is ending"], ["scan", "Who has walked in, as it happens"]] as [IconName, string][]).map(([i, t]) => <li key={t}><i className="badge"><Icon name={i} /></i>{t}</li>)}</ul><HideChecklist slug={gym.slug} /></section></div></>;

  const lists = followLists(d.members, day, settings.absentAfterDays), active = d.members.filter((m) => m.ends >= day), collected = d.paid.reduce((t, p) => t + p.amount, 0), due = lists.due.reduce((t, r) => t + r.member.due, 0);
  const by = [...MODES, ...(h.has.pay || d.paid.some((p) => p.mode === "Online") ? ["Online"] : [])].map((m) => [m, d.paid.filter((p) => p.mode === m).reduce((t, p) => t + p.amount, 0)] as const);
  const inNow = d.visits.filter((v) => v.result === "good" || v.result === "warn"), hourOf = (at: Date) => (at.getUTCHours() + 5 + (at.getUTCMinutes() >= 30 ? 1 : 0)) % 24;
  const open = Number(gym.opens.slice(0, 2)), close = Math.max(open + 1, Number(gym.closes.slice(0, 2)) + (gym.closes.endsWith("00") ? 0 : 1)), seen = inNow.map((v) => hourOf(v.at)), from = Math.min(open, ...seen), to = Math.max(close, ...seen.map((x) => x + 1)), hours = Array.from({ length: to - from }, (_, i) => seen.filter((x) => x === from + i).length), most = Math.max(1, ...hours);
  const days = (m: string) => daysBetween(m + "-01", monthAfter(m) + "-01"), daily = (f: s.MonthFigures, m: string) => Array.from({ length: days(m) }, (_, i) => f.daily[`${m}-${String(i + 1).padStart(2, "0")}`] ?? 0), lastSame = daily(d.before, last).slice(0, n).reduce((a, b) => a + b, 0);
  const hourName = (x: number) => `${x % 12 || 12} ${x < 12 ? "am" : "pm"}`, who = new Map(d.members.map((m) => [m.id, m]));
  const ptEnding = d.members.filter((m) => m.pt_ends && m.pt_ends >= day && daysBetween(day, m.pt_ends) <= 7).length;
  const turned = [...new Map(d.visits.filter((v) => v.result === "expired" && (who.get(v.member_id)?.ends ?? day) < day).map((v) => [v.member_id, v])).values()].slice(0, 2);
  const brief = due || lists.expiring.length ? [due && `${plural(lists.due.length, "member")} ${lists.due.length === 1 ? "owes" : "owe"} you ${rupees(due)}`, lists.expiring.length && `${plural(lists.expiring.length, "plan")} ${lists.expiring.length === 1 ? "ends" : "end"} this week`].filter(Boolean).join(", and ") + "." : "Everyone has paid, and no plans end this week.";
  const diff = d.now.collected - lastSame, twice = s.scannedTwice(d.visits), limit = settings.repeatScanHours;
  const again = (t: (typeof twice)[number]) => <li key={t.id}><Link href={`${base}/members/${t.id}`}><span><b>{t.name}</b><span className="num">{t.first && `Checked in ${clock(t.first)}. `}Scanned again {t.again.length > 3 && `${t.again.length} times, last at `}{t.again.slice(t.again.length > 3 ? -1 : 0).map(clock).join(", ")}</span></span><Icon name="next" /></Link>{can.owner && write && <ClearScans slug={gym.slug} id={t.id} name={t.name} upTo={t.again.at(-1)!} />}</li>;
  return <><KeepFresh seconds={10} />{top(brief)}
    <div className="grid">
      {twice.length > 0 && <section className="card twice" role="alert" aria-labelledby="t-t"><header><Icon name="warn" /><div><h2 id="t-t">Scanned twice today: {plural(twice.length, "member")}</h2><p>The same QR was used again{limit > 0 && ` within ${plural(limit, "hour")}`}. Check that nobody is sharing it{can.owner && write && ", then clear it"}.</p></div></header>
        <ul>{twice.slice(0, 2).map(again)}</ul>{twice.length > 2 && <details><summary>Show {twice.length - 2} more</summary><ul>{twice.slice(2).map(again)}</ul></details>}</section>}
      {d.odd.length > 0 && <section className="card twice odd" role="alert" aria-labelledby="o-p"><header><Icon name="warn" /><div><h2 id="o-p">An online payment needs a look</h2></div></header><ul>{d.odd.map((p) => <li key={p.id}><Link href={`${base}/members/${p.member_id}`}><span><b>{p.name}</b><span className="num">{p.problem}</span></span><Icon name="next" /></Link><ClearProblem slug={gym.slug} id={p.id} /></li>)}</ul></section>}
      {askSite}
      {setup && <section className="card setup" aria-label="Get your gym ready"><p><b>{plural(3 - left, "step")} done, {left} to go</b></p><ul>{steps.map((x, i) => <li key={x.name} className={x.done ? "done" : i === next ? "next" : ""}><Link href={base + x.url}><span className="tick">{x.done ? <Icon name="check" /> : <b>{i + 1}</b>}</span>{x.name}</Link></li>)}</ul><HideChecklist slug={gym.slug} /></section>}
      <section className="tile take num" aria-labelledby="take"><Plate /><h2 id="take">Collected today</h2><p className="value"><Roll text={rupees(collected)} /></p><p>{d.paid.length ? plural(d.paid.length, "payment") : "No payments yet"}</p>
        <div className="mix" aria-hidden="true">{collected > 0 && by.map(([m, v]) => v > 0 && <i key={m} className={m} style={{ flexGrow: v }} />)}</div><dl className="split">{by.map(([m, v]) => <div key={m}><dt><i className={m} aria-hidden="true" />{m}</dt><dd>{rupees(v)}</dd></div>)}</dl></section>
      <section className="stats num" aria-label="Key numbers">{([["Dues to collect", rupees(due), plural(lists.due.length, "member"), "/dues", "rupee"], ["Checked in today", String(new Set(inNow.map((v) => v.member_id)).size), inNow[0] ? `Last at ${clock(inNow[0].at)}` : "Nobody yet", "/checkin", "scan"], ["Active members", String(active.length), `${d.now.joined} joined this month`, "/members", "people"]] as [string, string, string, string, IconName][]).map(([k, v, t, url, icon]) => <Link className="tile" key={k} href={base + url}><h2>{k}</h2><p className="value"><Roll text={v} /></p><p>{t}</p><i className="badge"><Icon name={icon} /></i></Link>)}</section>
      <div className="col">
      <section className="card" aria-labelledby="f-t"><h2 id="f-t">Needs you today</h2>
        {(turned.length > 0 || d.call > 0 || ptEnding > 0 || (can.pay && hour >= 20 && !d.closed)) && <ul className="notices">{turned.map((v) => <li key={v.id}><Link href={`${base}/members/${v.member_id}`}><Icon name="warn" /><span><b>{v.name}</b> came at {clock(v.at)}, but the plan has ended</span><Icon name="next" /></Link></li>)}{d.call > 0 && <li><Link href={`${base}/enquiries`}><Icon name="phone" /><span><b>{plural(d.call, "person", "people")}</b> to call about joining</span><Icon name="next" /></Link></li>}{ptEnding > 0 && <li><Link href={`${base}/training`}><Icon name="weight" /><span><b>Personal training</b> ends this week for {plural(ptEnding, "member")}</span><Icon name="next" /></Link></li>}{can.pay && hour >= 20 && !d.closed && <li><Link href={`${base}/cash`}><Icon name="cash" /><span><b>Close the cash</b> before you leave</span><Icon name="next" /></Link></li>}</ul>}
        <FollowUp base={base} slug={gym.slug} gym={gym.name} day={day} lists={{ due: lists.due, expiring: lists.expiring, absent: lists.absent }} plans={d.plans} reasons={can.discount ? settings.discountReasons : null} canPay={can.pay} messages={settings.messages} reminded={d.reminded} canWrite={write} first={5} /></section>
      <section className="card" aria-labelledby="m-t"><div className="head"><h2 id="m-t">Money in {monthName(month)}</h2><p className="big num"><Roll text={rupees(d.now.collected)} /></p><p>{lastSame ? <><span className={diff >= 0 ? "up" : "down"}>{rupees(Math.abs(diff))} {diff >= 0 ? "more" : "less"}</span> than {monthName(last)} by this day</> : "Next month you'll see how it compares."}</p></div><MonthChart now={daily(d.now, month)} before={daily(d.before, last)} today={n} names={[monthName(month), monthName(last)]} /></section>
      <section className="card" aria-labelledby="b-t"><h2 id="b-t">Active members by plan</h2><Bars rows={byPlan(d.plans, active)} /></section>
      </div><div className="col">
      <section className="card live" aria-labelledby="c-t"><h2 id="c-t"><i className="pulse" aria-hidden="true" />At the gate</h2>{inNow.length > 0 && <div className="hours num" role="img" aria-label={`Check-ins by hour. ${hours.map((c, i) => c ? `${hourName(from + i)}: ${c}` : "").filter(Boolean).join(", ")}`}>{hours.map((c, i) => <div key={i} title={`${hourName(from + i)}: ${plural(c, "check-in")}`} className={from + i === hour ? "nowh" : ""}><i style={{ height: `${(c / most) * 100}%`, "--n": i } as CSSProperties} /><span aria-hidden="true">{(i % 3 === 0) ? (from + i) % 12 || 12 : ""}</span></div>)}</div>}
        <ul className="feed">{d.visits.slice(0, 7).map((v) => { const m = who.get(v.member_id); return <li key={v.id}><Link href={`${base}/members/${v.member_id}`}><Ring text={initials(v.name)} left={m ? planLeft(m, day, d.plans) : 0} tone={RESULT[v.result][1] || "good"} /><span className="who"><strong>{v.name}</strong>{RESULT[v.result][0] && <span className={RESULT[v.result][1]}>{RESULT[v.result][0]}</span>}</span><time className="num">{clock(v.at)}</time></Link></li>; })}{!d.visits.length && <li className="empty">Check-ins will show here as members scan.</li>}</ul></section>
      <div className="stack">{!desk && <section className="card" aria-labelledby="p-t"><div className="head"><h2 id="p-t">Profit so far</h2><p className="big num"><Roll text={rupees(profitOf(d.now))} /></p><p>{h.has.premium ? "The front desk doesn't see this" : "Only the owner sees this"}</p></div><Sums rows={[["Collected", rupees(d.now.collected)], ["Expenses", rupees(d.now.spent)], ...(d.now.refunded ? [["Refunded online", rupees(d.now.refunded)] as [string, string]] : [])]} /><Link className="link" href={`${base}/reports`}>See reports</Link></section>}
        <section className="card" aria-labelledby="a-t"><h2 id="a-t">Members this month</h2><dl className="trio num">{[["Joined", d.now.joined], ["Renewed", d.now.renewed], ["Left", d.now.ended]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section></div>
      <section className="card" aria-labelledby="o-t"><h2 id="o-t">Discounts given</h2><ul>{d.off.slice(0, 4).map((o) => <li className="row off-row" key={o.id}><div className="who"><strong>{o.name}</strong><span>{o.plan_name}, {o.discount_reason}</span></div><span className="off-what num"><b>{rupees(o.full_price - o.price)} off</b><span>{rupees(o.price)}</span></span></li>)}{!d.off.length && <li className="empty">None this month.</li>}</ul></section>
      </div>
    </div></>;
}
