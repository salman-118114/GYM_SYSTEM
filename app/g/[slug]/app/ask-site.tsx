"use client";
import { useState } from "react";
import { ErrorText, toast, useAct } from "@/components/ui";
import { answerSite } from "./actions";
// Asked a few days after a gym registers, then weekly until they say yes or ask us to build one.
export function AskSite({ slug, link }: { slug: string; link: string }) {
  const [no, setNo] = useState(false), { run, pending, error } = useAct(), say = (x: "yes" | "build" | "later", done: string) => run(() => answerSite(slug, x), () => toast(done));
  return <section className="card ask-site" aria-label="Your gym's website"><p><b>{no ? "We can build one for you" : "Do you have your own website?"}</b>{no && <span className="note">With your gym's name, photos, plans and timings.</span>}</p>
    <div>{!no ? <><button className="btn soft" disabled={pending} onClick={() => say("yes", "Great, we won't ask again")}>Yes</button><button className="btn soft" disabled={pending} onClick={() => setNo(true)}>No</button></>
      : <>{link ? <a className="btn main" href={link} target="_blank" rel="noreferrer" onClick={() => say("build", "Send the message on WhatsApp and we'll reply")}>Build it with us</a> : <button className="btn main" disabled={pending} onClick={() => say("build", "Request sent. We'll call you.")}>Build it with us</button>}<button className="btn soft" disabled={pending} onClick={() => say("later", "We'll ask again in a week")}>Not yet</button></>}</div><ErrorText>{error}</ErrorText></section>;
}
