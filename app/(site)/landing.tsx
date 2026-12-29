"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { COLORS } from "@/components/look-picker";
import { Icon } from "@/components/icons";
import { MiniApp } from "@/components/mini-app";
import { type Look } from "@/components/themed";
import { ErrorText, Field, useAct } from "@/components/ui";
import { PRICES } from "@/lib/brand";
import { rupees, waLink } from "@/lib/rules";
import { STYLES, onColor, readable, themeVars, type StyleId } from "@/lib/theme";
import { askDemo } from "./actions";
import { startMotion, type Motion } from "./motion";
import { Phone, Scene, themed } from "./screens";

const EXAMPLES: [string, string][] = [["Iron Yard", "#f5b301"], ["Shakti Gym", "#e0301e"], ["Pulse Studio", "#1668dc"]];
const STORY = "You opened a gym to train people. Then came the register, the cash drawer, the fees people forget and the names you meant to call. Your app looks after those, so you can get back to the floor.";
const DAY: { time: string; part: string; title: string; text: string }[] = [
  { time: "5:45", part: "am", title: "The first members walk in", text: "They hold up their QR at your gate screen. It greets them by name and marks them in. If a plan has ended, it quietly sends them to the desk." },
  { time: "11:30", part: "am", title: "You collect what's pending", text: "See who owes, how much and for how long. Tap Remind and WhatsApp opens with the message already written." },
  { time: "6:20", part: "pm", title: "Renewals at the busiest hour", text: "Pick a plan, take UPI, cash or card, and the new end date is set. If they pay part now, the rest goes to dues by itself." },
  { time: "10:00", part: "pm", title: "Count the cash and go home", text: "Count the drawer, then see if it matches. You'll know today's collection and who didn't turn up." }
];
const OLD: [string, string, string, string][] = [["Rohit V.  qtrly  12 Jan  bal 2500", "Rohit V.", "Quarterly, ends 12 January", "₹2,500 due"], ["Fatima  yearly  3 Aug  6000 bal", "Fatima", "Yearly, ends 3 August", "₹6,000 due"], ["Imran  mthly  28 Dec  paid", "Imran", "Monthly, ends 28 December", "Paid"], ["Sneha R.  6 mth  19 Mar  paid", "Sneha R.", "Half-yearly, ends 19 March", "Paid"], ["Arjun  qtrly  2 Feb  bal 800", "Arjun", "Quarterly, ends 2 February", "₹800 due"]];

