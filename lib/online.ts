// Members paying online, a Premium feature. Each gym uses its own Razorpay account, so the money goes straight to the gym.
// Nothing is saved as paid until Razorpay itself says so. We ask Razorpay; we never trust what the member's browser sends.
import { inGym, sql, type Tx } from "./db";
import { SITE_URL } from "./brand";
import { type Gym } from "./accounts";
import { canRenew, dayOf, extras, renewedUntil, rupees, today } from "./rules";
import { getMember, getPlans, isId, lockMember, soldAs, Stop } from "./store";
import { seal, unseal } from "./secret";
import { queueReceipt } from "./whatsapp";
import { billDue, billSale, billerOf } from "./bills";

const api = () => (process.env.RAZORPAY_API || "https://api.razorpay.com/v1").replace(/\/$/, "");
class RzError extends Error { constructor(public status: number, message: string) { super(message); } }
async function call(auth: string, method: "GET" | "POST", path: string, body?: object) {
  let r: Response;
  try { r = await fetch(api() + path, { method, headers: { Authorization: "Basic " + Buffer.from(auth).toString("base64"), ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12_000), redirect: "error" }); }
  catch { throw new RzError(0, "Razorpay couldn't be reached."); }
  const data = await r.json().catch(() => null) as Record<string, any> | null;
  if (!r.ok || !data) throw new RzError(r.status, String(data?.error?.description ?? `Error ${r.status}`).slice(0, 300));
  return data;
}
async function authOf(g: Pick<Gym, "id" | "pay_key">) {
  const [c] = await sql`select pay_secret from connections where gym_id = ${g.id}`;
  if (!g.pay_key || !c?.pay_secret) throw new Stop("Online payment isn't set up at this gym.");
  try { return `${g.pay_key}:${unseal(c.pay_secret)}`; } catch { throw new Stop("Online payment needs setting up again. The owner can enter the Razorpay keys in Settings."); }
}
export const isTest = (key: string | null) => Boolean(key?.startsWith("rzp_test_"));

export type PayLink = { id: string; gym_id: string; member_id: string; kind: "due" | "renew"; plan_id: string | null; plan_name: string | null; plan_days: number | null; amount: number; status: "open" | "paid" | "closed"; link_id: string | null; url: string | null; payment_id: string | null; problem: string | null; created_at: Date };

/* Connecting, from the owner's settings */
export async function connectPay(g: Gym, keyId: string, secret: string) {
  keyId = String(keyId).trim(); secret = String(secret).trim();
  if (!extras(g).premium) throw new Stop("Online payments come with Premium.");
  if (!/^rzp_(test|live)_[A-Za-z0-9]{8,40}$/.test(keyId)) throw new Stop("The Key ID starts with rzp_live_ or rzp_test_. Copy it from Razorpay.");
  if (!/^\S{10,100}$/.test(secret)) throw new Stop("Copy the Key Secret from Razorpay as well.");
  const locked = seal(secret);
  try { await call(`${keyId}:${secret}`, "GET", "/payments?count=1"); }
  catch (e) { if (e instanceof RzError) throw new Stop(e.status === 401 ? "Razorpay didn't accept these keys. Copy both again." : e.status ? `Razorpay said no: ${e.message}` : "Razorpay couldn't be reached. Please try again."); throw e; }
  if (g.pay_key && g.pay_key !== keyId) await closeAll(g);
  await sql.begin(async (tx) => {
    await tx`insert into connections (gym_id, pay_secret) values (${g.id}, ${locked}) on conflict (gym_id) do update set pay_secret = excluded.pay_secret`;
    await tx`update gyms set pay_key = ${keyId} where id = ${g.id}`;
  });
}
export async function disconnectPay(g: Gym) {
  if (g.pay_key) await closeAll(g);
  await sql.begin(async (tx) => { await tx`update connections set pay_secret = null where gym_id = ${g.id}`; await tx`update gyms set pay_key = null where id = ${g.id}`; });
}
// Before the keys change, every payment that is under way is finished or cancelled, so none can be lost.
async function closeAll(g: Gym) {
  for (const l of await sql<PayLink[]>`select * from pay_links where gym_id = ${g.id} and status = 'open'`) if ((await cancel(g, l)) === "open") throw new Stop("A member is paying right now. Please try again in a few minutes.");
}

