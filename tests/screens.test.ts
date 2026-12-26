import { test, after } from "node:test";
import assert from "node:assert/strict";
import { finish, key, newGym } from "./help";
import { sql } from "../lib/db";
import * as s from "../lib/store";
import { readDay, readMembers } from "../lib/sheet";
import { gateReady, scan } from "../app/gate/[token]/actions";
import { personName, today } from "../lib/rules";
after(finish);
test("dates from Excel are read day first, and impossible ones are refused", () => {
  for (const t of ["5/1/2027", "05-01-27", "5 Jan 2027", "5-Jan-27", "2027-01-05", "05.01.2027"]) assert.equal(readDay(t), "2027-01-05", t);
  for (const t of ["31/2/2027", "1/13/2027", "", "tomorrow", "45678"]) assert.equal(readDay(t), "", t);
});
test("a members sheet is read with quotes, any column order, and clear problems", () => {
  const { rows, problem } = readMembers('\ufeffMobile No,Member Name,Expiry Date,Package,Balance\r\n+91 98765 43210,"Asha Rao",5/1/2027,monthly,"₹1,500"\r\n,Imran,06/01/2027,,\r\n9876543211,Neha,31/02/2027,Monthly,0\r\n9876543212,Zoya,1/1/2027,Gold,0\r\n9876543213,Ravi,1/1/2027,Monthly,abc\r\n9876543210,"Asha Rao",5/1/2027,Monthly,0\r\n', ["Monthly", "Quarterly"], []);
  assert.equal(problem, ""); assert.deepEqual(rows.map((r) => r.problem), ["", "", "Check the end date", 'No plan called "Gold"', "Check the dues", "Already in the list"]);
  assert.deepEqual([rows[0].name, rows[0].phone, rows[0].plan, rows[0].ends, rows[0].due], ["Asha Rao", "9876543210", "Monthly", "2027-01-05", 1500]);
  assert.equal(readMembers("Name\tMobile\tPlan\tEnd date\tDues\nAsha\t9876543210\tMonthly\t5/1/2027\t500", ["Monthly"], []).rows[0].due, 500);
  assert.match(readMembers("Asha,98765\n", ["Monthly"], []).problem, /headings/);
});
test("names in small letters are capitalised, others are left alone", () => { assert.deepEqual(["meera pillai", "k.v. rao", "Neha D'Souza", "मीरा"].map(personName), ["Meera Pillai", "K.V. Rao", "Neha D'Souza", "मीरा"]); });
test("the gate shows a first name only, never a reason, and closes with the trial", async () => {
  const g = await newGym(), id = await g.db((tx) => s.addMember(tx, today(), { key: key(), name: "Rohit Verma", phone: "9876543210", planId: g.monthly.id, expectPrice: 1500, paid: 500, mode: "UPI", discount: null }));
  const [{ gate_token: token }] = await sql`select gate_token from gyms where id = ${g.gymId}`, [{ code }] = await sql`select code from members where id = ${id}`;
  const r = await scan(token, code); assert.equal(r.outcome, "warn"); assert.deepEqual(Object.keys(r).filter((k) => r[k as keyof typeof r]).sort(), ["first", "mark", "outcome"]); assert.ok(!JSON.stringify(r).includes("Verma"));
  assert.equal((await scan(token, code)).outcome, "repeat"); assert.equal((await scan(token, "NOSUCHCODE12")).outcome, "unknown"); assert.equal((await scan("wrong", code)).outcome, "closed");
  await gateReady(token); assert.equal((await sql`select settings->>'gateOpened' as x from gyms where id = ${g.gymId}`)[0].x, "true");
  const [other] = [await newGym("Other Gym")], [{ gate_token: t2 }] = await sql`select gate_token from gyms where id = ${other.gymId}`; assert.equal((await scan(t2, code)).outcome, "unknown", "another gym's pass isn't accepted");
  await sql`update gyms set trial_ends_at = now() - interval '1 hour' where id = ${g.gymId}`; assert.equal((await scan(token, code)).outcome, "closed");
});
