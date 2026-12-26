// Example screens shown inside the phones on the website. The names and numbers are made up.
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Mark, type Look } from "@/components/themed";
import { themeVars } from "@/lib/theme";

export const themed = (l: Look) => themeVars(l.style, l.color) as CSSProperties;
export const Phone = ({ children }: { children: ReactNode }) => <div className="ph" aria-hidden="true"><div className="ph-in">{children}</div><i className="ph-cam" /><i className="ph-shine" /></div>;
const Row = ({ a, sub, b, owed }: { a: string; sub?: string; b: string; owed?: boolean }) => <div className="s-row"><div>{a}{sub && <span>{sub}</span>}</div><b className={owed ? "num owed" : "num"}>{b}</b></div>;

export function Scene({ at, look }: { at: number; look: Look }) {
  return <div className="scene themed" style={themed(look)}>
    {at === 0 && <div className="s-gate"><div className="face">RV<Icon name="check" /></div><b>Welcome, Rohit</b><span>You're checked in. Have a good session.</span></div>}
    {at === 1 && <div className="s-pad"><div className="top"><Mark look={look} /><p className="gym-name">Dues</p></div><p className="s-big num">₹10,300</p><p className="s-under">to collect from 3 members</p><Row a="Fatima Khan" sub="11 days late" b="₹6,000" /><Row a="Rohit Verma" sub="18 days late" b="₹2,500" /><Row a="Neha Joshi" sub="3 days late" b="₹1,800" /><p className="s-bubble">Hi Rohit, ₹2,500 is pending on your quarterly plan at {look.name}. You can pay by UPI or at the desk. Thanks!</p></div>}
    {at === 2 && <div className="s-pad"><h3>Renew Meera Pillai</h3><div className="s-pick num"><span>Monthly<b>₹1,500</b></span><span className="on">Quarterly<b>₹4,000</b></span></div><p className="s-under">Valid until 26 March 2027</p><div className="s-modes"><span className="on">UPI</span><span>Cash</span><span>Card</span></div><Row a="Received now" b="₹3,000" /><Row a="Goes to dues" b="₹1,000" owed /><div className="s-go">Save payment</div></div>}
    {at === 3 && <div className="s-pad"><h3>Cash closing</h3><p className="s-ok"><Icon name="check" />The cash matches</p><Row a="At the start" b="₹2,000" /><Row a="Cash payments" b="+₹7,500" /><Row a="Cash expenses" b="−₹350" /><Row a="Counted" b="₹9,150" /><Row a="Given to the owner" b="₹7,150" /></div>}
  </div>;
}
