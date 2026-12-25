// Public screen: first name only, and never the reason someone is sent to the desk.
const ICONS = { good: "M5 12.500l4.500 4.500L19 7.500", warn: "M12 5v9M12 18.500v.5", bad: "M7 7l10 10M17 7L7 17" };
const SHOW_MS = 4000;
const DESK = "Please see the front desk";
let hideTimer, lastCode = "", lastSeen = 0, shownAt = 0;

function resultFor({ outcome, person, lastAt }) {
  const first = person?.name.split(" ")[0];
  return {
    good: ["good", `Welcome, ${first}`, "You're checked in. Have a good session."],
    warn: ["warn", `Welcome, ${first}`, `You're checked in. ${DESK} when you have a minute.`],
    repeat: ["warn", `Hi ${first}`, `You already checked in at ${clock(lastAt)}. If that wasn't you, please tell the front desk.`],
    bad: ["bad", `Hi ${first}`, `${DESK} before you go in.`],
    unknown: ["bad", "QR not recognised", `${DESK} for help.`]
  }[outcome];
}

function scan(code) {
  const seenAt = Date.now();
  const held = code === lastCode && seenAt - lastSeen < 3000; // same phone still in view
  if (held) { lastSeen = seenAt; return; }
  if (seenAt - shownAt < 1200) return;                        // let the last person read theirs
  lastCode = code; lastSeen = shownAt = seenAt;

  const result = checkIn(code);
  const [kind, title, text] = resultFor(result);
  const box = $("result");
  box.className = `result show ${kind}`;
  box.innerHTML = `<div class="face" aria-hidden="true">${result.person ? initials(result.person.name) : "?"}<svg viewBox="0 0 24 24"><path d="${ICONS[kind]}"/></svg></div><div><p class="title">${title}</p><p class="text">${text}</p></div>`;
  beep(kind);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { box.className = "result"; box.innerHTML = ""; }, SHOW_MS);
}

// One high note for yes, two middle notes for see the desk, one low note for stop.
let audio;
function beep(kind) {
  try {
    audio ||= new AudioContext();
    audio.resume();
    const notes = { good: [880], warn: [600, 600], bad: [220] }[kind];
    notes.forEach((hz, i) => {
      const tone = audio.createOscillator(), volume = audio.createGain();
      const at = audio.currentTime + i * 0.2, length = kind === "bad" ? 0.45 : 0.14;
      tone.frequency.value = hz;
      volume.gain.setValueAtTime(0.2, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + length);
      tone.connect(volume).connect(audio.destination);
      tone.start(at); tone.stop(at + length);
    });
  } catch {} // sound is a bonus; the screen still shows the result
}

// Camera frames are read on this device and are never saved or sent.
const video = $("video");
const canvas = document.createElement("canvas");
const pen = canvas.getContext("2d", { willReadFrequently: true });
let stream;

function readFrame() {
  if (!stream) return;
  if (video.readyState >= 2 && video.videoWidth) {
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = video.videoWidth * scale; canvas.height = video.videoHeight * scale;
    pen.drawImage(video, 0, 0, canvas.width, canvas.height);
    const found = jsQR(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
    if (found?.data) scan(found.data);
  }
  setTimeout(readFrame, 120);
}

function cameraOff(message) {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.hidden = true; $("start").hidden = false; $("camera").disabled = false;
  $("camera-note").textContent = message;
}

$("camera").onclick = async () => {
  if (!navigator.mediaDevices) return cameraOff("The browser only allows the camera on localhost or an https address.");
  $("camera").disabled = true;
  $("camera-note").textContent = "Waiting for the camera. Choose Allow if the browser asks.";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream;
    stream.getVideoTracks()[0].onended = () => cameraOff("The camera stopped. Start it again to keep scanning.");
    await video.play();
    video.hidden = false; $("start").hidden = true;
    readFrame();
  } catch (error) {
    cameraOff({
      NotAllowedError: "The camera is blocked. Allow it from the browser's address bar, then try again.",
      NotFoundError: "No camera was found on this device.",
      NotReadableError: "Another app is using the camera. Close it, then try again."
    }[error.name] || "The camera couldn't start. Try again.");
  }
};

// USB scanners type the code very quickly and then press Enter.
let typed = "", typedAt = 0;
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (Date.now() - typedAt > 300) typed = "";
  if (e.key === "Enter" && typed.length >= 6) { e.preventDefault(); scan(typed); typed = ""; }
  else if (/^[a-z0-9]$/i.test(e.key)) { typed += e.key; typedAt = Date.now(); }
});

function paint() {
  const gym = GYMS[gymId];
  document.title = `Gate · ${gym.name}`;
  $("mark").textContent = gym.mark; $("gym").textContent = gym.name;
  $("time").textContent = clock(demoMinutes(readData()));
}
repaint = (why) => { if (why === "reset") lastCode = ""; paint(); };
paintDemoBar(); paint();
setInterval(paint, 10000);
