// What the owner can change without help. Colours and fonts are set for each client in themes.css.
const RULES = {
  graceDays: ["Days a member can still enter after their plan ends", 0, 30],
  absentAfterDays: ["Days without a visit before a member counts as absent", 2, 60],
  repeatScanHours: ["Hours before the same QR can check in again", 1, 24]
};
const MESSAGES = {
  joined: ["New member", ["first", "gym", "plan", "date", "link"], "link"],
  resend: ["Sending the QR again", ["first", "gym", "plan", "date", "link"], "link"],
  due: ["Money owed", ["first", "gym", "plan", "amount", "date"]],
  expiring: ["Plan ending soon", ["first", "gym", "plan", "amount", "when", "date"]],
  ended: ["Plan ended", ["first", "gym", "plan", "amount", "days", "date"]],
  absent: ["Not seen lately", ["first", "gym", "plan", "days"]]
};
const PLAN_NAME = /^[\p{L}\p{N}][\p{L}\p{N} +-]*$/u;
let changed = false;

// Plans with members on them, now or in the past, keep their name and can't be removed.
const inUse = (name) => readData().people.some((p) => p.plan === name);
const field = (id, label, value, extra = "") => `<label class="field" for="${id}">${label}</label><input class="text" id="${id}" value="${esc(String(value))}" aria-describedby="${id}-error" ${extra}><p class="error" id="${id}-error"></p>`;
function planRow({ name = "", days = "", price = "" }) {
  const locked = name && inUse(name);
  return `<div class="plan-edit"><label>Plan<input class="text" data-p="name" maxlength="24" value="${esc(name)}" ${locked ? "readonly" : ""}></label>
    <label>Days<input class="text num" data-p="days" inputmode="numeric" maxlength="4" value="${days}"></label><label>Price (₹)<input class="text num" data-p="price" inputmode="numeric" maxlength="8" value="${price}"></label>
    ${locked ? "" : `<button type="button" class="link" data-remove>Remove this plan</button>`}</div>`;
}

function paint(why) {
  if (why === "other-tab") return; // keep what is being typed
  const gym = GYMS[gymId];
  document.title = `Settings · ${gym.name}`;
  changed = false;
  if (ownerOnly("Settings")) return;
  $("page").innerHTML = pageHead("Settings", esc(gym.name), "more.html") + `<form id="form" novalidate autocomplete="off"><div class="halves">
    <div class="stack">
      <section class="card"><h2>Gym</h2>${field("gym-name", "Gym name", gym.name, 'maxlength="40"')}${field("gym-mark", "Short name for the logo", gym.mark, 'maxlength="3"')}</section>
      <section class="card"><h2>Plans and prices</h2><p class="note">New prices apply to new members and renewals. Money already owed doesn't change. A plan someone has used keeps its name.</p>
        <div id="plans">${gym.plans.map(planRow).join("")}</div><p class="error" id="plans-error" role="alert"></p><button type="button" class="btn outline go" id="add-plan">Add a plan</button></section>
      <section class="card"><h2>Rules</h2>${Object.entries(RULES).map(([key, [label]]) => field(key, label, gym.rules[key], 'inputmode="numeric" maxlength="3"')).join("")}</section>
      <section class="card"><h2>Discount reasons</h2><label class="field" for="reasons">One on each line</label><textarea class="text" id="reasons" aria-describedby="reasons-error">${esc(gym.discountReasons.join("\n"))}</textarea><p class="error" id="reasons-error"></p><p class="note">"Other" is always offered too.</p></section>
    </div>
    <section class="card"><h2>WhatsApp messages</h2><p class="note">Words in { } are filled in for each member.</p>
      ${Object.entries(MESSAGES).map(([key, [label, words]]) => `<label class="field" for="msg-${key}">${label}</label><textarea class="text" id="msg-${key}" maxlength="500" aria-describedby="msg-${key}-error msg-${key}-words">${esc(gym.messages[key])}</textarea><p class="error" id="msg-${key}-error"></p><p class="note" id="msg-${key}-words">${words.map((w) => `{${w}}`).join(" ")}</p>`).join("")}</section>
    </div><div class="save-bar"><button class="btn main">Save settings</button></div></form>`;
  const form = $("form");
  form.oninput = () => { changed = true; };
  form.onsubmit = save;
  $("add-plan").onclick = () => { $("plans").insertAdjacentHTML("beforeend", planRow({})); changed = true; $("plans").lastElementChild.querySelector("input").focus(); };
  $("plans").onclick = (e) => { if (e.target.closest("[data-remove]")) { e.target.closest(".plan-edit").remove(); changed = true; $("add-plan").focus(); } };
}

