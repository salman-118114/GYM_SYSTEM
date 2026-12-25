let data = readData();
const hourName = (h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
// Running total for each day of a month: [day 1, days 1-2, days 1-3, ...]
const running = (days) => days.reduce((out, n) => [...out, (out.at(-1) || 0) + n], []);
const thisMonth = () => running([...data.thisMonth, sum(data.payments)]);

function renderTiles() {
  const today = sum(data.payments);
  const gap = today - data.thisMonth.at(-1);
  const active = data.people.filter((p) => p.endsIn >= 0).length, expiring = LISTS.expiring(data);
  const left = data.members.plansEnded - data.members.renewed;
  const oldest = Math.max(0, ...data.due.map((m) => m.days));
  $("tiles").innerHTML = `
    <div class="tile full"><h2>Collected today</h2><p class="value">${rupees(today)}</p>
      <p>${gap ? `<span class="${gap > 0 ? "up" : "down"}">${rupees(Math.abs(gap))} ${gap > 0 ? "more" : "less"}</span> than yesterday` : "Same as yesterday"}</p>
      <dl class="split">${MODES.map((mode) => `<div><dt>${mode}</dt><dd>${rupees(sum(data.payments.filter((p) => p.mode === mode)))}</dd></div>`).join("")}</dl><a class="link" href="cash.html">${data.closings[0]?.day === TODAY.getDate() ? "Cash is closed for today" : "Close the cash drawer"}</a></div>
    <div class="tile"><h2>Pending dues</h2><p class="value">${rupees(sum(data.due))}</p>
      <p>${data.due.length ? `${plural(data.due.length, "member")}, oldest ${plural(oldest, "day")} late` : "Everyone has paid"}</p><button class="link" data-goto="due">See who owes</button></div>
    <div class="tile"><h2>Renewals due</h2><p class="value">${rupees(sum(expiring))}</p>
      <p>${plural(expiring.length, "plan")} ending in 7 days</p><button class="link" data-goto="expiring">See whose</button></div>
    <div class="tile full"><h2>Active members</h2><p class="value">${active}</p>
      <p><span class="${data.members.joined >= left ? "up" : "down"}">${Math.abs(data.members.joined - left)} ${data.members.joined >= left ? "more" : "fewer"}</span> than at the start of ${monthName(0)}</p></div>`;
}

function renderMonth() {
  const now = thisMonth(), before = running(data.lastMonth);
  const total = now.at(-1), gap = total - before[now.length - 1];
  $("month-total").textContent = rupees(total);
  $("month-note").innerHTML = `<span class="num ${gap >= 0 ? "up" : "down"}">${rupees(Math.abs(gap))} ${gap >= 0 ? "ahead of" : "behind"}</span> ${monthName(1)} at the same date`;
  $("month-table").innerHTML = `<table class="num"><thead><tr><th scope="col">Date</th><th scope="col">${monthName(0)}</th><th scope="col">${monthName(1)}</th></tr></thead><tbody>${
    data.lastMonth.map((n, i) => { const t = [...data.thisMonth, sum(data.payments)][i]; return `<tr><th scope="row">${i + 1}</th><td>${t === undefined ? "" : rupees(t)}</td><td>${rupees(n)}</td></tr>`; }).join("")}</tbody></table>`;

  const spent = sum(data.expenses), byType = {};
  for (const x of data.expenses) byType[x.type] = (byType[x.type] || 0) + x.amount;
  $("profit").textContent = (total < spent ? "−" : "") + rupees(Math.abs(total - spent));
  $("sums").innerHTML = `<div class="strong"><dt>Collected</dt><dd>${rupees(total)}</dd></div>` +
    Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([type, amount]) => `<div><dt>${type}</dt><dd>−${rupees(amount)}</dd></div>`).join("");
  drawMonth();
}

