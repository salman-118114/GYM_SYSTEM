"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ErrorText, Field, Sheet, toast, useAct } from "@/components/ui";
import { Icon } from "@/components/icons";
import { logout } from "@/app/login/actions";
import { passwordProblem } from "@/lib/rules";
import { changePassword, hideChecklist, toDesk, toOwner } from "../actions";
// The owner sets a first password for each person. They change it here, so only they know it.
export function OwnPassword({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false), { run, pending, error, setError } = useAct();
  return <><button className="menu-btn" onClick={() => setOpen(true)}><i className="badge"><Icon name="edit" /></i><strong>Change your password</strong><span>So only you can sign in as you</span><Icon name="next" /></button>
    {open && <Sheet title="Change your password" onClose={() => setOpen(false)}><form noValidate onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), next = String(d.get("next")); if (passwordProblem(next)) return setError(passwordProblem(next)); run(() => changePassword(slug, String(d.get("now")), next), () => { setOpen(false); toast("Password changed. Other devices are signed out."); }); }}><Field label="Current password" name="now" type="password" autoComplete="current-password" data-first /><Field label="New password" name="next" type="password" autoComplete="new-password" /><ErrorText>{error}</ErrorText><div className="sheet-acts"><button type="button" className="btn soft" onClick={() => setOpen(false)}>Cancel</button><button className="btn main" disabled={pending}>Change password</button></div></form></Sheet>}</>;
}
export function HideChecklist({ slug }: { slug: string }) { const { run, pending } = useAct(); return <button className="linklike" disabled={pending} onClick={() => run(() => hideChecklist(slug))}>Hide this list</button>; }
export const SignOut = ({ slug, small }: { slug: string; small?: boolean }) => <form action={() => logout(`/g/${slug}/login`)}><button className={small ? "side-btn" : "btn soft go"}><Icon name="out" />Sign out</button></form>;
export function DeskSwitch({ slug, desk, hasPin, openNow, small }: { slug: string; desk: boolean; hasPin: boolean; openNow: boolean; small?: boolean }) {
  const [open, setOpen] = useState(false), { run, pending, error } = useAct(), router = useRouter(), path = usePathname();
  useEffect(() => { if (openNow && desk) setOpen(true); }, [openNow, desk]);
  const close = () => { setOpen(false); if (openNow) router.replace(path); }, done = (text: string) => { close(); toast(text); };
  return <><button className={small ? "side-btn" : "menu-btn"} onClick={() => (desk || !hasPin ? setOpen(true) : run(() => toDesk(slug), () => done("Front desk mode is on")))} disabled={pending}>{small ? <><Icon name="swap" />{desk ? "Owner mode" : "Front desk mode"}</> : <><i className="badge"><Icon name="swap" /></i><strong>{desk ? "Switch to owner" : "Hand over to front desk"}</strong><span>{desk ? "Needs the owner PIN" : "Hides profit, reports and settings"}</span><Icon name="next" /></>}</button><ErrorText>{!open && error}</ErrorText>
    {open && <Sheet title={desk ? "Enter the owner PIN" : "Choose an owner PIN"} onClose={close}><form noValidate onSubmit={(e) => { e.preventDefault(); const pin = String(new FormData(e.currentTarget).get("pin")); run(() => (desk ? toOwner : toDesk)(slug, pin), () => done(desk ? "Owner mode is on" : "Front desk mode is on")); }}>
      <p className="sub">{desk ? "Profit, reports and settings are only for the owner." : "You'll need this PIN to see profit, reports and settings again. Don't share it with staff."}</p>
      <Field label="PIN (4 to 6 numbers)" name="pin" type="password" inputMode="numeric" maxLength={6} autoComplete="off" data-first /><ErrorText>{error}</ErrorText>
      <div className="sheet-acts"><button type="button" className="btn soft" onClick={close}>Cancel</button><button className="btn main" disabled={pending}>{desk ? "Open" : "Save and hand over"}</button></div></form></Sheet>}</>;
}
