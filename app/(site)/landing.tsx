"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { COLORS } from "@/components/look-picker";
import { Icon } from "@/components/icons";
import { MiniApp } from "@/components/mini-app";
import { type Look } from "@/components/themed";
import { ErrorText, Field, useAct } from "@/components/ui";
import { waLink } from "@/lib/rules";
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
  const [typed, setTyped] = useState(""), [picked, setPicked] = useState<string | null>(null), [style, setStyle] = useState<StyleId>("iron"), [example, setExample] = useState(0), [at, setAt] = useState(0), [flat, setFlat] = useState(false);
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
    <header className="s-head"><Link href="/" className="s-logo">{product}</Link><nav aria-label="Main"><a href="#day">How it works</a><a href="#plans">Plans</a><a href="#questions">Questions</a></nav><Link href="/login" className="s-in">Sign in</Link><Link href={start} className="s-btn small">Start free</Link></header>

    <main>
    <section className="hero"><div className="hero-stage">
      {flat && <FlatPlate name={name} />}
      <div className="hero-say"><h1>An app with your name cast into it.</h1><p>Check-ins, payments, dues and renewals for your gym, in your own name, logo and colours.</p>
        <div className="cast"><label htmlFor="gym-name">Put your gym on the plate</label><input id="gym-name" value={typed} maxLength={22} autoComplete="off" spellCheck={false} placeholder="Your gym's name" onChange={(e) => setTyped(e.target.value)} />
          <div className="discs" role="group" aria-label="Choose your colour">{COLORS.map(([n, c]) => <button key={c} style={{ "--c": c } as CSSProperties} aria-label={n} title={n} aria-pressed={c === color} onClick={() => setPicked(c)} />)}</div></div>
        <div className="s-acts"><Link href={start} className="s-btn">Start free for 7 days</Link><a href="#demo" className="s-link">Book a demo</a></div></div>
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

    <section className="web" data-p="enter"><div className="s-wrap"><h2>Your gym gets a website as well.</h2><p className="s-lead">When someone searches for you or taps your Instagram, they find a proper page with your photos, plans, timings and directions. Ask for it and we publish it, free with Basic.</p></div>
      <div className="tilt"><div className="browser" style={themed(look)} aria-hidden="true"><div className="bar"><i /><i /><i /><span>{name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "your-gym"}</span></div><div className="b-hero"><b>{name}</b><span>Open 5:30 am to 10:00 pm</span><em>Ask on WhatsApp</em></div><div className="b-plans num">{[["Monthly", "₹1,500"], ["Quarterly", "₹4,000"], ["Yearly", "₹12,000"]].map(([a, b]) => <div key={a}><span>{a}</span><b>{b}</b></div>)}</div></div></div></section>

    <section className="plans" id="plans"><div className="s-wrap"><h2>Start with all of Basic, free for 7 days.</h2>
      <div className="plan-two"><article className="basic"><h3>Basic</h3><p>Everything a gym needs, every day.</p><ul>{["Members, plans, payments and dues", "Renewals, part payments and discounts", "QR passes, gate screen and desk check-in", "WhatsApp reminders, ready to send", "Expenses, cash closing and reports", "Your logo, colour and style", "Your gym's own website, on request"].map((x) => <li key={x}><Icon name="check" />{x}</li>)}</ul><Link href={start} className="s-btn">Start free for 7 days</Link></article>
        <article><h3>Premium</h3><p>Everything in Basic, and these as we release them.</p><ul className="soon">{([["A login for each staff member"], ["Your own web address"], ["WhatsApp messages that send themselves", true], ["Members pay online", true]] as [string, boolean?][]).map(([x, soon]) => <li key={x}>{x}{soon && <small>Coming soon</small>}</li>)}</ul><a href="#demo" className="s-btn line">Book a demo</a></article></div>
      <p className="s-small">No card needed. After the 7 days, book a demo and we'll start your plan. Until then your records stay safe, and you can still see and download them.</p></div></section>

    <section className="s-ask" id="questions"><div className="s-wrap ask-grid"><h2>Questions owners ask</h2><div>{[
      ["Do my members need to install an app?", "No. Each member gets their own link on WhatsApp. It opens their pass with their QR, plan and end date."],
      ["What do I need at the gate?", "Any tablet, phone or laptop with a camera, and internet. A USB QR scanner works too. It doesn't open the door by itself."],
      ["What if someone forgets their phone?", "Your front desk finds them by name or mobile number and checks them in."],
      ["Can my front desk see my profit?", "Not if you don't want them to. Set an owner PIN and hand over the app. Profit, reports and settings stay hidden."],
      ["I have two branches. Will this work?", "Right now it's made for a gym with one location. Each branch would need its own account."],
      ["What happens to my data if I stop?", "It stays yours. You can download your members and payments, even after the trial ends."]
    ].map(([q, a]) => <details key={q}><summary>{q}<Icon name="plus" /></summary><p>{a}</p></details>)}</div></div></section>

    <section className="s-ask demo" id="demo"><div className="s-wrap ask-grid"><div><h2>Let us show you around.</h2><p className="s-lead">Tell us when you're free. We'll call, walk through it with your gym's name on it, and answer everything.</p>{whatsapp && <p><a className="s-link" href={waLink(whatsapp, `Hi, I run ${mine || "a gym"} and I'd like a demo.`)}>Message us on WhatsApp</a></p>}</div><DemoForm gym={mine} /></div></section>

    <section className="end"><div className="end-stage">{flat && <FlatPlate name={name} />}<div className="end-say"><h2>{mine ? "Your name is already on it." : "Now put your name on it."}</h2><Link href={start} className="s-btn">Start free for 7 days</Link></div></div></section>
    </main>
    <footer className="s-foot"><span>© 2026 {product}. Made in Hyderabad.</span><nav aria-label="More"><Link href="/login">Sign in</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></footer>
  </div>;
}

// For the few devices that can't draw 3D.
const FlatPlate = ({ name }: { name: string }) => <svg className="flat" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="98" fill="#1b1e21" /><circle r="88" fill="#131517" stroke="#2b2f33" /><circle r="30" fill="#aeb5ba" /><circle r="11" fill="#060708" /><path id="ring" d="M-60 0a60 60 0 01120 0" fill="none" /><text textAnchor="middle"><textPath href="#ring" startOffset="50%">{name.toUpperCase()}</textPath></text></svg>;

function DemoForm({ gym }: { gym: string }) {
  const { run, pending, error } = useAct(), [sent, setSent] = useState(false);
  if (sent) return <p className="d-sent" role="status">Thank you. We'll call you soon.</p>;
  return <form className="themed d-form" style={themeVars("iron", "#f5b301") as CSSProperties} noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), t = (k: string) => String(d.get(k) ?? ""); run(() => askDemo({ name: t("name"), gym: t("gym"), phone: t("phone"), time: t("time"), website: t("website") }), () => setSent(true)); }}>
    <Field label="Your name" name="name" autoComplete="name" /><Field key={gym} label="Gym name" name="gym" defaultValue={gym} autoComplete="organization" maxLength={60} /><Field label="Mobile number" name="phone" prefix="+91" type="tel" autoComplete="tel-national" /><Field label="Good time to call" name="time" placeholder="Weekdays after 2 pm" maxLength={200} /><div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div><ErrorText>{error}</ErrorText><button className="s-btn" disabled={pending}>{pending ? "Sending…" : "Request a call"}</button></form>;
}
