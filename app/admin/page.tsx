import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Themed } from "@/components/themed";
import { Toaster } from "@/components/ui";
import { adminGyms, adminRequests } from "@/lib/accounts";
import { PRODUCT } from "@/lib/brand";
import { access, addDays, clock, dayOf, longDate, shortDate, today } from "@/lib/rules";
import { isAdmin } from "@/lib/session";
import { AdminClub, AdminGyms, AdminRequests } from "./ui";
import { AdminAlerts } from "./alerts";
import { alertKey } from "@/lib/alerts";
import { clubNumbers } from "@/lib/club";
import { adminLogout } from "./actions";
export const metadata: Metadata = { title: "Admin", robots: { index: false }, manifest: "/admin/manifest" };
export const dynamic = "force-dynamic";
export default async function Admin() {
  if (!(await isAdmin())) redirect("/admin/login");
  const [gyms, requests, appKey, club] = await Promise.all([adminGyms(), adminRequests(), alertKey(), clubNumbers()]), day = today();
  // Only what the panel shows is sent to the browser: never PINs, gate links or passwords.
  const rows = gyms.map((g) => { const a = access(g), late = g.plan !== "trial" && g.paid_until && g.paid_until < day; return { id: g.id, slug: g.slug, name: g.name, place: `${g.area}, ${g.city}`, owner: g.owner, phone: g.owner_phone, email: g.email, members: g.members, visits: g.visits_week, color: g.color, plan: g.plan, paused: g.paused, wa: g.wa_number ?? "", waNote: g.wa_problem ?? (g.wa_number ? `${g.wa_ready.length} of 5 wordings approved` : ""), joined: longDate(dayOf(g.created_at)), active: longDate(dayOf(g.last_active_at)), next: addDays(g.paid_until && g.paid_until > day ? g.paid_until : day, 30),
    group: g.paused ? "Paused" : a.trial ? (a.canWrite ? "On trial" : "Trial over") : late ? "Payment late" : "Paying", status: g.paused ? "Paused" : a.trial ? (a.canWrite ? `${a.daysLeft} trial days left` : "Trial over") : late ? `Was paid until ${shortDate(g.paid_until!)}` : `${g.plan === "basic" ? "Basic" : "Premium"}, until ${g.paid_until ? shortDate(g.paid_until) : "–"}` }; });
  const count = (g: string) => rows.filter((r) => r.group === g).length, open = requests.filter((r) => !r.done).length;
  return <Themed look={{ style: "power", color: "#f5b301" }}><div className="page" style={{ padding: "0 16px 64px" }}><header className="top"><div><h1>{PRODUCT} admin</h1><p>{rows.length} gyms, {open} open requests</p></div><form action={adminLogout} style={{ marginLeft: "auto" }}><button className="btn soft">Sign out</button></form></header>
    <section className="admin-stats num" aria-label="Gyms">{["On trial", "Trial over", "Paying", "Payment late"].map((g) => <div className="tile" key={g}><h2>{g}</h2><p className="value">{count(g)}</p></div>)}</section>
    <section className="card"><h2>Requests</h2><AdminAlerts appKey={appKey} /><AdminRequests rows={requests.map((r) => ({ id: r.id, kind: r.kind, name: r.name, phone: r.phone, gym: r.gym_name, note: r.note, done: r.done, slug: r.slug, at: `${shortDate(dayOf(r.created_at))}, ${clock(r.created_at)}` }))} /></section>
    <AdminClub n={club} ready={club.firstFourth ? longDate(club.firstFourth) : ""} /><AdminGyms rows={rows} today={day} /></div><Toaster /></Themed>;
}
