// What the gym spends. Cash expenses come out of the drawer. The front desk sees only today's.
const TYPES = ["Salaries", "Rent", "Electricity", "Repairs", "Supplies", "Other"];
const PAID_BY = [...MODES, "Bank"];

function paintLists() {
  const data = readData(), day = drawer(data).day, owner = role === "owner";
  const shown = owner ? data.expenses : data.expenses.filter((x) => x.day === day);
  const byType = TYPES.map((type) => [type, sum(data.expenses.filter((x) => x.type === type))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  $("lists").innerHTML = `${owner ? `<section class="card" aria-labelledby="total-title"><h2 id="total-title">Spent in ${monthName(0)}</h2><p class="big num">${rupees(sum(shown))}</p>
      <ul class="bars num">${byType.map(([type, n]) => `<li><span>${type}</span><b>${rupees(n)}</b><i style="width:${(n / byType[0][1]) * 100}%"></i></li>`).join("")}</ul></section>` : ""}
    <section class="card" aria-labelledby="list-title"><h2 id="list-title">${owner ? "All expenses this month" : "Spent today"}</h2>
      <ul>${shown.map((x) => `<li class="row off-row"><div class="who"><strong>${esc(x.note || x.type)}</strong><span>${x.type}, ${onDay(x.day)}, ${x.mode}</span></div><b class="num">${rupees(x.amount)}</b></li>`).join("") || `<li class="empty">Nothing spent today.</li>`}</ul></section>`;
}

function paint(why) {
  if (why === "other-tab") return paintLists(); // keep what is being typed
  const gym = GYMS[gymId];
  document.title = `Expenses · ${gym.name}`;
  $("page").innerHTML = pageHead("Expenses", esc(gym.name), "more.html") + `<div class="halves">
    <section class="card" aria-labelledby="add-title"><h2 id="add-title">Add an expense</h2><form id="form" novalidate autocomplete="off">
      <fieldset aria-describedby="type-error"><legend>What was it for?</legend><div class="choices types">${TYPES.map((t) => `<label><input type="radio" name="type" value="${t}">${t}</label>`).join("")}</div></fieldset><p class="error" id="type-error"></p>
      <label class="field">Amount (₹)<input class="num" name="amount" inputmode="numeric" maxlength="10" aria-describedby="amount-error"></label><p class="error" id="amount-error"></p>
      <label class="field" for="note">Note</label><input class="text" id="note" name="note" maxlength="60" aria-describedby="note-error"><p class="error" id="note-error"></p>
      <fieldset><legend>Paid by</legend><div class="choices four">${PAID_BY.map((m, i) => `<label><input type="radio" name="mode" value="${m}" ${i === 1 ? "checked" : ""}>${m}</label>`).join("")}</div></fieldset>
      <p class="note">Cash is taken out of today's drawer count.</p>
      <button class="btn main go">Save expense</button></form></section>
    <div class="stack" id="lists"></div></div>`;
  const form = $("form");
  const error = (id, inputs, text) => { $(id).textContent = text; inputs.forEach((i) => text ? i.setAttribute("aria-invalid", "true") : i.removeAttribute("aria-invalid")); return text ? inputs[0] : null; };
  form.oninput = (e) => { const name = e.target.name; if (name !== "mode") error(`${name}-error`, [...form.querySelectorAll(`[name=${name}]`)], ""); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const amount = wholeNumber(form.amount.value), type = form.type.value, note = form.note.value.trim().replace(/\s+/g, " ");
    const wrong = [
      error("type-error", [...form.type], type ? "" : "Choose what it was for."),
      error("amount-error", [form.amount], amount >= 1 ? "" : "Enter a whole amount, ₹1 or more."),
      error("note-error", [form.note], type === "Other" && note.length < 3 ? "Say what it was." : "")
    ].find(Boolean);
    if (wrong) return wrong.focus();
    const data = readData();
    data.expenses.unshift({ type, note, amount, mode: form.mode.value, day: drawer(data).day });
    saveData(data);
    form.reset(); paintLists(); toast(`${rupees(amount)} expense saved`);
  };
  paintLists();
}
repaint = paint;
paintDemoBar(); paint();
