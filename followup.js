// The list of members to remind, collect from or renew. The dashboard shows three tabs, the Dues page four.
const FOLLOW = {
  due: ["Dues", "Everyone has paid up.", (m) => [m.days ? `${plural(m.days, "day")} late` : "Balance from today", m.days > 7 ? "bad" : "warn"]],
  expiring: ["Expiring", "No plans ending this week.", (m) => [`Ends ${endsWhen(m.days)}`, m.days < 2 ? "warn" : ""]],
  ended: ["Ended", "Nobody has left.", (m) => [`Ended ${plural(m.days, "day")} ago`, ""]],
  absent: ["Absent", "Everyone has been in recently.", (m) => [`Last visit ${plural(m.days, "day")} ago`, ""]]
};

// Draws into #tabs, #panel and #list. `changed` runs after anything is saved.
function setupFollowUp(keys, changed) {
  let tab = keys[0];
  const focusTab = () => $(`tab-${tab}`).focus({ preventScroll: true });

  function paint() {
    const data = readData();
    $("tabs").innerHTML = keys.map((key) =>
      `<button role="tab" id="tab-${key}" data-tab="${key}" aria-controls="panel" aria-selected="${key === tab}" tabindex="${key === tab ? 0 : -1}"><b>${LISTS[key](data).length}</b>${FOLLOW[key][0]}</button>`).join("");
    $("tabs").style.gridTemplateColumns = `repeat(${keys.length}, 1fr)`;
    $("panel").setAttribute("aria-labelledby", `tab-${tab}`);
    $("list").innerHTML = LISTS[tab](data).map((m) => {
      const sent = data.reminded.includes(`${tab}-${m.id}`), [text, tone] = FOLLOW[tab][2](m);
      const pay = tab === "absent" ? "" : `<button class="btn main" data-pay="${m.id}" aria-label="${tab === "due" ? "Collect from" : "Renew"} ${m.name}">${tab === "due" ? "Collect" : "Renew"}</button>`;
      return `<li class="row"><span class="avatar" aria-hidden="true">${initials(m.name)}</span>
        <div class="who"><strong><a href="members.html?id=${m.id}">${m.name}</a></strong><span>${m.plan} · </span><span class="${tone}">${text}</span></div>
        <span class="amount num">${tab === "absent" ? "" : rupees(m.amount)}</span>
        <div class="acts"><button class="btn soft ${sent ? "done" : ""}" data-remind="${m.id}" aria-label="${sent ? "Reminded" : "Remind"} ${m.name}">${sent ? "Reminded" : "Remind"}</button>${pay}</div></li>`;
    }).join("") || `<li class="empty">${FOLLOW[tab][1]}</li>`;
  }

  function remind(id) {
    const key = tab, gym = GYMS[gymId], data = readData();
    const m = LISTS[key](data).find((x) => x.id === id), person = data.people.find((p) => p.id === id);
    if (!m) return paint();
    const first = m.name.split(" ")[0];
    const text = fill(gym.messages[key], { first, gym: gym.name, plan: m.plan.toLowerCase(), amount: m.amount.toLocaleString("en-IN"), days: m.days, when: endsWhen(m.days), date: dateAfter(data, person.endsIn) });
    sheet.innerHTML = `<h2 id="sheet-title">Remind ${m.name}</h2><p class="sub">WhatsApp message</p><p class="message">${esc(text)}</p>
      <p class="note">${person.phone ? "WhatsApp opens with this message ready. You press send." : "No number is saved, so WhatsApp will ask who to send it to."}</p>
      <div class="sheet-acts">${CANCEL}<a class="btn main" data-send href="${waLink(person, text)}" target="_blank" rel="noopener noreferrer">Open in WhatsApp</a></div>`;
    sheet.querySelector("[data-send]").onclick = () => setTimeout(() => { // let the link open first
      const fresh = readData();
      if (!fresh.reminded.includes(`${key}-${id}`)) fresh.reminded.push(`${key}-${id}`);
      saveData(fresh);
      sheet.close(); changed();
      toast(`${first} marked as reminded`);
      $("list").querySelector(`[data-remind="${id}"]`)?.focus();
    });
    sheet.showModal();
  }

  document.addEventListener("click", (e) => {
    const d = e.target.closest("button")?.dataset;
    if (!d) return;
    if (d.tab) { tab = d.tab; paint(); focusTab(); }
    else if (d.remind) remind(Number(d.remind));
    else if (d.pay) openPay(Number(d.pay), tab === "due" ? "due" : "renew", () => { changed(); focusTab(); });
  });
  $("tabs").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    tab = keys[(keys.indexOf(tab) + step + keys.length) % keys.length];
    paint(); focusTab();
  });
  return { paint, open(key) { tab = key; paint(); focusTab(); } };
}