function drawMonth() {
  const box = $("month-chart"), W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  const now = thisMonth(), before = running(data.lastMonth);
  const pad = { l: 46, r: 14, t: 24, b: 26 }, step = 50000;
  const top = Math.ceil(Math.max(...now, ...before) / step) * step;
  const x = (i) => pad.l + (i / (before.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => H - pad.b - (v / top) * (H - pad.t - pad.b);
  const path = (values) => "M" + values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L");
  const short = (v) => (v >= 100000 ? `₹${v / 100000}L` : v ? `₹${v / 1000}k` : "0");
  let grid = "";
  for (let v = 0; v <= top; v += step) grid += `<line class="gridline" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 4}">${short(v)}</text>`;
  for (const day of [1, 10, 20, before.length]) grid += `<text x="${x(day - 1)}" y="${H - 6}" text-anchor="middle">${day}</text>`;
  const end = now.length - 1;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="Running total by date. ${monthName(0)} is at ${rupees(now[end])}. ${monthName(1)} was at ${rupees(before[end])} on the same date and finished at ${rupees(before.at(-1))}. Use arrow keys to read each day.">
    ${grid}<path class="before" d="${path(before)}"/><path class="now" d="${path(now)}"/>
    <text class="label" x="${x(end) - 12}" y="${y(now[end]) - 6}" text-anchor="end">${monthName(0)}</text>
    <text x="${W - pad.r}" y="${y(before.at(-7)) + 40}" text-anchor="end">${monthName(1)}</text>
    <line class="cross" y1="${pad.t}" y2="${H - pad.b}" visibility="hidden"/><circle class="dot" r="5" cx="${x(end)}" cy="${y(now[end])}"/></svg>`;

  const svg = box.firstElementChild, cross = svg.querySelector(".cross"), dot = svg.querySelector(".dot");
  let day = end;
  const show = (i) => {
    day = Math.max(0, Math.min(before.length - 1, i));
    const known = day <= end, value = known ? now[day] : before[day];
    cross.setAttribute("x1", x(day)); cross.setAttribute("x2", x(day)); cross.setAttribute("visibility", "visible");
    dot.setAttribute("cx", x(Math.min(day, end))); dot.setAttribute("cy", y(now[Math.min(day, end)]));
    const r = svg.getBoundingClientRect();
    tip(`Up to day ${day + 1}${known ? `\n${monthName(0)}: ${rupees(now[day])}` : ""}\n${monthName(1)}: ${rupees(before[day])}`, r.left + x(day), r.top + y(value));
  };
  const hide = () => { cross.setAttribute("visibility", "hidden"); dot.setAttribute("cx", x(end)); dot.setAttribute("cy", y(now[end])); $("tip").hidden = true; };
  svg.onpointermove = svg.onpointerdown = (e) => show(Math.round(((e.clientX - svg.getBoundingClientRect().left - pad.l) / (W - pad.l - pad.r)) * (before.length - 1)));
  svg.onpointerleave = svg.onblur = hide;
  svg.onkeydown = (e) => { const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (move) { e.preventDefault(); show(day + move); } };
}

function tip(text, left, top) {
  const t = $("tip");
  t.textContent = text; t.hidden = false;
  t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, left - t.offsetWidth / 2)) + "px";
  t.style.top = Math.max(8, top - t.offsetHeight - 14) + "px";
}

function renderMembers() {
  const { joined, plansEnded, renewed, lastMonthRenewalRate } = data.members;
  const rate = Math.round((renewed / plansEnded) * 100);
  $("members-note").innerHTML = `<strong class="num">${rate}%</strong> renewed when their plan ended, ${rate >= lastMonthRenewalRate ? "up" : "down"} from ${lastMonthRenewalRate}% in ${monthName(1)}`;
  $("trio").innerHTML = [["Joined", joined], ["Renewed", renewed], ["Left", plansEnded - renewed]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  const plans = planCounts(data), most = Math.max(1, ...plans.map((p) => p.count));
  $("plans").innerHTML = plans.map((p) => `<li><span>${p.name}</span><b>${p.count}</b><i style="width:${(p.count / most) * 100}%"></i></li>`).join("");
}

function renderDiscounts() {
  const all = data.discounts;
  $("off-total").textContent = rupees(sum(all));
  $("off-note").textContent = all.length ? `${plural(all.length, "discount")} given. Money collected above is what members paid after these.` : "No discounts given yet.";
  const rows = (items) => `<ul>${items.map((d) => `<li class="row off-row"><div class="who"><strong>${d.name}</strong><span>${d.plan} ${d.on}, ${onDay(d.day)}</span></div>
    <div class="off-what"><b class="num">${rupees(d.amount)} off</b><span>${esc(d.reason)}</span></div></li>`).join("")}</ul>`;
  $("off-list").innerHTML = rows(all.slice(0, 4)) + (all.length > 4 ? `<details><summary>See ${all.length - 4} more</summary>${rows(all.slice(4))}</details>` : "");
}

function renderWork() {
  const waiting = [...data.due, ...LISTS.expiring(data)];
  $("risk").innerHTML = waiting.length
    ? `<strong class="num">${rupees(sum(waiting))}</strong> to bring in from ${plural(new Set(waiting.map((m) => m.id)).size, "member")}`
    : "Nothing left to collect. Good day.";
  follow.paint();
}

function renderDesk() {
  const { from, counts } = data.hours;
  const most = Math.max(...counts), peak = from + counts.indexOf(most);
  $("count").textContent = counts.reduce((a, b) => a + b, 0);
  $("busy").textContent = `Busiest from ${hourName(peak)} to ${hourName(peak + 1)}, with ${most} people`;
  $("hours").innerHTML = counts.map((n, i) => {
    const words = `${hourName(from + i)}: ${n === null ? "not yet" : plural(n, "check-in")}`;
    return `<div role="img" aria-label="${words}" data-tip="${words}"><i style="height:${((n || 0) / most) * 100}px"></i><span>${[6, 12, 18].includes(from + i) ? hourName(from + i) : ""}</span></div>`;
  }).join("");
  $("checkins").innerHTML = data.checkins.slice(0, 5).map((c) => {
    const person = data.people.find((p) => p.id === c.id);
    const { kind, text } = c.flag === "repeat" ? { kind: "warn", text: "Scanned again" } : statusOf(data, person);
    return `<li class="row"><span class="avatar" aria-hidden="true">${initials(person.name)}</span><div class="who"><strong>${person.name}</strong><span>${clock(c.at)}</span></div><span class="state ${kind} num">${text}</span></li>`;
  }).join("");
}

function render() {
  const gym = GYMS[gymId];
  document.title = `Today · ${gym.name}`;
  $("gym").textContent = gym.name;
  $("mark").textContent = gym.mark;
  $("date").textContent = TODAY.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  renderTiles(); renderMonth(); renderWork(); renderDesk(); renderMembers(); renderDiscounts();
}

const follow = setupFollowUp(["due", "expiring", "absent"], () => { data = readData(); render(); });
document.addEventListener("click", (e) => {
  const list = e.target.closest("[data-goto]")?.dataset.goto;
  if (!list) return;
  follow.open(list);
  $("work").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});

$("hours").addEventListener("pointerover", (e) => {
  const bar = e.target.closest("[data-tip]");
  if (!bar) return;
  const r = bar.querySelector("i").getBoundingClientRect();
  tip(bar.dataset.tip, r.left + r.width / 2, r.top);
});
$("hours").addEventListener("pointerleave", () => { $("tip").hidden = true; });

repaint = (why) => {
  const before = data.checkins[0];
  data = readData();
  render();
  // Tell staff straight away when a scan needs them.
  const latest = data.checkins[0];
  if (why === "other-tab" && latest.flag && latest.at !== before.at) {
    const { name } = data.people.find((p) => p.id === latest.id);
    toast(latest.flag === "expired" ? `${name} is at the gate with an expired plan` : `${name}'s QR was scanned again`);
  }
};

paintDemoBar();
render();
new ResizeObserver(drawMonth).observe($("month-chart"));
