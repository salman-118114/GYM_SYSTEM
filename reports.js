// The owner's month, next to last month. The same figures can be saved for the accountant.
function figures() {
  const data = readData(), { report, members } = data, before = report.lastMonth;
  const collected = sum(data.payments) + data.thisMonth.reduce((a, b) => a + b, 0), spent = sum(data.expenses);
  const collectedBefore = data.lastMonth.reduce((a, b) => a + b, 0), spentBefore = Object.values(before.expenses).reduce((a, b) => a + b, 0);
  const share = (part, whole) => `${Math.round((part / whole) * 100)}%`;
  const byReason = {};
  for (const d of data.discounts) byReason[d.reason] = (byReason[d.reason] || 0) + d.amount;
  return {
    data,
    compare: [
      ["Collected", collected, collectedBefore, rupees], ["Expenses", spent, spentBefore, rupees], ["Profit", collected - spent, collectedBefore - spentBefore, (n) => (n < 0 ? "−" : "") + rupees(Math.abs(n))],
      ["Members joined", members.joined, before.joined, String], ["Members renewed", members.renewed, before.renewed, String],
      ["Members left", members.plansEnded - members.renewed, before.plansEnded - before.renewed, String],
      ["Renewed when their plan ended", share(members.renewed, members.plansEnded), share(before.renewed, before.plansEnded), String]
    ],
    modes: MODES.map((m) => [m, report.modesBeforeToday[m] + sum(data.payments.filter((p) => p.mode === m))]),
    visits: Object.entries(report.visitsByWeekday),
    plans: planCounts(data).map((p) => [p.name, p.count]),
    discounts: Object.entries(byReason).sort((a, b) => b[1] - a[1])
  };
}

const bars = (rows, show) => { const most = Math.max(1, ...rows.map((r) => r[1])); return `<ul class="bars num">${rows.map(([name, n]) => `<li><span>${esc(name)}</span><b>${show(n)}</b><i style="width:${(n / most) * 100}%"></i></li>`).join("")}</ul>`; };

function paint() {
  const gym = GYMS[gymId];
  document.title = `Reports · ${gym.name}`;
  if (ownerOnly("Reports")) return;
  const f = figures(), busiest = f.visits.reduce((a, b) => (b[1] > a[1] ? b : a));
  $("page").innerHTML = pageHead("Reports", `${monthName(0)} so far, up to ${onDay(TODAY.getDate())}`, "more.html") + `<div class="stack">
    <section class="card" aria-labelledby="c-title"><h2 id="c-title">This month and last month</h2><p class="note">${monthName(0)} isn't finished, so expect some numbers to rise.</p>
      <table class="compare num"><thead><tr><th scope="col"><span class="sr">Figure</span></th><th scope="col">${monthName(0)} so far</th><th scope="col">${monthName(1)}, full</th></tr></thead>
      <tbody>${f.compare.map(([name, now, before, show]) => `<tr><th scope="row">${name}</th><td>${show(now)}</td><td>${show(before)}</td></tr>`).join("")}</tbody></table></section>
    <div class="halves">
      <section class="card" aria-labelledby="m-title"><h2 id="m-title">How members paid</h2>${bars(f.modes, rupees)}</section>
      <section class="card" aria-labelledby="v-title"><h2 id="v-title">Usual visits by day</h2><p class="note">${busiest[0]} is the busiest.</p>${bars(f.visits, String)}</section>
      <section class="card" aria-labelledby="p-title"><h2 id="p-title">Active members by plan</h2>${bars(f.plans, String)}</section>
      <section class="card" aria-labelledby="d-title"><h2 id="d-title">Discounts by reason</h2>${f.discounts.length ? bars(f.discounts, rupees) : `<p class="empty">No discounts given.</p>`}</section>
    </div>
    <div class="share-acts end no-print"><button class="btn main" id="csv">Download for Excel</button><button class="btn soft" id="print">Print</button></div></div>`;
  $("csv").onclick = download;
  $("print").onclick = () => print();
}

// Excel runs cells that start with = + - or @ as formulas, so text typed by staff gets a ' in front.
const cell = (v) => { const t = typeof v === "string" && /^[=+\-@\t]/.test(v) ? `'${v}` : String(v); return `"${t.replace(/"/g, '""')}"`; };
function csvText() {
  const { data, compare, modes, plans } = figures(), gym = GYMS[gymId];
  const lines = [[gym.name], [`${monthName(0)} so far, up to ${onDay(TODAY.getDate())}`], [], ["Figure", monthName(0), monthName(1)], ...compare.map(([n, a, b]) => [n, a, b]),
    [], ["Paid by", "Amount"], ...modes, [], ["Plan", "Active members"], ...plans,
    [], ["Date", "Collected"], ...[...data.thisMonth, sum(data.payments)].map((n, i) => [onDay(i + 1), n]),
    [], ["Date", "Expense", "Note", "Paid by", "Amount"], ...data.expenses.map((x) => [onDay(x.day), x.type, x.note, x.mode, x.amount]),
    [], ["Date", "Discount for", "Plan", "Reason", "Amount off"], ...data.discounts.map((d) => [onDay(d.day), d.name, d.plan, d.reason, d.amount]),
    [], ["Date", "Cash counted", "Should be", "Difference", "Reason"], ...data.closings.map((c) => { const e = c.opening + c.cashIn - c.cashOut; return [onDay(c.day), c.counted, e, c.counted - e, c.reason]; })];
  return "\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n"); // the first character makes Excel read ₹ and names correctly
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csvText()], { type: "text/csv" }));
  a.download = `${GYMS[gymId].name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}-${readData().today.slice(0, 7)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast("Report saved");
}
repaint = paint;
paintDemoBar(); paint();
