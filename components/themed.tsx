import type { CSSProperties, ReactNode } from "react";
import { themeVars } from "@/lib/theme";
import { initials } from "@/lib/rules";

export type Look = { name: string; style: string; color: string; logo: string | null };
// Everything inside takes the gym's colours and style.
export function Themed({ look, className = "", children }: { look: Pick<Look, "style" | "color">; className?: string; children: ReactNode }) {
  const vars = themeVars(look.style, look.color);
  return <div className={`themed ${className}`} style={vars as CSSProperties}><style>{`body{background:${vars["--bg"]}}`}</style>{children}</div>;
}
export const Mark = ({ look }: { look: Pick<Look, "name" | "logo"> }) => look.logo
 
  ? <span className="mark logo"><img src={look.logo} alt="" /></span>
  : <span className="mark" aria-hidden="true">{initials(look.name || "Your Gym")}</span>;
export const lookOf = (g: { name: string; style: string; color: string; logo_id: string | null }): Look => ({ name: g.name, style: g.style, color: g.color, logo: g.logo_id ? `/img/${g.logo_id}` : null });
