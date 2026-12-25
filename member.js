// The member's personal page. The link holds only a random code, and so does the QR.
const code = new URLSearchParams(location.search).get("m");

function paint() {
  const data = readData(), gym = GYMS[gymId];
  const head = `<header class="top"><div class="mark" aria-hidden="true">${esc(gym.mark)}</div><p class="gym-name">${esc(gym.name)}</p></header>`;
  const person = data.people.find((p) => p.code === code);

  if (!person) {
    $("pass").innerHTML = head + (code
      ? `<h1>This pass isn't valid</h1><p class="lead">It may have been replaced. Ask the front desk for a new link.</p><p class="note">Demo: a member added on another device can't be opened here.</p>`
      : `<h1>Open a member's page</h1><p class="lead">Demo list. Each real member would get only their own link on WhatsApp.</p>
        <ul class="people">${data.people.filter((p) => p.id < 100 || p.phone).map((p) => {
          const s = statusOf(data, p);
          return `<li><a href="member.html?m=${p.code}&gym=${gymId}"><span class="avatar" aria-hidden="true">${initials(p.name)}</span><span>${p.name}</span><span class="state ${s.kind} num">${s.text}</span></a></li>`;
        }).join("")}</ul>`);
    return;
  }

  const due = data.due.find((m) => m.id === person.id);
  const date = dateAfter(data, person.endsIn);
  const over = person.endsIn < 0;
  const note = over ? "Your plan has ended. Renew at the front desk to keep training."
    : due ? "You have a pending payment. You can pay at the front desk."
    : person.endsIn <= 7 ? `Your plan ends ${endsWhen(person.endsIn)}. Renew at the front desk.` : "";

  $("pass").innerHTML = `${head}
    <h1>Hi ${person.name.split(" ")[0]}</h1>
    <p class="lead">Show this at the gate to check in.</p>
    <div class="code">${qrSvg(person.code, "Your check-in QR code")}</div>
    <p class="note">Turn your screen brightness up if it doesn't scan. This pass is only for you.</p>
    ${note ? `<p class="alert ${over ? "bad" : "warn"}">${note}</p>` : ""}
    <dl class="sums num"><div><dt>Plan</dt><dd>${person.plan}</dd></div>
      <div><dt>${over ? "Ended on" : "Valid until"}</dt><dd>${date}</dd></div>
      <div><dt>Pending payment</dt><dd>${due ? rupees(due.amount) : "None"}</dd></div></dl>`;
}

// Keep the phone awake while the pass is on screen, where the browser allows it.
const stayAwake = () => { if (code && document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {}); };
document.addEventListener("visibilitychange", stayAwake);

repaint = paint;
paintDemoBar(); paint(); stayAwake();