export function Landing({ product, whatsapp }: { product: string; whatsapp: string }) {
  const [typed, setTyped] = useState(""), [picked, setPicked] = useState<string | null>(null), [style, setStyle] = useState<StyleId>("iron"), [example, setExample] = useState(0), [at, setAt] = useState(0), [flat, setFlat] = useState(false), [want, setWant] = useState<Want>("demo");
  const site = useRef<HTMLDivElement>(null), motion = useRef<Motion | null>(null), auto = useRef(false), mine = typed.trim();
  const name = mine || EXAMPLES[example][0], color = picked ?? EXAMPLES[example][1], look: Look = { name, style, color, logo: null };
  const start = `/register?${new URLSearchParams({ name: mine, color: color.slice(1), style })}`;

  useEffect(() => { const m = startMotion(site.current!, setAt, () => setFlat(true)); motion.current = m; return () => m.destroy(); }, []);
  useEffect(() => { motion.current?.cast(name, color, auto.current); auto.current = false; }, [name, color]);
  // Until the visitor makes it theirs, the plate shows a few example gyms.
  useEffect(() => {
    if (mine || picked || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (scrollY < innerHeight * 0.5 && !document.hidden && !site.current?.contains(document.activeElement)) { auto.current = true; setExample((e) => (e + 1) % EXAMPLES.length); } }, 5200);
    return () => clearInterval(t);
  }, [mine, picked]);

  const vars = { "--brand": color, "--on-brand": onColor(color), "--lit": readable(color, ["#060708", "#111417"], true) } as CSSProperties;
  return <div className="site" style={vars} ref={site}>
    <header className="s-head"><Link href="/" className="s-logo">{product}</Link><nav aria-label="Main"><a href="#day">How it works</a><a href="#keep">Features</a><a href="#plans">Plans</a><a href="#premium">Premium</a><a href="#custom">Custom</a><a href="#questions">Questions</a></nav><Link href="/login" className="s-in">Sign in</Link><Link href={start} className="s-btn small">Start free</Link></header>

    <main>
    <section className="hero"><div className="hero-stage">
      {flat && <FlatPlate name={name} />}
      <div className="hero-say"><h1>An app with your name cast into it.</h1><p>See who may be about to leave, who still owes you and who came in today, in your own name, logo and colours.</p>
        <div className="cast"><label htmlFor="gym-name">Put your gym on the plate</label><input id="gym-name" value={typed} maxLength={22} autoComplete="off" spellCheck={false} placeholder="Your gym's name" onChange={(e) => setTyped(e.target.value)} />
          <div className="discs" role="group" aria-label="Choose your colour">{COLORS.map(([n, c]) => <button key={c} style={{ "--c": c } as CSSProperties} aria-label={n} title={n} aria-pressed={c === color} onClick={() => setPicked(c)} />)}</div></div>
        <div className="s-acts"><Link href={start} className="s-btn">Start free for 7 days</Link><a href="#demo" className="s-link" onClick={() => setWant("demo")}>Book a demo</a></div></div>
      <p className="hero-mid">Cast once. It's on every screen, at your gate and on every member's pass.</p>
      <div className="through"><div className="glow" /><h2>Everything inside is yours too.</h2><div className="hold"><Phone><MiniApp look={look} /></Phone></div><p>This is what you see each morning: what came in, who's here and who still owes you.</p></div>
    </div></section>

    <section className="story"><div className="s-wrap"><p className="words" data-p="enter-long"><span className="sr">{STORY}</span>{STORY.split(" ").map((w, i) => <span key={i} aria-hidden="true">{w} </span>)}</p></div></section>

    <section className="day" id="day" data-now={at}><div className="day-stage">
      <div className="sky" aria-hidden="true">{DAY.map((d, i) => <i key={d.time} className={at === i ? "on" : ""} />)}</div>
      <h2 className="sr">One day at {name}</h2>
      <ol>{DAY.map((d, i) => <li key={d.time} className={at === i ? "on" : i < at ? "was" : ""}><p className="clock num">{d.time}<small>{d.part}</small></p><h3>{d.title}</h3><p className="day-text">{d.text}</p><div className="day-still"><Phone><Scene at={i} look={look} /></Phone></div></li>)}</ol>
      <div className="day-phone"><Phone>{DAY.map((d, i) => <div key={d.time} className={`shot ${at === i ? "on" : i < at ? "was" : ""}`}><Scene at={i} look={look} /></div>)}</Phone></div>
      <div className="ticks" aria-hidden="true">{DAY.map((d, i) => <i key={d.time} className={i < at ? "full" : at === i ? "on" : ""} />)}</div>
    </div></section>

    <section className="old" data-p="pin"><div className="old-stage"><div className="s-wrap old-grid"><div><h2>Bring the old register with you.</h2><p className="s-lead">Import your members from Excel or type them in. End dates and pending dues stay exactly as they are, so nobody has to join again.</p><p className="s-lead">If you ever leave, download everything in one tap.</p></div>
      <div className="swap"><div className="paper" aria-hidden="true">{OLD.map(([l]) => <p key={l}>{l}</p>)}</div><div className="clean themed" style={themed(look)}>{OLD.map(([l, n, d, s]) => <div key={l}><span><b>{n}</b><small>{d}</small></span><em className={s === "Paid" ? "paid num" : "owed num"}>{s}</em></div>)}</div><i className="beam" aria-hidden="true" /></div></div></div></section>

    <section className="fan" data-p="enter"><div className="s-wrap"><h2>Four ways to look like you.</h2><p className="s-lead">Choose a style, add your logo and pick any colour. Your plans, prices, rules and messages are yours to set.</p></div>
      <div className="fan-row" role="group" aria-label="Choose a style">{(Object.keys(STYLES) as StyleId[]).map((id, i) => <button key={id} style={{ "--i": i - 1.5 } as CSSProperties} aria-pressed={style === id} onClick={() => setStyle(id)}><span className="fan-ph"><Phone><MiniApp look={{ ...look, style: id }} /></Phone></span><b>{STYLES[id].name}</b><small>{style === id ? "Your choice" : STYLES[id].note}</small></button>)}</div></section>

    <section className="prem" id="keep"><div className="s-wrap"><h2>Keep your members. Know your money.</h2><p className="s-lead">These four are in every plan, Basic included.</p>
      <div className="prem-one"><div><h3>See who may be about to leave</h3><p>Racklane compares each member's last two weeks with the four weeks before. When a regular starts coming half as often, their name shows on your Today page.</p><p>A WhatsApp message asking if everything is okay is ready to send. It needs about six weeks of check-ins first.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Meera Pillai", "2 visits in 2 weeks, usually 12", "At risk"], ["Rohit Verma", "3 visits in 2 weeks, usually 8", "At risk"]].map(([n, j, r]) => <div className="prem-row" key={n}><span><b>{n}</b><small>{j}</small></span><em className="num">{r}</em></div>)}</div></div>
      <div className="prem-one"><div><h3>Hear about it when the money looks wrong</h3><p>Your front desk counts the drawer first, and only then sees what should be in it. If it doesn't match, you get an alert on your Today page.</p><p>You get one for big discounts too, with the member and the reason. You choose how big. Set an owner PIN and your front desk won't see these alerts.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Cash was ₹200 short", "28 Dec, gave change", "Cash"], ["₹500 off for Zoya Naidu", "33% off Monthly, friend or family", "Discount"]].map(([n, j, r]) => <div className="prem-row" key={n}><span><b>{n}</b><small>{j}</small></span><em className="num">{r}</em></div>)}</div></div>
      <div className="prem-one"><div><h3>Get the whole day in one message</h3><p>After the cash is closed, a night report is ready: money collected, whether the drawer matched, who joined, what's still owed and which plans end tomorrow.</p><p>One tap opens WhatsApp with it written out. You or your front desk press send.</p></div>
        <div className="themed prem-pic chat" style={themed(look)} aria-hidden="true"><p>{name}, 28 December 2026<br />Collected: ₹12,500<br />Cash drawer: matches<br />Joined: 2, renewed: 3<br />Still to collect: ₹6,000 from 4 members<small>9:48 pm</small></p></div></div>
      <div className="prem-one"><div><h3>See what your reminders brought in</h3><p>Racklane adds up what members paid within 14 days of a reminder, for dues and for renewals. You'll see it on your Today page and in your monthly reports.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Paid after a reminder", "From 9 members this month", "₹18,500"]].map(([n, j, r]) => <div className="prem-row" key={n}><span><b>{n}</b><small>{j}</small></span><em className="num">{r}</em></div>)}</div></div></div></section>

    <section className="plans" id="plans"><div className="s-wrap"><h2>Start with all of Basic, free for 7 days.</h2>
      <div className="plan-two"><article className="basic"><h3>Basic</h3><p>Know who may be about to leave, while you can still call them.</p><ul>{["See who is coming less often, before they leave", "WhatsApp reminders to send, and what they brought in", "Alerts when cash is short or a discount is big", "A night report for the owner's WhatsApp", "Members, plans, payments and dues", "Renewals, part payments and discounts", "QR passes, at the gate or the desk", "Enquiries, with a day to call back", "Receipts and GST bills", "Personal training and plan freezes", "Expenses, cash closing and reports", "Your logo, colour and style"].map((x) => <li key={x}><Icon name="check" />{x}</li>)}</ul><Price of={PRICES.basic} /><Link href={start} className="s-btn">Start free for 7 days</Link></article>
        <article><h3>Premium</h3><p>Everything in Basic, with reminders and renewals that run without you.</p><ul>{["A login for each staff member", "WhatsApp messages that send themselves", "Members pay online from their pass", "Set up and explained by us"].map((x) => <li key={x}><Icon name="check" />{x}</li>)}</ul><Price of={PRICES.premium} /><a href="#premium" className="s-btn line">See what Premium does</a></article>
        <article><h3>Custom</h3><p>Everything in Premium, plus an app we build only for your gym.</p><ul>{["A login for every member", "Rewards for visits, renewals and friends they bring", "Features made for how your gym works", "Planned with you before we build"].map((x) => <li key={x}><Icon name="check" />{x}</li>)}</ul><a href="#custom" className="s-btn line">See how Custom works</a></article></div>
      <p className="s-small">No card needed. After the 7 days, book a demo and we'll start your plan. Until then your records stay safe, and you can still see and download them.</p></div></section>

    <section className="prem" id="premium"><div className="s-wrap"><h2>Premium takes the front desk work off your hands.</h2><p className="s-lead">You book it with us and we do the setup.</p>
      <div className="prem-one"><div><h3>Every staff member has their own login</h3><p>Your receptionist and trainers sign in with their own mobile number. You choose who can take payments, give discounts or see reports.</p><p>Each payment, discount and expense shows who saved it. When someone leaves, switch their login off and they're signed out at once.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Ravi Kumar", "Front desk", "Payments"], ["Sana Begum", "Manager", "Payments, discounts, reports"], ["Arjun Rao", "Trainer", "Check-ins only"]].map(([n, j, r]) => <div className="prem-row" key={n}><span><b>{n}</b><small>{j}</small></span><em>{r}</em></div>)}</div></div>
      <div className="prem-one"><div><h3>WhatsApp messages send themselves</h3><p>Members get a welcome with their QR when they join and a receipt after each payment. They get one reminder when money is pending, before the plan ends, or when they stop coming.</p><p>Everything goes from your gym's own number. You choose which messages to turn on, and members can stop them by replying STOP.</p></div>
        <div className="themed prem-pic chat" style={themed(look)} aria-hidden="true"><p>Hi Meera, we got your payment of ₹4,000 at {name}. Your quarterly plan is valid until 26 March 2027.<small>6:21 pm</small></p><p>Hi Rohit, your plan at {name} ends in 3 days. You can renew at the desk or from your pass.<small>10:05 am</small></p></div></div>
      <div className="prem-one"><div><h3>Members pay from their own phone</h3><p>A member opens their pass, taps Pay and uses UPI, a card or net banking. They can clear dues or renew their plan without coming to the desk.</p><p>The money goes straight to your Razorpay account. Your app updates by itself, and the new end date shows on their pass.</p></div>
        <div className="themed prem-pic pay" style={themed(look)} aria-hidden="true"><span>Pending payment</span><b className="num">₹2,500</b><i>Pay ₹2,500 now</i><span>UPI, card or net banking</span></div></div>
      <div className="prem-how"><div><h3>How it starts</h3><ol><li><b>Book it with us.</b> We call you, answer your questions and go through what you want switched on.</li><li><b>Pay and share your details.</b> We need a phone number for the messages and your Razorpay account. We'll help you open one.</li><li><b>We set it up for you.</b> WhatsApp and Razorpay check each new business first, so we'll tell you the expected date before you pay. When it's ready, we show you and your staff how it works.</li></ol></div>
        <div><h3>What it costs to run</h3><p>Setup is free when you pay yearly. For 1, 3 or 6 months, it's a one-time {rupees(PRICES.premium.setup)}. WhatsApp charges for each message, and Razorpay takes a fee from each online payment. You pay them directly at their own rates. We add nothing on top.</p><a href="#demo" className="s-btn" onClick={() => setWant("premium")}>Book Premium</a></div></div></div></section>

    <section className="prem" id="custom"><div className="s-wrap"><h2>Need something no other gym has?</h2><p className="s-lead">We build an app only for you, with every feature of Basic and Premium already in it.</p>
      <div className="prem-one"><div><h3>Your members get an app of their own</h3><p>Each member signs in to see their plan, visits, payments and receipts, in your gym's name and colours.</p><p>Want workout plans or class booking in it too? Tell us, and we'll plan it with you.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Quarterly plan", "Valid until 26 March 2027", "Active"], ["Visits this month", "Last one today, 6:21 pm", "14"], ["Reward points", "180 more for a free T-shirt", "820"]].map(([n, j, r]) => <div className="prem-row" key={n}><span><b>{n}</b><small>{j}</small></span><em className="num">{r}</em></div>)}</div></div>
      <div className="prem-one"><div><h3>Rewards that bring people back</h3><p>Members earn points when they turn up, renew on time or bring a friend. You decide what earns points and what they can be spent on.</p></div>
        <div className="themed prem-pic" style={themed(look)} aria-hidden="true">{[["Came to the gym", "+10"], ["Renewed on time", "+100"], ["Brought a friend", "+250"]].map(([n, r]) => <div className="prem-row" key={n}><span><b>{n}</b></span><em className="num">{r}</em></div>)}</div></div>
      <div className="prem-how"><div><h3>How we build it</h3><ol><li><b>Tell us what you need.</b> We call you and go through how your gym works.</li><li><b>Agree it in writing.</b> You get a list of what we'll build, the price and the expected date before you pay anything.</li><li><b>See it as it grows.</b> We show you the app along the way, then set it up and train your staff.</li></ol></div>
        <div><h3>Not sure you need it?</h3><p>Start with Basic. If you want your own app later, your members and payments can move with you.</p><a href="#demo" className="s-btn" onClick={() => setWant("custom")}>Plan my app</a></div></div></div></section>

    <section className="s-ask" id="questions"><div className="s-wrap ask-grid"><h2>Questions owners ask</h2><div>{[
      ["Do I have to pay for a whole year?", `No, you can pay for 1, 3, 6 or 12 months. A year costs the least per month: you save ${rupees(saved(PRICES.basic))} a year on Basic and ${rupees(saved(PRICES.premium))} on Premium, where the setup is free too.`],
      ["How do I know someone is about to leave?", "Racklane compares each member's last two weeks with the four weeks before. If a regular starts coming half as often, their name shows on your Today page so you can call them. It needs about six weeks of check-ins first."],
      ["Will I know if cash goes missing?", "Your front desk counts the drawer before the app shows what should be there. If it doesn't match, you get an alert on your Today page. The night report has it too, and your staff send it to your WhatsApp in one tap."],
      ["Can I give GST bills?", "Yes. Add your GST number in Settings and each sale gets a numbered tax bill with CGST and SGST worked out. Gyms without a GST number give simple numbered receipts."],
      ["What if a member travels or gets injured?", "Freeze their plan for the days they're away. The end date moves by the same number of days, and if they come back early the freeze ends when they scan."],
      ["Do my members need to install an app?", "No. Each member gets their own link on WhatsApp. It opens their pass with their QR, plan and end date."],
      ["What do I need at the gate?", "Any tablet, phone or laptop with a camera, and internet. A USB QR scanner works too. It doesn't open the door by itself."],
      ["What if someone forgets their phone?", "Your front desk finds them by name or mobile number and checks them in."],
      ["Can my front desk see my profit?", "Not if you don't want them to. Set an owner PIN and hand over the app. Profit, reports and settings stay hidden."],
      ["When can I start using Premium?", "Staff logins can start as soon as your plan does. WhatsApp and Razorpay check each new business themselves, and that time isn't in our hands. We'll tell you the expected date before you pay, and keep you updated."],
      ["Are there other costs with Premium?", "Yes, two that you pay directly: WhatsApp's charge for each message and Razorpay's fee on each online payment. Only what you use is charged."],
      ["Can you add a feature only my gym needs?", "Yes, that's what Custom is for. We plan it with you, agree the price and build it into an app made for your gym."],
      ["I have two branches. Will this work?", "Right now it's made for a gym with one location. Each branch would need its own account."],
      ["What happens to my data if I stop?", "It stays yours. You can download your members and payments, even after the trial ends."]
    ].map(([q, a]) => <details key={q}><summary>{q}<Icon name="plus" /></summary><p>{a}</p></details>)}</div></div></section>

    <section className="s-ask demo" id="demo"><div className="s-wrap ask-grid"><div><h2>{ASK[want].title}</h2><p className="s-lead">{ASK[want].text}</p>{whatsapp && <p><a className="s-link" href={waLink(whatsapp, `Hi, I run ${mine || "a gym"} and I'd like ${ASK[want].say}.`)}>Message us on WhatsApp</a></p>}</div><DemoForm gym={mine} want={want} whatsapp={whatsapp} /></div></section>

    <section className="end"><div className="end-stage">{flat && <FlatPlate name={name} />}<div className="end-say"><h2>{mine ? "Your name is already on it." : "Now put your name on it."}</h2><Link href={start} className="s-btn">Start free for 7 days</Link></div></div></section>
    </main>
    <footer className="s-foot"><span>© 2026 {product}. Made in Hyderabad.</span><nav aria-label="More"><Link href="/login">Sign in</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></footer>
  </div>;
}

