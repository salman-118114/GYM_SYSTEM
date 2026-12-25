// The members list, and one member's profile when the address has ?id=
const profileId = Number(new URLSearchParams(location.search).get("id"));
const isDue = (data, p) => data.due.some((m) => m.id === p.id);
const FILTERS = {
  all: ["All", () => true],
  active: ["Active", (data, p) => p.endsIn >= 0],
  due: ["Dues", isDue],
  soon: ["Ending soon", (data, p) => p.endsIn >= 0 && p.endsIn <= 7],
  ended: ["Ended", (data, p) => p.endsIn < 0]
};
// Kept with this page in the browser's history, so Back from a profile returns to the same search.
let show = FILTERS[history.state?.show] ? history.state.show : "all";
$("search").value = history.state?.q || "";
const remember = () => history.replaceState({ q: $("search").value, show }, "");

// "ka me" finds Karan Mehta. Digits search the WhatsApp number.
const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matches(person, query) {
  const digits = query.replace(/[\s+-]/g, "");
  if (/^\d+$/.test(digits)) return !!person.phone && ("91" + person.phone).includes(digits);
  const names = plain(person.name).split(" ");
  return plain(query).split(/\s+/).every((word) => names.some((name) => name.startsWith(word)));
}

function paintList() {
  const data = readData(), query = $("search").value.trim();
  const found = data.people.filter((p) => !query || matches(p, query));
  const people = found.filter((p) => FILTERS[show][1](data, p)).sort((a, b) => a.name.localeCompare(b.name));
  $("filters").innerHTML = Object.entries(FILTERS).map(([key, [label, test]]) =>
    `<button data-show="${key}" aria-pressed="${key === show}">${label} <b>${found.filter((p) => test(data, p)).length}</b></button>`).join("");
  $("found").textContent = people.length || !query ? plural(people.length, "member")
    : found.length ? `No match in ${FILTERS[show][0]}, but ${found.length} in All.` : "";
  $("people").innerHTML = people.map((p) => {
    const { kind, text } = statusOf(data, p);
    return `<li><a href="members.html?id=${p.id}"><span class="avatar" aria-hidden="true">${initials(p.name)}</span><span class="who"><strong>${p.name}</strong><span>${p.plan}</span></span><span class="state ${kind} num">${text}</span></a></li>`;
  }).join("") || (found.length || !query ? "" : `<li class="empty">Nobody matches "${esc(query)}". Check the spelling, or <a href="add.html">add a new member</a>.</li>`);
}

function lastVisit(data, person) {
  const scan = data.checkins.find((c) => c.id === person.id && !c.flag);
  if (scan) return `Today, ${clock(scan.at)}`;
  if (person.seen === undefined) return "Not yet";
  return person.seen === 0 ? "Today" : person.seen === 1 ? "Yesterday" : `${person.seen} days ago`;
}

function paintProfile() {
  const data = readData(), person = data.people.find((p) => p.id === profileId);
  const back = `<a class="btn soft back" href="members.html" data-back aria-label="Back to members"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>`;
  if (!person) {
    document.title = `Member not found · ${GYMS[gymId].name}`;
    $("profile").innerHTML = `<header class="top">${back}<div><h1>Member not found</h1><p>They may have been added before the demo was reset.</p></div></header>`;
    return;
  }
  const first = person.name.split(" ")[0], { kind, text } = statusOf(data, person);
  const due = data.due.find((m) => m.id === person.id);
  const renewal = payable(data, person, "renew");
  const history = [
    ...data.payments.filter((p) => p.id === person.id).reverse().map((p) => [`Paid by ${p.mode}`, "Today", rupees(p.amount)]),
    ...data.discounts.filter((d) => d.id === person.id).map((d) => ["Discount", `${onDay(d.day)}, ${esc(d.reason)}`, `${rupees(d.amount)} off`])
  ];
  const row = (name, value, tone = "") => `<div><dt>${name}</dt><dd class="${tone}">${value}</dd></div>`;
  document.title = `${person.name} · ${GYMS[gymId].name}`;
  $("profile").innerHTML = `
    <header class="top">${back}<span class="avatar" aria-hidden="true">${initials(person.name)}</span>
      <div><h1 id="person" tabindex="-1">${person.name}</h1><p class="state ${kind} num">${text}</p></div></header>
    <div class="profile-grid">
      <div class="join-main">
        <section class="card" aria-labelledby="plan-title"><h2 id="plan-title">Membership</h2>
          <dl class="sums num">${row("Plan", person.plan)}${row(person.endsIn < 0 ? "Ended on" : "Valid until", dateAfter(data, person.endsIn))}
            ${row("Pending payment", due ? rupees(due.amount) : "None", due ? "owed" : "")}${row("Last visit", lastVisit(data, person))}
            ${row("WhatsApp", person.phone ? `+91 ${person.phone.slice(0, 5)} ${person.phone.slice(5)}` : "Not saved")}</dl>
          <div class="pay-acts num">${due ? `<button class="btn main" data-pay="due">Collect ${rupees(due.amount)}</button>` : ""}${renewal ? `<button class="btn ${due ? "soft" : "main"}" data-pay="renew">Renew plan</button>` : ""}
            <button class="btn soft" data-checkin>Check in</button><button class="btn soft" data-edit>Edit details</button></div></section>
        <section class="card" aria-labelledby="money-title"><h2 id="money-title">Payments and discounts</h2>
          ${history.length ? `<ul>${history.map(([what, when, amount]) => `<li class="row off-row"><div class="who"><strong>${what}</strong><span>${when}</span></div><b class="num">${amount}</b></li>`).join("")}</ul>` : ""}
          <p class="note">${history.length ? "" : "Nothing recorded today. "}The demo keeps only today's payments and this month's discounts.</p></section>
      </div>
      <section class="card" aria-labelledby="qr-title"><h2 id="qr-title">Send ${first} their QR again</h2>
        ${person.endsIn < 0 ? `<p class="note">This plan has ended. The QR still works, but the gate will ask ${first} to see the front desk.</p>` : ""}
        <div class="code">${qrSvg(person.code, `Check-in QR code for ${person.name}`)}</div>
        ${shareBlock(person, "resend")}
        <button class="link" data-replace>Replace this QR</button></section>
    </div>`;
}

