// Joining: details, plan and payment on one screen, then the new member's QR.
const form = $("form");
const fields = ["name", "phone", "plan", "paid"];
// After saving, the code stays in the address so a refresh shows the QR again, not an empty form.
let doneCode = new URLSearchParams(location.search).get("done");

const tidyName = () => cleanName($("name").value);
const tidyPhone = () => cleanPhone(form.phone.value);
const chosenPlan = () => planNamed(form.plan?.value);
const paidAmount = () => wholeNumber(form.paid.value);

// The amount received follows the price, unless staff already typed a part payment.
const discount = setupDiscount($("discount"), () => chosenPlan()?.price, (now, before) => {
  if (now && (form.paid.value === "" || paidAmount() === before)) { form.paid.value = now; showError("paid", ""); }
  paintSummary();
});

const checks = {
  name: () => nameProblem(tidyName()),
  phone: () => phoneProblem(tidyPhone()),
  plan: () => chosenPlan() ? "" : "Choose a plan.",
  paid: () => !chosenPlan() ? "" : paidAmount() <= discount.price() ? "" : `Enter a whole amount from ₹0 to ${rupees(discount.price())}.`
};
const inputsFor = (field) => field === "plan" ? [...form.querySelectorAll("[name=plan]")] : [$(field)];
function showError(field, text) {
  $(`${field}-error`).textContent = text;
  for (const input of inputsFor(field)) text ? input.setAttribute("aria-invalid", "true") : input.removeAttribute("aria-invalid");
}

// Someone who trained here before should be renewed, not added twice.
function showMatches() {
  const { people } = readData();
  const name = tidyName().toLowerCase(), phone = tidyPhone();
  const sameName = people.find((p) => p.name.toLowerCase() === name);
  const samePhone = phone.length === 10 && people.find((p) => p.phone === phone);
  $("name-hint").innerHTML = sameName ? `${sameName.name} is already on the list. <a href="members.html?id=${sameName.id}">Open their profile</a>, or carry on if this is a different person.` : "";
  $("phone-hint").textContent = samePhone ? `${samePhone.name} already uses this number. That's fine for family.` : "";
}

function paintPlans() {
  const chosen = form.plan?.value;
  $("plan-choices").innerHTML = GYMS[gymId].plans.map((p) =>
    `<label><input type="radio" name="plan" value="${p.name}" ${p.name === chosen ? "checked" : ""}><span>${p.name}</span><b>${rupees(p.price)}</b></label>`).join("");
}

function paintSummary() {
  const plan = chosenPlan(), paid = paidAmount();
  $("modes").hidden = paid === 0;
  const row = (name, value, kind = "") => `<div><dt>${name}</dt><dd class="${kind}">${value}</dd></div>`;
  if (!plan) { $("summary").innerHTML = row("Plan price", "Choose a plan"); return; }
  const price = discount.price(), left = price - paid;
  $("summary").innerHTML = row("Plan price", rupees(plan.price)) +
    (price < plan.price ? row("Discount", `−${rupees(plan.price - price)}`) + row("To pay", rupees(price)) : "") + row("Valid until", dateAfter(readData(), plan.days)) +
    (left > 0 ? row("Goes to dues", rupees(left), "owed") : left === 0 ? row("Balance", "Fully paid", "paid") : "");
}

form.addEventListener("input", (e) => {
  const field = e.target.id || e.target.name;
  if (fields.includes(field)) showError(field, "");
  if (field === "plan") { form.paid.value = ""; discount.planChanged(); }
  if (field === "name" || field === "phone") showMatches();
  else paintSummary();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const wrong = fields.filter((field) => { const text = checks[field](); showError(field, text); return text; });
  const fix = discount.check();
  // Go to the first problem in the order the form is read: member, plan, discount, amount.
  const first = wrong.find((field) => field !== "paid");
  if (first || fix || wrong.length) return (first ? inputsFor(first)[0] : fix || $("paid")).focus();
  const person = addMember({ name: tidyName(), phone: tidyPhone(), plan: chosenPlan().name, paid: paidAmount(), mode: form.mode.value, discount: discount.value() });
  doneCode = person.code;
  history.replaceState(null, "", `add.html?done=${doneCode}`);
  clearForm(); paint(); scrollTo(0, 0); $("title").focus();
});

function clearForm() {
  form.reset();
  discount.reset();
  fields.forEach((field) => showError(field, ""));
  showMatches();
}

function paintDone(person) {
  const data = readData(), gym = GYMS[gymId], first = person.name.split(" ")[0];
  const due = data.due.find((m) => m.id === person.id);
  const off = data.discounts.find((d) => d.id === person.id);
  const date = dateAfter(data, person.endsIn);
  $("done").innerHTML = `
    <div class="join-qr"><div class="code">${qrSvg(person.code, `Check-in QR code for ${person.name}`)}</div></div>
    <div class="join-share">
      <h2>Send ${first} their QR</h2>
      ${shareBlock(person, "joined")}
      <dl class="sums num"><div><dt>Plan</dt><dd>${person.plan}</dd></div>${off ? `<div><dt>Discount</dt><dd>${rupees(off.amount)}</dd></div>` : ""}<div><dt>Valid until</dt><dd>${date}</dd></div>
        <div><dt>Pending payment</dt><dd class="${due ? "owed" : "paid"}">${due ? rupees(due.amount) : "None"}</dd></div></dl>
      ${due ? `<p class="note">The gate will ask ${first} to see the front desk until this is paid.</p>` : ""}
      <div class="share-acts end"><button class="btn soft" data-again>Add another member</button><a class="btn soft" href="index.html">Go to dashboard</a></div>
    </div>`;
  $("done").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (!("again" in b.dataset)) return shareClick(b, person);
    doneCode = null;
    history.replaceState(null, "", "add.html");
    paint(); scrollTo(0, 0); $("name").focus();
  };
}

function paint() {
  const person = doneCode && readData().people.find((p) => p.code === doneCode && p.phone);
  form.hidden = !!person;
  $("done").hidden = !person;
  $("title").textContent = person ? `${person.name.split(" ")[0]} is a member` : "Add member";
  document.title = `${$("title").textContent} · ${GYMS[gymId].name}`;
  $("gym").textContent = GYMS[gymId].name;
  if (person) paintDone(person);
  else { paintPlans(); discount.paintReasons(); paintSummary(); }
}

$("mode-choices").innerHTML = MODES.map((mode, i) => `<label><input type="radio" name="mode" value="${mode}" ${i ? "" : "checked"}>${mode}</label>`).join("");
repaint = paint;
paintDemoBar(); paint();