type Cost = { month: number; quarter: number; half: number; year: number; setup: number };
const saved = (c: Cost) => c.month * 12 - c.year;
// Yearly comes first because it costs less. The full amount and the monthly price are always shown with it.
const Price = ({ of: c }: { of: Cost }) => <div className="price num"><p><b>{rupees(Math.round(c.year / 12))} a month</b> when you pay yearly</p><p>{rupees(c.year)} a year{c.setup > 0 && ", with free setup"}. <em>You save {rupees(saved(c))}.</em></p><dl>{([["6 months", c.half], ["3 months", c.quarter], ["1 month", c.month]] as [string, number][]).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{rupees(v)}</dd></div>)}</dl>{c.setup > 0 && <p className="fine">Plus a one-time setup of {rupees(c.setup)} on these three.</p>}</div>;
type Want = "demo" | "premium" | "custom";
// What the form at the bottom says, by what they pressed.
const ASK: Record<Want, { title: string; text: string; say: string; asked: string; button: string }> = {
  demo: { title: "Let us show you around.", text: "Tell us when you're free. We'll call, walk through it with your gym's name on it, and answer everything.", say: "a demo", asked: "a call", button: "Request a call" },
  premium: { title: "Book Premium with us.", text: "Tell us when you're free. We'll call, answer your questions and start your setup once you pay.", say: "to book Premium", asked: "Premium", button: "Book Premium" },
  custom: { title: "Let's plan your app.", text: "Tell us what you have in mind. We'll call, go through it with you and send you a price.", say: "an app built for my gym", asked: "a custom app", button: "Plan my app" }
};
// For the few devices that can't draw 3D.
const FlatPlate = ({ name }: { name: string }) => <svg className="flat" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="98" fill="#1b1e21" /><circle r="88" fill="#131517" stroke="#2b2f33" /><circle r="30" fill="#aeb5ba" /><circle r="11" fill="#060708" /><path id="ring" d="M-60 0a60 60 0 01120 0" fill="none" /><text textAnchor="middle"><textPath href="#ring" startOffset="50%">{name.toUpperCase()}</textPath></text></svg>;

