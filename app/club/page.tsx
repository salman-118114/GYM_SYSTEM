import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Plate } from "@/components/roll";
import { Qr } from "@/components/qr";
import { Themed } from "@/components/themed";
import { Toaster } from "@/components/ui";
import { PRODUCT, SITE_URL, SUPPORT_WHATSAPP } from "@/lib/brand";
import { currentPerson, daysWent, fromGym, planOf } from "@/lib/club";
import { WEEK, days, stateOf, tally, weekday } from "@/lib/club-rules";
import { alertKey } from "@/lib/alerts";
import { crewOf, inviteCode, inviteOf } from "@/lib/crew";
import { addDays, firstName, longDate, minuteOf, monthAfter, monthBefore, monthName, plural, rupees, shortDate, today, waLink } from "@/lib/rules";
import { CATCH, Install } from "./install";
import { moving } from "@/lib/move";
import { promiseCards } from "@/lib/promise";
import { Promises, WinBack } from "./push-on";
import { CrewLine, Modules } from "./modules";
import { CrewCard, CrewInvite, Reminder } from "./crew";
import { Account, Door, GoButton, PlanForm, PlanSheet, ShareCard } from "./parts";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${PRODUCT} Club: don't let your gym fee go to waste`, description: "Enter what you paid for your gym. See what each day is worth, and how much is cut when you miss one. Free, for any gym.", manifest: "/club/manifest", icons: { icon: "/icon.svg", apple: "/club-apple-180.png" }, appleWebApp: { capable: true, title: PRODUCT, statusBarStyle: "default" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f0f0f0" };
const LOOK = { style: "power", color: "#f5b301" };
const Name = () => <Link className="club-name" href="/club">{PRODUCT} <b>Club</b></Link>;

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string; via?: string }> }) {
  const q = await searchParams, [p, invite] = await Promise.all([currentPerson(), inviteOf(q.via)]), day = today();
  if (!p) return <Themed look={LOOK} className="door"><div className="door-side club-side"><Plate /><Name /><p className="club-say">You paid for every day.</p><p>Miss one, and its money is cut.</p></div>
    <main className="form-page"><Door via={invite ? q.via! : ""} invite={invite && { from: invite.from, crew: invite.crew?.name ?? "" }} help={SUPPORT_WHATSAPP ? waLink(SUPPORT_WHATSAPP, `Hi, I forgot my ${PRODUCT} Club password.`) : ""} /></main></Themed>;
  const [plan, crew, appKey, mine] = await Promise.all([planOf(p.id), crewOf(p.id, day), alertKey(), inviteCode(p.id)]), known = p.member_id ? await fromGym(p.member_id, day) : null;
  const asks = invite?.crew && invite.crew.code !== crew?.code ? <CrewInvite from={invite.from} crew={invite.crew} mine={crew?.name ?? ""} /> : null;
  if (!plan) return <Themed look={LOOK}><main className="form-page"><Name />{asks}<h1>Hi {firstName(p.name)}, what did you pay?</h1><p className="lead">We split it into days, so you can see what each one is worth.</p><PlanForm today={day} start={known} /><Account gym={p.gym} /></main><Toaster /></Themed>;

  const { went, gate, moved } = await daysWent(p), t = tally(plan, went, day, moved), state = (d: string) => stateOf(plan, went, d, day, moved), now = state(day), ago = addDays(day, -1);
  const asked = q.m, lo = plan.starts.slice(0, 7), hi = plan.ends.slice(0, 7), here = day.slice(0, 7), wanted = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? "") ? asked! : here, month = wanted < lo ? lo : wanted > hi ? hi : wanted;
  const all = days(month + "-01", addDays(monthAfter(month) + "-01", -1)), share = (n: number) => `${(100 * n) / plan.fee}%`;
  const WORD = { went: "you went", cut: "missed", today: "today", rest: "rest day", next: "still to come", old: "before you joined the Club", out: "not in your plan", won: "rest day, and you moved" };
  const [running, promised] = await Promise.all([moving(p.id), promiseCards(p.id, plan, went, day)]), wins = (now === "rest" && t.lost > 0) || Boolean(running) || (now === "won" && t.won > 0);
  const waiting = now === "today" ? crew?.waiting ?? [] : [];
  const headline = t.over ? `${rupees(t.cut)} was cut` : `${rupees(plan.fee - t.cut)} is still yours`;
  const say = t.over ? `This plan ended on ${longDate(plan.ends)}. You used ${rupees(t.usedMoney)} of ${rupees(plan.fee)}.` : t.early ? `Your plan starts on ${longDate(plan.starts)}. Each day will be worth ${rupees(t.perDay)}.`
    : now === "went" ? "You went today. Nothing is cut." : now === "won" ? "Rest day, and you still moved. Nothing is cut." : now === "rest" ? "Today is your rest day. Nothing is cut." : `Go today, or ${rupees(t.perDay)} is cut at midnight.`;
  const plans = <PlanSheet today={day} plan={{ fee: plan.fee, starts: plan.starts, ends: plan.ends, rest: plan.rest, before: plan.before }} counted={plan.counted_from} over={t.over} next={known && known.starts > plan.ends ? known : null} />;
  return <Themed look={LOOK}><script dangerouslySetInnerHTML={{ __html: CATCH }} /><main className="pass club"><div className="club-top"><Name /></div>{asks}
    <Modules today={<><section className="pass-top"><Plate /><h1 className="num">{headline}</h1><p className="num">{say}</p>{waiting.length > 0 && <p className="club-waiting">{waiting.length > 2 ? `${waiting[0]} and ${waiting.length - 1} more` : waiting.join(" and ")} {waiting.length > 1 ? "are" : "is"} waiting for you.</p>}
      {!t.over && !t.early && <GoButton went={now === "went"} gate={gate.has(day)} yesterday={state(ago) === "cut" ? rupees(t.perDay) : ""} />}</section>
    {wins && <WinBack worth={rupees(t.perDay)} running={running} won={now === "won" && !running} />}<Promises cards={promised} crew={(crew?.mates.length ?? 0) > 1} /><Install link={`${SITE_URL}/club`} /><Reminder appKey={appKey} />
      <section className="card club-fee num"><h2>Your {rupees(plan.fee)}</h2><div className="fee-bar" aria-hidden="true"><i className="used" style={{ width: share(t.usedMoney) }} /><i className="cut" style={{ width: share(t.cut) }} /></div>
      <dl><div className="used"><dt>Used</dt><dd>{rupees(t.usedMoney)}</dd><dd>{plural(t.used, "day")}{t.won > 0 && ` + ${t.won} won back`}</dd></div><div className="cut"><dt>Cut</dt><dd>{rupees(t.cut)}</dd><dd>{plural(t.lost, "day")}</dd></div><div className="left"><dt>To come</dt><dd>{rupees(t.left)}</dd><dd>{plural(t.daysLeft, "day")}</dd></div></dl></section>
    <div className="club-two num"><section className="tile"><h2>One visit costs you</h2><p className="value">{t.perVisit === null ? "–" : rupees(t.perVisit)}</p><p>{t.over ? plural(t.visits, "visit") : `Go once more and it's ${rupees(t.nextVisit)}`}</p></section><section className="tile"><h2>In a row</h2><p className="value">{t.streak}</p><p>{t.streak ? `gym ${t.streak === 1 ? "day" : "days"} without a miss` : t.over ? "This plan is over" : "Go today to start"}</p></section></div>
      {t.over && plans}{crew && <CrewLine name={crew.name} text={crew.mates.length < 2 ? "Only you so far. Invite a friend." : `${crew.mates.filter((m) => m.now === "went").length} of ${crew.mates.length} went today`} />}</>}
      crew={<CrewCard crew={crew} day={day} minute={minuteOf(new Date())} site={SITE_URL} />}
      days={<><section className="card club-month num"><header><h2>{monthName(month)} {month.slice(0, 4)}</h2>{month > lo && <Link className="btn soft" scroll={false} href={`/club?tab=days&m=${monthBefore(month)}`}>Earlier</Link>}{month < hi && <Link className="btn soft" scroll={false} href={`/club?tab=days&m=${monthAfter(month)}`}>Later</Link>}</header>
      <ol className="days">{WEEK.map((w) => <li key={w} className="wk" aria-hidden="true">{w}</li>)}{all.map((d, i) => { const s = state(d); return <li key={d} className={`${s} ${d === day ? "now" : ""}`} style={i ? undefined : { gridColumnStart: weekday(d) + 1 }}><span className="sr">{shortDate(d)}: {WORD[s]}</span><b aria-hidden="true">{+d.slice(8)}</b>{(s === "cut" || s === "went" || s === "won") && <small aria-hidden="true">{s === "cut" ? `−${rupees(t.perDay)}` : "✓"}</small>}</li>; })}</ol>
      <p className="note">Each gym day is worth about {rupees(t.perDay)}.{plan.rest.length > 0 && ` Rest days: ${plan.rest.slice().sort().map((r) => WEEK[r]).join(", ")}.`}</p>{t.lost > 0 && !t.over && <p className="note" style={{ marginTop: 8 }}>{plan.rest.length ? "Move on a rest day, and one missed day's money comes back." : "Is your gym closed one day a week? Add it below as a rest day. Moving on that day wins a missed day's money back."}</p>}</section>{!t.over && plans}</>}
      me={<><section className="card club-qr"><h2>Your QR</h2><div className="code"><Qr text={`${SITE_URL}/c/${p.code}`} label="Your Racklane Club QR code" /></div><p className="note">{p.gym ? `Scan it at the gate of ${p.gym}. Your visit is counted by itself.` : "Friends can scan it to see how you're doing. They see your first name, visits and misses, never what you paid."}</p></section>
    <ShareCard name={firstName(p.name)} perVisit={t.perVisit === null ? "" : rupees(t.perVisit)} visits={t.visits} missed={t.missed} streak={t.streak} site={SITE_URL.replace(/^https?:\/\//, "") + "/club"} link={`${SITE_URL}/club?via=${mine}`} />
        <Install link={`${SITE_URL}/club`} always /><Account gym={p.gym} /></>} /></main><Toaster /></Themed>;
}
