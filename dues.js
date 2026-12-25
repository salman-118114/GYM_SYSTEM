// Everyone who owes money, is about to end, has ended or has stopped coming.
const follow = setupFollowUp(["due", "expiring", "ended", "absent"], paint);
function paint() {
  const data = readData(), gym = GYMS[gymId], waiting = [...data.due, ...LISTS.expiring(data)];
  document.title = `Dues · ${gym.name}`;
  $("head").innerHTML = pageHead("Dues and renewals", waiting.length
    ? `<strong class="num">${rupees(sum(waiting))}</strong> to bring in: ${rupees(sum(data.due))} owed and ${rupees(sum(LISTS.expiring(data)))} in renewals` : "Nothing left to collect");
  follow.paint();
}
repaint = paint;
paintDemoBar(); paint();
