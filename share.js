// Sending a member their QR: used right after joining and from their profile.
const passLink = (person) => new URL(`member.html?m=${person.code}&gym=${gymId}`, location.href).href;

// `message` is the name of a template in gyms.js.
function shareBlock(person, message) {
  const gym = GYMS[gymId], link = passLink(person);
  const text = fill(gym.messages[message], { first: person.name.split(" ")[0], gym: gym.name, plan: person.plan.toLowerCase(), date: dateAfter(readData(), person.endsIn), link });
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const shown = esc(link);
  const notes = [
    person.phone ? "" : "No number is saved, so WhatsApp will ask who to send it to.",
    local ? "Demo: this link opens only on this computer. To try it on a phone, send the QR image."
      : person.id < 100 && !person.phone ? "WhatsApp opens with this message ready. You press send."
      : "Demo: changes stay in this browser, so this link won't open on another phone. Send the QR image instead."
  ].filter(Boolean).join(" ");
  return `<p class="message">${esc(text).replace(shown, `<span class="url">${shown}</span>`)}</p>
    <div class="share-acts"><a class="btn main" href="${waLink(person, text)}" target="_blank" rel="noopener noreferrer">Open in WhatsApp</a>
      <button class="btn soft" data-save>Save QR image</button><button class="btn soft" data-copy>Copy link</button></div>
    <p class="note">${notes}</p>`;
}

async function shareClick(button, person) {
  if ("save" in button.dataset) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await qrImage(person, GYMS[gymId].name));
    a.download = `${person.name.toLowerCase().replace(/[ .'’]+/g, "-")}-qr.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast("QR image saved");
  } else if ("copy" in button.dataset) {
    try { await navigator.clipboard.writeText(passLink(person)); toast("Link copied"); }
    catch { toast("Couldn't copy. Select the link in the message instead."); }
  }
}