// For a member who came without their phone.
function deskCheckIn(person) {
  const data = readData(), first = person.name.split(" ")[0];
  const last = data.checkins.find((c) => c.id === person.id && !c.flag);
  if (statusOf(data, person).kind === "bad") return toast(`${first}'s plan has ended. Renew it first.`);
  if (last && demoMinutes(data) - last.at < GYMS[gymId].rules.repeatScanHours * 60) return toast(`${first} already checked in at ${clock(last.at)}`);
  checkIn(person.code);
  paint(); toast(`${first} is checked in`);
}

function openEdit(person) {
  sheet.innerHTML = `<form novalidate autocomplete="off"><h2 id="sheet-title">Edit details</h2>
    <label class="field" for="edit-name">Full name</label><input class="text" id="edit-name" maxlength="60" value="${esc(person.name)}" aria-describedby="edit-name-error"><p class="error" id="edit-name-error"></p>
    <label class="field" for="edit-phone">WhatsApp number</label><div class="phone"><span aria-hidden="true">+91</span><input class="text num" id="edit-phone" type="tel" maxlength="17" value="${person.phone || ""}" aria-describedby="edit-phone-error"></div><p class="error" id="edit-phone-error"></p>
    <div class="sheet-acts">${CANCEL}<button class="btn main">Save</button></div></form>`;
  sheet.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const name = cleanName($("edit-name").value), phone = cleanPhone($("edit-phone").value);
    const problems = { "edit-name": nameProblem(name), "edit-phone": !$("edit-phone").value.trim() && !person.phone ? "" : phoneProblem(phone) };
    for (const id in problems) { $(`${id}-error`).textContent = problems[id]; $(id).setAttribute("aria-invalid", !!problems[id]); }
    const wrong = Object.keys(problems).find((id) => problems[id]);
    if (wrong) return $(wrong).focus();
    const data = readData(), saved = data.people.find((p) => p.id === person.id);
    saved.name = name;
    if (phone) saved.phone = phone;
    // Their name also appears on what they paid, owe and were given.
    for (const list of [data.due, data.payments, data.discounts]) list.filter((x) => x.id === person.id).forEach((x) => { x.name = name; });
    saveData(data);
    sheet.close(); paint(); toast("Details saved");
  };
  sheet.showModal();
}

function openReplace(person) {
  const first = person.name.split(" ")[0];
  sheet.innerHTML = `<form><h2 id="sheet-title">Replace ${first}'s QR?</h2><p class="sub">The old QR and link stop working straight away. Send ${first} the new one before their next visit.</p>
    <div class="sheet-acts">${CANCEL}<button class="btn main">Replace QR</button></div></form>`;
  sheet.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const data = readData();
    data.people.find((p) => p.id === person.id).code = newCode(data);
    saveData(data);
    sheet.close(); paint(); toast("New QR ready to send");
  };
  sheet.showModal();
}

function paint() {
  const gym = GYMS[gymId];
  $("list-view").hidden = !!profileId;
  $("profile").hidden = !profileId;
  if (profileId) return paintProfile();
  document.title = `Members · ${gym.name}`;
  $("gym").textContent = gym.name;
  $("mark").textContent = gym.mark;
  paintList();
}

$("search").addEventListener("input", () => { remember(); paintList(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest("button, [data-back]");
  if (!b) return;
  if (b.dataset.show) { show = b.dataset.show; remember(); paintList(); document.querySelector(`[data-show="${show}"]`).focus(); }
  else if (b.dataset.pay) openPay(profileId, b.dataset.pay, () => { paint(); $("person").focus({ preventScroll: true }); });
  else if ("back" in b.dataset) {
    // Go back to the list as it was left, search included.
    if (document.referrer.split("?")[0] === location.href.split("?")[0] && window.history.length > 1) { e.preventDefault(); window.history.back(); }
  } else if (profileId && $("profile").contains(b)) {
    const person = readData().people.find((p) => p.id === profileId);
    if ("checkin" in b.dataset) deskCheckIn(person);
    else if ("edit" in b.dataset) openEdit(person);
    else if ("replace" in b.dataset) openReplace(person);
    else shareClick(b, person);
  }
});

repaint = paint;
paintDemoBar(); paint();