/* Asking Razorpay about one payment, and saving it once */
export async function settle(g: Gym, l: PayLink, now = new Date()): Promise<PayLink["status"]> {
  if (l.status === "paid") return "paid";
  if (!l.link_id) { // the page was never opened, so nothing can have been paid
    if (now.getTime() - l.created_at.getTime() > 12e4) { await sql`update pay_links set status = 'closed' where id = ${l.id} and status = 'open'`; return "closed"; }
    return "open";
  }
  const r = await call(await authOf(g), "GET", `/payment_links/${encodeURIComponent(l.link_id)}`);
  await sql`update pay_links set checked_at = now() where id = ${l.id}`;
  if (r.status === "paid") {
    const paid = [r.payments ?? []].flat().find((p: { status?: string }) => p.status === "captured") as { payment_id?: string } | undefined;
    if (r.reference_id !== l.id || r.amount_paid !== l.amount * 100 || r.currency !== "INR" || !paid?.payment_id) throw new Error(`Payment link ${l.id} doesn't match what Razorpay sent.`);
    const id = paid.payment_id;
    await inGym(g.id, (tx) => savePaid(tx, g, l, id, now));
    return "paid";
  }
  if (r.status === "expired" || r.status === "cancelled") { await sql`update pay_links set status = 'closed' where id = ${l.id} and status = 'open'`; return "closed"; }
  return l.status;
}
async function savePaid(tx: Tx, g: Gym, l: PayLink, paymentId: string, now: Date) {
  const m = await lockMember(tx, l.member_id), day = dayOf(now), again = l.kind === "renew" && !canRenew(m, day), extra = l.kind === "due" ? Math.max(0, l.amount - m.due) : 0;
  // The first one here saves the money. Anyone else asking at the same moment finds it done.
  const problem = again ? `${rupees(l.amount)} was paid online after this member had already renewed. The days were added on top. If it was a mistake, refund it in Razorpay.` : extra ? `${rupees(l.amount)} was paid online, but only ${rupees(m.due)} was pending. Refund ${rupees(extra)} in Razorpay.` : null;
  if (!(await tx`update pay_links set status = 'paid', payment_id = ${paymentId}, paid_at = ${now}, problem = ${problem} where id = ${l.id} and status <> 'paid' returning id`).length) return;
  const pay = (membership: string, amount: number, bill: string | null) => tx`insert into payments (gym_id, member_id, membership_id, amount, mode, paid_on, online_id, bill_id) values (${g.id}, ${m.id}, ${membership}, ${amount}, 'Online', ${day}, ${paymentId}, ${bill})`;
  if (l.kind === "renew") {
    const until = renewedUntil(m, day, l.plan_days!), bill = await billSale(tx, billerOf(g), { key: null, day, member: m, what: soldAs(l.plan_name!, until), full: l.amount, price: l.amount, paid: l.amount, mode: "Online" });
    const [ms] = await tx`insert into memberships (gym_id, member_id, plan_id, plan_name, kind, sold_on, ends, full_price, price, bill_id) values (${g.id}, ${m.id}, ${l.plan_id}, ${l.plan_name}, 'renewal', ${day}, ${until}, ${l.amount}, ${l.amount}, ${bill}) returning id`;
    await pay(ms.id, l.amount, bill);
  } else {
    const open = await tx<{ id: string; plan_name: string; owed: number }[]>`select ms.id, ms.plan_name, (ms.price - coalesce((select sum(p.amount) from payments p where p.membership_id = ms.id), 0))::int as owed from memberships ms where ms.member_id = ${m.id} order by ms.sold_on, ms.created_at`;
    let left = l.amount;
    // Oldest first. Money that wasn't owed is still money received, so it is kept with the newest plan.
    const parts = open.map((o, i) => { const part = i === open.length - 1 ? left : Math.min(left, Math.max(o.owed, 0)); left -= part; return { ...o, part }; }).filter((o) => o.part);
    const bill = await billDue(tx, billerOf(g), { key: null, day, member: m, lines: parts.map((o) => ({ what: `Balance on ${o.plan_name}`, amount: o.part })), paid: l.amount, mode: "Online", balance: Math.max(0, m.due - l.amount) });
    for (const o of parts) await pay(o.id, o.part, bill);
  }
  await tx`delete from reminders where member_id = ${m.id}`;
  await queueReceipt(tx, g, m.id, paymentId, l.amount, "Online", now);
}
async function cancel(g: Gym, l: PayLink) {
  if (!l.link_id) return settle(g, l);
  try { await call(await authOf(g), "POST", `/payment_links/${encodeURIComponent(l.link_id)}/cancel`); } catch (e) { if (!(e instanceof RzError)) throw e; }
  return settle(g, l);
}
const openLinks = (gymId: string, memberId: string) => sql<PayLink[]>`select * from pay_links where gym_id = ${gymId} and member_id = ${memberId} and status = 'open'`;
// After the desk takes money, an online payment page the member left open stops working. If this fails, the owner is told when both are paid.
export async function closeOpen(g: Gym, memberId: string) {
  if (!g.pay_key) return;
  try { for (const l of await openLinks(g.id, memberId)) await cancel(g, l); } catch (e) { console.error("Couldn't close an online payment:", (e as Error).message); }
}

