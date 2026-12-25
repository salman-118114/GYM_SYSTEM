// End of day: count first, then see what the drawer should hold. Showing the expected amount
// only after the count means nobody can simply type the right answer.
const NOTES = [500, 200, 100, 50, 20, 10];
let again = false;   // counting again after today was already closed
let counted = null;  // set once staff press Compare
let expectedThen = 0;

const verdict = (gap) => gap === 0 ? ["good", "The cash matches"] : gap < 0 ? ["bad", `${rupees(-gap)} is missing`] : ["warn", `${rupees(gap)} extra in the drawer`];
const expectedOf = (c) => c.opening + c.cashIn - c.cashOut;
const row = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
const drawerRows = (c, count) => row("In the drawer at the start", rupees(c.opening)) + row("Cash payments", `+${rupees(c.cashIn)}`) + row("Cash expenses", `−${rupees(c.cashOut)}`)
  + row("Should be in the drawer", rupees(expectedOf(c))) + row("Counted", rupees(count));

function paintPast() {
  const data = readData();
  $("past").innerHTML = data.closings.map((c) => {
    const [tone, text] = verdict(c.counted - expectedOf(c));
    return `<li class="row off-row"><div class="who"><strong>${onDay(c.day)}</strong><span>Counted ${rupees(c.counted)}${c.reason ? `, ${esc(c.reason)}` : ""}</span></div><span class="state ${tone} num">${text}</span></li>`;
  }).join("");
}

function paintClosed(data, today, last) {
  const [tone, text] = verdict(last.counted - expectedOf(last));
  const moved = last.cashIn !== today.cashIn || last.cashOut !== today.cashOut;
  $("count").innerHTML = `<h2>Closed for today</h2><p class="verdict ${tone}">${text}${last.reason ? `: ${esc(last.reason)}` : ""}</p>
    ${moved ? `<p class="verdict warn">Cash came in or went out after closing. Count the drawer again.</p>` : ""}
    <dl class="sums num">${drawerRows(last, last.counted)}${row("Left for tomorrow", rupees(last.leave))}${row("Given to the owner", rupees(last.counted - last.leave))}</dl>
    <button class="btn soft go" id="again">Count again</button>`;
  $("again").onclick = () => { again = true; paint(); $("total").focus(); };
}

function paintCount() {
  counted = null;
  $("count").innerHTML = `<h2>Count the drawer</h2><p class="note">Count all the cash first. You'll then see if it matches.</p>
    <form id="form" novalidate autocomplete="off">
      <label class="field">Cash counted (₹)<input class="num" id="total" inputmode="numeric" maxlength="10" aria-describedby="total-error"></label><p class="error" id="total-error"></p>
      <details><summary>Add it up by notes</summary><div class="notes-grid num">${NOTES.map((n) => `<label>₹${n} notes<input class="text" data-note="${n}" inputmode="numeric" maxlength="4"></label>`).join("")}<label>Coins (₹)<input class="text" data-note="1" inputmode="numeric" maxlength="5"></label></div></details>
      <div id="outcome"></div><button class="btn main go" id="next">Compare</button></form>`;
  const form = $("form");
  const undo = () => { if (counted === null) return; counted = null; $("outcome").innerHTML = ""; $("next").textContent = "Compare"; };
  form.oninput = (e) => {
    if (e.target.dataset.note) {
      $("total").value = [...form.querySelectorAll("[data-note]")].reduce((t, i) => t + (wholeNumber(i.value) || 0) * Number(i.dataset.note), 0);
    }
    if (e.target.dataset.note || e.target.id === "total") { undo(); setError("total", ""); }
    else if ($(`${e.target.id}-error`)) setError(e.target.id, "");
  };
  form.onsubmit = (e) => { e.preventDefault(); counted === null ? compare() : save(); };
}
const setError = (id, text) => { $(`${id}-error`).textContent = text; text ? $(id).setAttribute("aria-invalid", "true") : $(id).removeAttribute("aria-invalid"); };

function compare() {
  const total = wholeNumber($("total").value);
  if (Number.isNaN(total)) { setError("total", "Enter the cash you counted. Type 0 if the drawer is empty."); return $("total").focus(); }
  const today = drawer(readData()), gap = total - today.expected, [tone, text] = verdict(gap);
  counted = total; expectedThen = today.expected;
  $("outcome").innerHTML = `<p class="verdict ${tone}" role="status">${text}</p><dl class="sums num">${drawerRows(today, total)}</dl>
    ${gap ? `<label class="field" for="reason">What happened?</label><input class="text" id="reason" maxlength="60" aria-describedby="reason-error"><p class="error" id="reason-error"></p>` : ""}
    <label class="field">Leave in the drawer for tomorrow (₹)<input class="num" id="leave" inputmode="numeric" maxlength="10" value="${Math.min(today.opening, total)}" aria-describedby="leave-error"></label><p class="error" id="leave-error"></p>
    <p class="note">The rest goes to the owner.</p>`;
  $("next").textContent = "Close the day";
  (gap ? $("reason") : $("leave")).focus();
}

function save() {
  const data = readData(), today = drawer(data);
  if (today.expected !== expectedThen) { compare(); return toast("Cash changed while you were counting. Please check again."); }
  const reason = $("reason") ? $("reason").value.trim().replace(/\s+/g, " ") : "", leave = wholeNumber($("leave").value);
  if ($("reason")) setError("reason", reason.length < 3 ? "Write what happened, or \"Not known\"." : "");
  setError("leave", leave <= counted ? "" : `Enter a whole amount up to ${rupees(counted)}.`);
  const wrong = $("form").querySelector("[aria-invalid=true]");
  if (wrong) return wrong.focus();
  const { day, opening, cashIn, cashOut } = today;
  data.closings = [{ day, opening, cashIn, cashOut, counted, leave, reason }, ...data.closings.filter((c) => c.day !== day)];
  saveData(data);
  again = false; paint(); scrollTo(0, 0); toast("Day closed");
}

function paint(why) {
  const data = readData(), today = drawer(data), last = data.closings.find((c) => c.day === today.day);
  if (why === "other-tab" && $("form")) return paintPast(); // keep the count being typed
  if (why !== "other-tab" && why !== undefined) again = false;
  document.title = `Cash closing · ${GYMS[gymId].name}`;
  $("page").innerHTML = pageHead("Cash closing", TODAY.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }), "more.html")
    + `<div class="halves"><section class="card" id="count" aria-label="Today's count"></section><section class="card" aria-labelledby="past-title"><h2 id="past-title">Past days</h2><ul id="past"></ul></section></div>`;
  last && !again ? paintClosed(data, today, last) : paintCount();
  paintPast();
}
repaint = paint;
paintDemoBar(); paint();