function DemoForm({ gym, want, whatsapp }: { gym: string; want: Want; whatsapp: string }) {
  const { run, pending, error } = useAct(), [sent, setSent] = useState("");
  if (sent) return <div role="status"><p className="d-sent">Thank you. We'll call you soon.</p>{whatsapp && <p><a className="s-link" href={waLink(whatsapp, sent)}>In a hurry? Send it on WhatsApp too</a></p>}</div>;
  return <form className="themed d-form" style={themeVars("iron", "#f5b301") as CSSProperties} noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? ""); run(() => askDemo({ name: t("name"), gym: t("gym"), phone: t("phone"), time: t("time"), website: t("website"), needs: t("needs"), want }), () => setSent(`Hi, I'm ${t("name").trim()}${t("gym").trim() && ` from ${t("gym").trim()}`}. I asked for ${ASK[want].asked} on your website. My number is ${t("phone").trim()}.${t("time").trim() && ` Good time to call: ${t("time").trim()}`}`)); }}>
    <Field label="Your name" name="name" autoComplete="name" /><Field key={gym} label="Gym name" name="gym" defaultValue={gym} autoComplete="organization" maxLength={60} /><Field label="Mobile number" name="phone" prefix="+91" type="tel" autoComplete="tel-national" /><Field label="Good time to call" name="time" placeholder="Weekdays after 2 pm" maxLength={200} />{want === "custom" && <Field label="What should your app do?" name="needs" placeholder="Member login, rewards" maxLength={200} />}<div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div><ErrorText>{error}</ErrorText><button className="s-btn" disabled={pending}>{pending ? "Sending…" : ASK[want].button}</button></form>;
}
