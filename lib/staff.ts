// Staff logins, a Premium feature. Only the owner's settings and the sign-in page use this.
import { sql } from "./db";
import { hashSecret } from "./codes";
import { RIGHTS, cleanPhone, clean, passwordProblem, phoneProblem, type Right } from "./rules";
import { Stop, isId } from "./store";

export type Staff = { id: string; name: string; phone: string; rights: Right[]; active: boolean };
export const getStaff = (gymId: string) => sql<Staff[]>`select id, name, phone, rights, active from staff where gym_id = ${gymId} order by active desc, created_at`;
const rightsOf = (r: unknown) => (Object.keys(RIGHTS) as Right[]).filter((k) => Array.isArray(r) && r.includes(k));

export async function saveStaff(gymId: string, f: { id?: string; name: string; phone: string; password: string; rights: string[] }) {
  const name = clean(f.name, 60), phone = cleanPhone(f.phone), rights = rightsOf(f.rights), password = String(f.password ?? "");
  const problem = (name.length < 2 ? "Enter their name." : "") || phoneProblem(phone) || (!f.id || password ? passwordProblem(password) : "");
  if (problem) throw new Stop(problem);
  const hash = password ? await hashSecret(password) : null;
  try {
    if (!f.id) {
      await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext(${"staff" + gymId}))`;
        if ((await tx`select 1 from staff where gym_id = ${gymId}`).length >= 30) throw new Stop("You can have up to 30 staff logins.");
        await tx`insert into staff (gym_id, name, phone, password_hash, rights) values (${gymId}, ${name}, ${phone}, ${hash}, ${rights})`;
      });
    } else {
      if (!isId(f.id) || !(await sql`update staff set name = ${name}, phone = ${phone}, rights = ${rights}, password_hash = coalesce(${hash}, password_hash) where id = ${f.id} and gym_id = ${gymId} returning id`).length) throw new Stop("This login can't be found.");
      if (hash) await sql`delete from sessions where staff_id = ${f.id}`;
    }
  } catch (e) {
    if ((e as { constraint_name?: string }).constraint_name === "staff_gym_id_phone_key") throw new Stop("Someone at your gym already signs in with this number.");
    throw e;
  }
}
// Switching a login off signs that person out everywhere, straight away.
export async function setStaffActive(gymId: string, id: string, active: boolean) {
  if (!isId(id) || !(await sql`update staff set active = ${active} where id = ${id} and gym_id = ${gymId} returning id`).length) throw new Stop("This login can't be found.");
  if (!active) await sql`delete from sessions where staff_id = ${id}`;
}
