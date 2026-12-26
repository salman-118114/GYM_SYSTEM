import Link from "next/link";
import { PRODUCT } from "@/lib/brand";
export const Legal = ({ title, parts }: { title: string; parts: [string, string][] }) => <div className="site"><header className="s-head"><Link href="/" className="s-logo">{PRODUCT}</Link></header><main className="legal"><h1>{title}</h1><p>Last changed 26 December 2026</p>{parts.map(([h, t]) => <section key={h}><h2>{h}</h2>{t.split("\n").map((p) => <p key={p}>{p}</p>)}</section>)}</main></div>;
