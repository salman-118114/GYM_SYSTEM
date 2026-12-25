function paint() {
  const data = readData(), gym = GYMS[gymId], today = drawer(data);
  const closed = data.closings[0]?.day === today.day;
  const spentToday = sum(data.expenses.filter((x) => x.day === today.day));
  const items = [
    ["cash.html", "Cash closing", closed ? "Closed for today" : "Count the drawer at the end of the day"],
    ["expenses.html", "Expenses", spentToday ? `${rupees(spentToday)} spent today` : "Nothing spent today"],
    ["reports.html", "Reports", `${monthName(0)} compared with ${monthName(1)}`, true],
    ["settings.html", "Settings", "Plans, prices, rules and messages", true]
  ];
  document.title = `More · ${gym.name}`;
  $("page").innerHTML = pageHead("More", esc(gym.name)) + `<div class="menu">${items.filter(([, , , owner]) => !owner || role === "owner").map(([url, name, note]) =>
    `<a href="${url}"><strong>${name}</strong><span class="num">${note}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>`).join("")}</div>`;
}
repaint = paint;
paintDemoBar(); paint();
