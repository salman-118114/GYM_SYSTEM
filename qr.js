// Draws a member's code as a QR, for the screen and as an image to share.
function qrPath(text) {
  const qr = qrcode(0, "M"); // smallest size that fits, medium error correction
  qr.addData(text, "Alphanumeric");
  qr.make();
  const n = qr.getModuleCount(), quiet = 4;
  let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x + quiet},${y + quiet}h1v1h-1z`;
  return { path, size: n + quiet * 2 };
}

function qrSvg(text, label) {
  const { path, size } = qrPath(text);
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><path fill="#fff" d="M0,0h${size}v${size}h-${size}z"/><path fill="#000" d="${path}"/></svg>`;
}

// A picture with the QR, the member's name and the gym's name. Always black on white so it scans.
function qrImage(person, gymName) {
  const { path, size } = qrPath(person.code);
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d");
  const cell = Math.floor(900 / size), width = cell * size;
  canvas.width = width; canvas.height = width + 150;
  c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height);
  c.save(); c.scale(cell, cell); c.fillStyle = "#000"; c.fill(new Path2D(path)); c.restore();
  c.fillStyle = "#000"; c.textAlign = "center";
  c.font = "600 48px system-ui, sans-serif"; c.fillText(person.name, width / 2, width + 20, width - 80);
  c.font = "400 34px system-ui, sans-serif"; c.fillText(`${gymName} check-in`, width / 2, width + 78, width - 80);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
