import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/components/icons";
export const Head = ({ title, note, back, children }: { title: string; note?: ReactNode; back?: string; children?: ReactNode }) => <header className="top">{back && <Link className="icon-btn back" href={back} aria-label="Back"><Icon name="back" /></Link>}<div><h1>{title}</h1>{note && <p>{note}</p>}</div>{children}</header>;
export const Bars = ({ rows, show = String }: { rows: [string, number][]; show?: (n: number) => string }) => { const most = Math.max(1, ...rows.map((r) => r[1])); return <ul className="bars num">{rows.map(([name, n], i) => <li key={name} style={{ "--n": i } as CSSProperties}><span>{name}</span><b>{show(n)}</b><i style={{ width: `${(n / most) * 100}%` }} /></li>)}</ul>; };
export const Sums = ({ rows }: { rows: [string, ReactNode, string?][] }) => <dl className="sums num">{rows.map(([k, v, tone]) => <div key={k}><dt>{k}</dt><dd className={tone}>{v}</dd></div>)}</dl>;