function save(e) {
  e.preventDefault();
  const form = $("form"), problems = [];
  form.querySelectorAll("[aria-invalid]").forEach((i) => i.removeAttribute("aria-invalid"));
  const check = (input, errorId, text) => { if ($(errorId)) $(errorId).textContent = text; if (text) { input.setAttribute("aria-invalid", "true"); problems.push(input); } };
  const tidy = (text) => text.trim().replace(/\s+/g, " ");

  const name = tidy($("gym-name").value), mark = tidy($("gym-mark").value);
  check($("gym-name"), "gym-name-error", name ? "" : "Enter the gym's name.");
  check($("gym-mark"), "gym-mark-error", mark ? "" : "Enter 1 to 3 letters.");

  const rows = [...$("plans").children].map((r) => ({ inputs: Object.fromEntries([...r.querySelectorAll("[data-p]")].map((i) => [i.dataset.p, i])) }));
  const plans = rows.map(({ inputs }) => ({ name: tidy(inputs.name.value), days: wholeNumber(inputs.days.value), price: wholeNumber(inputs.price.value) }));
  let planText = plans.length ? "" : "Keep at least one plan.";
  plans.forEach((p, i) => {
    const same = plans.findIndex((x) => x.name.toLowerCase() === p.name.toLowerCase()) !== i;
    const bad = !PLAN_NAME.test(p.name) ? ["name", "Give each plan a name, using letters and numbers."] : same ? ["name", `There are two plans called ${p.name}.`]
      : !(p.days >= 1 && p.days <= 1100) ? ["days", `Enter the days for ${p.name}, from 1 to 1100.`] : !(p.price >= 1) ? ["price", `Enter a whole price for ${p.name}.`] : null;
    if (bad) { check(rows[i].inputs[bad[0]], "", bad[1]); planText ||= bad[1]; }
  });
  $("plans-error").textContent = planText;
  if (!plans.length) problems.push($("add-plan"));

  const rules = {};
  for (const [key, [, low, high]] of Object.entries(RULES)) {
    rules[key] = wholeNumber($(key).value);
    check($(key), `${key}-error`, rules[key] >= low && rules[key] <= high ? "" : `Enter a whole number from ${low} to ${high}.`);
  }
  const discountReasons = [...new Set($("reasons").value.split("\n").map(tidy).filter((r) => r && r.toLowerCase() !== "other"))];
  check($("reasons"), "reasons-error", discountReasons.some((r) => r.length > 40) ? "Keep each reason under 40 letters." : "");

  const messages = {};
  for (const [key, [, words, must]] of Object.entries(MESSAGES)) {
    const text = messages[key] = $(`msg-${key}`).value.trim();
    const unknown = [...text.matchAll(/\{([^{}]*)\}/g)].find((m) => !words.includes(m[1]));
    check($(`msg-${key}`), `msg-${key}-error`, !text ? "Write a message." : unknown ? `{${unknown[1]}} can't be used here.` : must && !text.includes(`{${must}}`) ? `Keep {${must}} in this message, or the member won't get their QR.` : "");
  }
  if (problems.length) { problems[0].focus(); return toast("Please fix the marked fields"); }
  if (!saveSettings(gymId, { name, mark, plans, rules, discountReasons, messages })) return toast("This browser wouldn't save the settings");
  paintDemoBar(); paint(); scrollTo(0, 0); toast("Settings saved");
}
window.addEventListener("beforeunload", (e) => { if (changed) e.preventDefault(); });
repaint = paint;
paintDemoBar(); paint();