/* For the member's own page */
export async function startPay(g: Gym, memberId: string, want: { kind: "due" | "renew"; planId?: string }) {
  if (!extras(g).pay) throw new Stop("Online payment is off at this gym. Please pay at the front desk.");
  const auth = await authOf(g), day = today(), BUSY = "Razorpay isn't answering right now. Nothing was charged. Please try again, or pay at the front desk.";
  const [m, plans] = await inGym(g.id, async (tx) => [await getMember(tx, memberId), await getPlans(tx)] as const);
  if (!m) throw new Stop("This pass isn't valid any more. Ask the front desk for a new link.");
  const plan = want.kind === "renew" ? plans.find((p) => p.id === want.planId) : undefined;
  if (want.kind === "renew" ? !plan || !canRenew(m, day) : want.kind !== "due" || !m.due) throw new Stop("This just changed. Please reload the page.");
  const amount = plan ? plan.price : m.due;
  if (!amount) throw new Stop("There's nothing to pay for this plan. Please ask at the front desk.");
  try {
    for (const l of await openLinks(g.id, m.id)) {
      // Going back to the same payment opens the same page, so nobody can pay for one thing twice.
      const same = l.url && l.kind === want.kind && l.plan_id === (plan?.id ?? null) && l.amount === amount && Date.now() - l.created_at.getTime() < 6e5, now = same ? await settle(g, l) : await cancel(g, l);
      if (now === "paid") throw new Stop("Your payment has already come through. Please reload the page.");
      if (now === "open") { if (same) return l.url!; throw new Stop("Another payment is still open. Please wait two minutes and try again."); }
    }
  } catch (e) { if (e instanceof RzError) throw new Stop(BUSY); throw e; }
  let id: string;
  try { [{ id }] = await sql`insert into pay_links (gym_id, member_id, kind, plan_id, plan_name, plan_days, amount) values (${g.id}, ${m.id}, ${want.kind}, ${plan?.id ?? null}, ${plan?.name ?? null}, ${plan?.days ?? null}, ${amount}) returning id` as unknown as [{ id: string }]; }
  catch (e) { if ((e as { constraint_name?: string }).constraint_name === "pay_links_one_open") throw new Stop("Your payment page is opening. Please wait a moment."); throw e; }
  try {
    const r = await call(auth, "POST", "/payment_links", { amount: amount * 100, currency: "INR", accept_partial: false, reference_id: id, expire_by: Math.floor(Date.now() / 1000) + 20 * 60,
      description: `${plan ? `${plan.name} plan` : "Pending payment"} at ${g.name}`, customer: { name: m.name, ...(m.phone && { contact: `+91${m.phone}` }) }, notify: { sms: false, email: false }, reminder_enable: false,
      callback_url: `${SITE_URL}/p/${m.code}?paid=1`, callback_method: "get" });
    if (!/^https:\/\//.test(String(r.short_url)) && !process.env.RAZORPAY_API) throw new RzError(0, "No payment page");
    await sql`update pay_links set link_id = ${r.id}, url = ${r.short_url} where id = ${id}`;
    return String(r.short_url);
  } catch (e) {
    await sql`update pay_links set status = 'closed' where id = ${id} and link_id is null`;
    if (e instanceof RzError) { console.error("Razorpay:", e.status, e.message); throw new Stop(BUSY); }
    throw e;
  }
}
// "paid" once the newest payment has been saved, "open" while Razorpay is still working on it.
export async function checkPay(g: Gym, memberId: string): Promise<PayLink["status"] | "none"> {
  const [l] = await sql<PayLink[]>`select * from pay_links where gym_id = ${g.id} and member_id = ${memberId} and created_at > now() - interval '1 day' order by created_at desc limit 1`;
  if (!l) return "none";
  try { return await settle(g, l); } catch (e) { if (e instanceof RzError) return l.status; throw e; }
}

/* For the job that runs every minute. A gym that has gone back to Basic still gets payments that were under way. */
export async function checkPayments(only?: string) {
  const rows = await sql<PayLink[]>`select l.* from pay_links l join gyms g on g.id = l.gym_id where g.pay_key is not null ${only ? sql`and g.id = ${only}` : sql``}
    and (l.status = 'open' or (l.status = 'closed' and l.link_id is not null and l.created_at > now() - interval '1 day' and l.checked_at < now() - interval '30 minutes')) order by l.checked_at limit 100`;
  const gyms = new Map((rows.length ? await sql<Gym[]>`select * from gyms where id in ${sql([...new Set(rows.map((r) => r.gym_id))])}` : []).map((g) => [g.id, g]));
  for (let i = 0; i < rows.length; i += 10) await Promise.all(rows.slice(i, i + 10).map((l) => settle(gyms.get(l.gym_id)!, l).catch((e) => console.error("Online payment check:", (e as Error).message))));
}
export async function checkRefunds(g: Gym, now = new Date()) {
  const [c] = await sql`update connections set refunds_checked_at = now() where gym_id = ${g.id} returning 1`; if (!c) return;
  const auth = await authOf(g), from = Math.floor(now.getTime() / 1000) - 15 * 86400; // a refund can take days to finish, so each is looked at more than once
  for (let skip = 0; skip < 1000; skip += 100) {
    const { items = [] } = await call(auth, "GET", `/refunds?from=${from}&count=100&skip=${skip}`) as { items?: { id: string; payment_id: string; amount: number; status: string; created_at: number }[] };
    for (const r of items) if (r.status === "processed") {
      const [l] = await sql`select member_id from pay_links where gym_id = ${g.id} and payment_id = ${r.payment_id}`;
      if (l) await sql`insert into refunds (id, gym_id, member_id, payment_id, amount, refunded_on) values (${r.id}, ${g.id}, ${l.member_id}, ${r.payment_id}, ${Math.round(r.amount / 100)}, ${dayOf(new Date(r.created_at * 1000))}) on conflict do nothing`;
    }
    if (items.length < 100) break;
  }
}

/* For the owner */
export const payProblems = (tx: Tx) => tx<{ id: string; member_id: string; name: string; problem: string }[]>`select l.id, l.member_id, m.name, l.problem from pay_links l join members m on m.id = l.member_id where l.problem is not null order by l.paid_at desc limit 5`;
export async function clearProblem(tx: Tx, id: string) { if (!isId(id)) throw new Stop("This payment can't be found."); await tx`update pay_links set problem = null where id = ${id}`; }
