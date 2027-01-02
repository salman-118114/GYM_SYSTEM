"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { useGlide } from "@/components/ui";

const MODULES: [string, string, IconName][] = [["today", "Today", "home"], ["crew", "Crew", "people"], ["days", "Days", "calendar"], ["me", "Me", "person"]];
const url = (key: string) => (key === "today" ? "/club" : `/club?tab=${key}`);
// The Club's four screens. All of them are already here, so moving between them is instant, and the phone's Back button works.
export function Modules(screens: Record<"today" | "crew" | "days" | "me", ReactNode>) {
  const asked = useSearchParams().get("tab"), at = MODULES.some(([k]) => k === asked) ? asked! : "today", box = useGlide<HTMLElement>(at), last = useRef(at);
  useEffect(() => { if (last.current !== at) { last.current = at; scrollTo(0, 0); } }, [at]);
  return <>{MODULES.map(([key, name]) => <section key={key} className="club-panel" aria-label={name} hidden={key !== at}>{screens[key as "today"]}</section>)}
    <nav className="dock club-dock" aria-label="Club" ref={box}>{MODULES.map(([key, name, icon]) => <a key={key} href={url(key)} aria-current={key === at ? "page" : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (key !== at) history.pushState(null, "", url(key)); else scrollTo({ top: 0, behavior: "smooth" }); }}><Icon name={icon} /><span>{name}</span></a>)}</nav></>;
}
export function CrewLine({ name, text }: { name: string; text: string }) { return <Link className="card club-line" href="/club?tab=crew" scroll={false}><span><b>{name}</b><small className="num">{text}</small></span><Icon name="next" /></Link>; }
