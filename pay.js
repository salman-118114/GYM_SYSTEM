// Collecting dues and renewing plans. The dashboard and member profiles use the same window and rules.
const sheet = $("sheet");
const CANCEL = `<button type="button" class="btn soft" data-close>Cancel</button>`;
document.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.close(); });

// What a payment would be for: { amount, until }, or null when there is nothing to pay.
// `kind` is "due" or "renew". A renewal can be on any plan. Plans can be renewed in their last 7 days or any time after they end.
function payable(data, person, kind, plan = person.plan) {
  if (kind === "due") {
    const due = data.due.find((m) => m.id === person.id);
    return due ? { amount: due.amount } : null;
  }
  if (person.endsIn > 7) return null;
  const { days, price } = planNamed(plan);
  // An early renewal adds to the days left. After a plan has ended, the new one starts today.
  return { amount: price, until: Math.max(person.endsIn, 0) + days };
}

function savePayment(data, person, kind, { amount, until }, { paid, mode, discount, plan = person.plan }) {
  const { id, name } = person;
  const left = (discount ? discount.price : amount) - paid;
  const owed = data.due.find((m) => m.id === id);
  data.payments.push({ id, name, amount: paid, mode });
  if (kind === "due") {
    if (left) owed.amount = left;
    else data.due = data.due.filter((m) => m.id !== id);
  } else {
    if (person.endsIn < 0) data.members.renewed += 1; // a returning member is no longer counted as left
    person.plan = plan;
    person.endsIn = until;
    recordDiscount(data, person, "renewal", amount, discount);
    // The unpaid part becomes a due, added to anything they already owed.
    if (left && owed) { owed.amount += left; owed.plan = plan; }
    else if (left) data.due.push({ id, name, plan, amount: left, days: 0 });
  }
  data.reminded = data.reminded.filter((key) => !key.endsWith(`-${id}`)); // paid, so a later reminder starts fresh
  data.due.sort((a, b) => b.days - a.days);
  saveData(data);
  return left;
}

function openPay(id, kind, onSaved) {
  const data = readData(), person = data.people.find((p) => p.id === id);
  let bill = person && payable(data, person, kind);
  if (!bill) return;
  const renewing = kind === "renew", over = person.endsIn < 0;
  let plan = person.plan;
  const untilText = () => `${over ? "Starts today, valid" : "Valid"} until ${dateAfter(data, bill.until)}`;
  sheet.innerHTML = `<form novalidate><h2 id="sheet-title">${renewing ? "Renew" : "Collect from"} ${person.name}</h2>
    <p class="sub num">${renewing ? `${person.plan} plan ${over ? "ended" : "ends"} on ${dateAfter(data, person.endsIn)}` : `${person.plan} plan, ${rupees(bill.amount)} pending`}</p>
    ${renewing ? `<fieldset><legend>Renew on</legend><div class="choices plan-choices num" id="renew-plans">${GYMS[gymId].plans.map((p) =>
      `<label><input type="radio" name="plan" value="${p.name}" ${p.name === plan ? "checked" : ""}><span>${p.name}${p.name === plan ? (over ? " (last plan)" : " (now)") : ""}</span><b>${rupees(payable(data, person, kind, p.name).amount)}</b></label>`).join("")}</div></fieldset>
      <p class="note num" id="until" role="status">${untilText()}</p><div id="discount"></div>` : ""}
    <label class="field">Amount received (₹)<input class="num" name="amount" inputmode="numeric" autocomplete="off" value="${bill.amount}" aria-describedby="pay-error"></label>
    <fieldset><legend>Paid by</legend><div class="choices">${MODES.map((mode, i) => `<label><input type="radio" name="mode" value="${mode}" ${i ? "" : "checked"}>${mode}</label>`).join("")}</div></fieldset>
    <p class="error" id="pay-error" role="alert"></p>
    <div class="sheet-acts">${CANCEL}<button class="btn main">Save payment</button></div></form>`;
  const form = sheet.querySelector("form"), box = form.amount;
  const typed = () => box.value.replace(/[,\s]/g, "");
  const discount = renewing ? setupDiscount($("discount"), () => bill.amount, (now, before) => {
    if (box.value === "" || Number(typed()) === before) box.value = now;
  }) : null;
  const showError = (text) => { $("pay-error").textContent = text; text ? box.setAttribute("aria-invalid", "true") : box.removeAttribute("aria-invalid"); };
  box.oninput = () => showError("");
  if (renewing) $("renew-plans").onchange = (e) => {
    plan = e.target.value;
    bill = payable(data, person, kind, plan);
    $("until").textContent = untilText();
    box.value = ""; showError("");
    discount.planChanged(); // fills in the new plan's price
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const fix = discount?.check();
    if (fix) return fix.focus();
    const off = discount?.value(), price = off ? off.price : bill.amount, paid = Number(typed());
    if (!/^\d+$/.test(typed()) || paid < 1 || paid > price) {
      showError(`Enter a whole amount from ₹1 to ${rupees(price)}.`);
      return box.focus();
    }
    // Another tab may have taken this payment while the window was open.
    const fresh = readData(), member = fresh.people.find((p) => p.id === id);
    const now = member && payable(fresh, member, kind, plan);
    if (!now || member.plan !== person.plan || now.amount !== bill.amount || now.until !== bill.until) {
      sheet.close(); onSaved();
      return toast(`${person.name}'s record just changed. Nothing was saved, please check and try again.`);
    }
    const left = savePayment(fresh, member, kind, bill, { paid, mode: form.mode.value, discount: off, plan });
    sheet.close(); onSaved();
    toast(`${rupees(paid)} saved for ${person.name}` + (plan === person.plan ? "" : `, now ${plan}`) + (off ? `, ${rupees(bill.amount - price)} discount` : "") + (left ? `, ${rupees(left)} still due` : ""));
  };
  sheet.showModal();
}
