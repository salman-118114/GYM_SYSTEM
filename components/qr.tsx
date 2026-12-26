import QRCode from "qrcode";
// Always black on white with a clear border, so any camera can read it in every gym's colours.
export function Qr({ text, label }: { text: string; label: string }) {
  const { modules: m } = QRCode.create(text, { errorCorrectionLevel: "M" }), n = m.size + 8;
  let d = "";
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges"><path d={`M0 0h${n}v${n}H0z`} fill="#fff" /><path d={d} fill="#000" /></svg>;
}
