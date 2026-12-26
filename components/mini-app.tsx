import type { CSSProperties } from "react";
import { themeVars } from "@/lib/theme";
import { Icon } from "./icons";
import { Plate } from "./roll";
import { Mark, type Look } from "./themed";
// A sample of the Today screen in a gym's own look. The numbers are examples.
export function MiniApp({ look }: { look: Look }) {
  return <div className="mini" style={themeVars(look.style, look.color) as CSSProperties} aria-label={`Example of the app for ${look.name || "your gym"}`} role="img">
    <div className="mini-in" aria-hidden="true">
      <div className="top"><Mark look={look} /><div><p className="gym-name">{look.name || "Your gym"}</p><p>Today</p></div></div>
      <div className="mini-take num"><Plate /><span>Collected today</span><b>₹17,000</b></div><div className="mini-tiles num"><div><b>₹8,500</b><span>Dues</span></div><div><b>58</b><span>Checked in</span></div></div>
      <div className="mini-card"><span>Check-ins by hour</span><div className="mini-bars">{[30, 70, 100, 62, 34, 16, 8, 6, 14, 30, 66, 92, 74, 40].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div></div>
      <div className="mini-card"><span>Dues to collect</span>{[["Rohit V.", "₹2,500, 18 days late"], ["Fatima K.", "₹6,000, 11 days late"]].map(([n, t]) => <div className="mini-row" key={n}><div>{n}<small>{t}</small></div><em>Collect</em></div>)}</div>
    </div>
    <div className="mini-nav" aria-hidden="true">{([["home", "Today"], ["people", "Members"], ["plus", ""], ["rupee", "Dues"], ["menu", "More"]] as const).map(([i, t]) => <span key={i} className={t ? "" : "mini-plus"}><Icon name={i} />{t}</span>)}</div>
  </div>;
}
