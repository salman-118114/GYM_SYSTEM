// Lowering the price, with a reason. Used when a member joins and when they renew.
// There is no staff login yet, so a discount records what and why, but not who gave it.
const DISCOUNT_FIELDS = `
  <button type="button" class="link off-toggle" id="off-toggle" aria-expanded="false" aria-controls="off-fields">Give a discount</button>
  <div class="off-fields" id="off-fields" hidden>
    <div class="field money"><label for="off-price">New price (₹)</label>
      <input class="num" id="off-price" inputmode="numeric" maxlength="9" autocomplete="off" aria-describedby="off-price-error off-saved"></div>
    <p class="error" id="off-price-error"></p><p class="note num" id="off-saved" role="status"></p>
    <fieldset aria-describedby="off-reason-error"><legend>Reason</legend><div class="choices reasons" id="off-reasons"></div></fieldset>
    <div id="off-other-box" hidden><label class="field" for="off-other">What is it for?</label>
      <input class="text" id="off-other" maxlength="60" autocomplete="off" aria-describedby="off-reason-error"></div>
    <p class="error" id="off-reason-error"></p>
  </div>`;

// fullPrice() gives the normal price, or undefined before a plan is chosen.
// onPrice(now, before) runs whenever the price to pay changes.
function setupDiscount(box, fullPrice, onPrice) {
  box.innerHTML = DISCOUNT_FIELDS;
  const open = () => !$("off-fields").hidden;
  const typed = () => $("off-price").value.replace(/[,\s]/g, "");
  const picked = () => box.querySelector("[name=off-reason]:checked")?.value;
  const reason = () => (picked() === "Other" ? $("off-other").value.trim().replace(/\s+/g, " ") : picked()) || "";
  const goodPrice = () => /^\d+$/.test(typed()) && Number(typed()) >= 1 && Number(typed()) < fullPrice();
  const price = () => (open() && goodPrice() ? Number(typed()) : fullPrice());
  let before = fullPrice();

  function changed() {
    const now = price(), full = fullPrice();
    $("off-saved").textContent = full && now < full ? `${rupees(full - now)} off the usual ${rupees(full)}` : "";
    onPrice(now, before);
    before = now;
  }
  function paintReasons() {
    const kept = picked();
    $("off-reasons").innerHTML = [...GYMS[gymId].discountReasons, "Other"].map((r) =>
      `<label><input type="radio" name="off-reason" value="${esc(r)}" ${r === kept ? "checked" : ""}>${esc(r)}</label>`).join("");
    $("off-other-box").hidden = picked() !== "Other";
  }
  function setError(id, inputs, text) {
    $(id).textContent = text;
    for (const input of inputs) text ? input.setAttribute("aria-invalid", "true") : input.removeAttribute("aria-invalid");
  }
  const reasonInputs = () => [...box.querySelectorAll("[name=off-reason]"), $("off-other")];
  function clearErrors() { setError("off-price-error", [$("off-price")], ""); setError("off-reason-error", reasonInputs(), ""); }
  function show(on) {
    $("off-fields").hidden = !on;
    $("off-toggle").setAttribute("aria-expanded", on);
    $("off-toggle").textContent = on ? "Remove discount" : "Give a discount";
    if (!on) {
      $("off-price").value = $("off-other").value = "";
      box.querySelectorAll("[name=off-reason]").forEach((r) => { r.checked = false; });
      $("off-other-box").hidden = true;
      clearErrors();
    }
  }

  $("off-toggle").onclick = () => { show(!open()); changed(); if (open()) $("off-price").focus(); };
  $("off-price").oninput = () => { setError("off-price-error", [$("off-price")], ""); changed(); };
  $("off-other").oninput = () => setError("off-reason-error", reasonInputs(), "");
  $("off-reasons").onchange = () => {
    setError("off-reason-error", reasonInputs(), "");
    $("off-other-box").hidden = picked() !== "Other";
    if (picked() === "Other") $("off-other").focus();
  };
  paintReasons();

  return {
    price, paintReasons,
    value: () => (open() ? { price: price(), reason: reason() } : null),
    // Shows any errors and returns the first field to fix.
    check() {
      if (!open()) return;
      const full = fullPrice();
      const priceText = !full || goodPrice() ? "" : `Enter a whole price from ₹1 to ${rupees(full - 1)}.`;
      const reasonText = !picked() ? "Choose a reason." : reason().length < 3 ? "Say what the discount is for." : "";
      setError("off-price-error", [$("off-price")], priceText);
      setError("off-reason-error", picked() === "Other" ? [$("off-other")] : reasonInputs(), reasonText);
      return priceText ? $("off-price") : reasonText ? (picked() ? $("off-other") : reasonInputs()[0]) : undefined;
    },
    // A price agreed for one plan must never carry over to another.
    planChanged() { $("off-price").value = ""; setError("off-price-error", [$("off-price")], ""); changed(); },
    reset() { show(false); before = fullPrice(); $("off-saved").textContent = ""; }
  };
}
