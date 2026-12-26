// Wrong inputs and unusual cases, each kept because it once broke or could cost a gym money.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import * as s from "../lib/store";
import { gymAtGate } from "../lib/accounts";
import { addDays, byPlan, cleanPhone, cleanText, isDay, wholeNumber } from "../lib/rules";
import { STYLES, themeVars } from "../lib/theme";
after(finish);
const DAY = "2026-12-31";

test("numbers, phones, dates and pasted text as people really type them", () => {
  assert.deepEqual(["1,50,000", "₹ 500", "0", "", "-5", "1.5", "5e3", "٥"].map(wholeNumber), [150000, 500, 0, NaN, NaN, NaN, NaN, NaN]);
  assert.deepEqual(["+91 98765-43210", "09876543210", "9198765432", "919876543210"].map(cleanPhone), ["9876543210", "9876543210", "9198765432", "9876543210"]);
  assert.deepEqual(["2028-02-29", "2027-02-29", "2027-13-01", "27-1-1", null].map(isDay), [true, false, false, false, false]);
  assert.equal(cleanText("Hi\u0000 there\r\nnew line\u0007", 100), "Hi  there\nnew line");
});
test("month and year ends: a plan sold on 31 December counts in December", async () => {
  const g = await newGym(), join = (day: string) => g.db((tx) => s.addMember(tx, day, { key: key(), name: "Asha", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 1500, mode: "Cash", discount: null }));
  const id = await join(DAY); await join("2027-01-01");
  assert.equal((await g.db((tx) => s.getMember(tx, id)))!.ends, "2027-01-30");
  assert.equal((await g.db((tx) => s.monthFigures(tx, "2026-12", "2027-01-02"))).collected, 1500);
  assert.equal((await g.db((tx) => s.monthFigures(tx, "2027-01", "2027-01-02"))).collected, 1500);
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});
test("members on a removed plan are still counted, and can renew on another plan", async () => {
  const g = await newGym(), old = g.quarterly, id = await g.db((tx) => s.addMember(tx, DAY, { key: key(), name: "Asha", phone: "9876543210", planId: old.id, expectPrice: old.price, paid: 0, mode: "", discount: null }));
  await g.db((tx) => s.savePlans(tx, [{ id: g.monthly.id, name: "Monthly", days: 30, price: 1700 }]));
  const [plans, members] = await g.db(async (tx) => [await s.getPlans(tx), await s.getMembers(tx)] as const);
  assert.deepEqual(byPlan(plans, members), [["Monthly", 0], ["Plans you removed", 1]]);
  const end = addDays(DAY, 90), day = addDays(end, 3), renew = (planId: string, expectPrice: number) => g.db((tx) => s.renew(tx, day, { key: key(), memberId: id, planId, paid: 0, mode: "", discount: null, expectPrice, expectUntil: addDays(day, 30) }));
  await assert.rejects(renew(old.id, old.price), /Choose a plan/);
  assert.equal((await renew(g.monthly.id, 1700)).left, 1700);
  assert.equal((await g.db((tx) => s.getMember(tx, id)))!.due, old.price + 1700);
});
test("one bad row stops a whole import, so half a list is never saved", async () => {
  const g = await newGym(), row = { name: "Asha Rao", phone: "", plan: "Monthly", ends: DAY, due: 0 };
  await assert.rejects(g.db((tx) => s.importMembers(tx, DAY, key(), [row, { ...row, ends: "2027-02-31" }])), /Row 2: Check the end date/);
  assert.equal((await g.db((tx) => s.getMembers(tx))).length, 0);
});
test("the last day still gets in, the next day doesn't, and extra days are respected", async () => {
  const g = await newGym(), [id] = await g.db((tx) => s.importMembers(tx, DAY, key(), [{ name: "Asha Rao", phone: "", plan: "Monthly", ends: DAY, due: 0 }]));
  const on = (days: number, graceDays: number) => g.db((tx) => s.checkIn(tx, { id }, { graceDays, repeatScanHours: 0 }, new Date(`${addDays(DAY, days)}T23:55:00+05:30`))).then((r) => r.outcome);
  assert.deepEqual([await on(0, 0), await on(1, 0), await on(3, 3), await on(4, 3)], ["warn", "bad", "warn", "bad"]);
});
test("a gate address that can't be real is not looked up", async () => {
  for (const t of ["", "a\u0000b", "' or 1=1--", "x".repeat(500), null, 5]) assert.equal(await gymAtGate(t), undefined);
});
test("a main button never disappears into the card behind it", () => {
  for (const id of Object.keys(STYLES)) for (const c of ["#ffffff", "#000000", "#101010", "#1f2428", "#171b30", "#fafafa"]) {
    const v = themeVars(id, c), same = v["--accent"].slice(1, 3) === v["--surface"].slice(1, 3);
    if (same) assert.match(v["--edge"], /inset/, id + c);
  }
  assert.match(themeVars("studio", "#1f9d55")["--edge"], /#0000/);
});
