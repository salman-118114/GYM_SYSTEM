"use client";
import { useState } from "react";
import { STYLES, type StyleId } from "@/lib/theme";
import { ErrorText } from "./ui";
import { Mark, type Look } from "./themed";

export const COLORS = [["Marigold", "#f5b301"], ["Red", "#e0301e"], ["Orange", "#f26a1b"], ["Green", "#1f9d55"], ["Blue", "#1668dc"], ["Purple", "#7c3aed"], ["Pink", "#d6336c"], ["White", "#ffffff"]] as const;

// Shrinks the logo on this device, so a large photo from a phone still uploads quickly.
async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const scale = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const pen = c.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL("image/png"), color: mainColor(pen.getImageData(0, 0, c.width, c.height).data) };
  } finally { URL.revokeObjectURL(url); }
}
// The strongest colour that covers a fair part of the logo, ignoring white, black and grey.
function mainColor(px: Uint8ClampedArray) {
  const seen = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < px.length; i += 16) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]], most = Math.max(r, g, b), least = Math.min(r, g, b);
    if (a < 200 || most - least < 60) continue;
    const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5), s = seen.get(k) ?? [0, 0, 0, 0];
    seen.set(k, [s[0] + r, s[1] + g, s[2] + b, s[3] + 1]);
  }
  const best = [...seen.values()].sort((a, b) => b[3] - a[3])[0];
  return best && best[3] > 20 ? "#" + best.slice(0, 3).map((v) => Math.round(v / best[3]).toString(16).padStart(2, "0")).join("") : null;
}

export function LookPicker({ look, onChange }: { look: Look; onChange: (change: Partial<Look>) => void }) {
  const [error, setError] = useState(""), [found, setFound] = useState("");
  return <>
    <fieldset><legend>Logo <small className="note">(you can add it later)</small></legend>
      <div className="logo-pick"><Mark look={look} />
        <label className="btn soft file">{look.logo ? "Change logo" : "Add your logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
          setError(""); setFound("");
          try { const r = await shrink(file); onChange({ logo: r.data, ...(r.color ? { color: r.color } : {}) }); if (r.color) setFound("We picked your colour from the logo. Change it below if you like."); }
          catch { setError("This picture couldn't be opened. Use a PNG or JPG."); }
        }} /></label>
        {look.logo && <button type="button" className="linklike" onClick={() => onChange({ logo: null })}>Remove</button>}
      </div><ErrorText>{error}</ErrorText>{found && <p className="note" role="status">{found}</p>}</fieldset>
    <fieldset><legend>Colour</legend><div className="swatches">
      {COLORS.map(([name, c]) => <button type="button" key={c} style={{ background: c }} aria-label={name} title={name} aria-pressed={look.color === c} onClick={() => onChange({ color: c })} />)}
      <label><input type="color" value={look.color} onChange={(e) => onChange({ color: e.target.value })} />Any colour</label></div></fieldset>
    <fieldset><legend>Style</legend><div className="style-pick">
      {(Object.keys(STYLES) as StyleId[]).map((id) => <label key={id}><input type="radio" name="style" checked={look.style === id} onChange={() => onChange({ style: id })} />
        <i style={{ background: STYLES[id].vars.surface, ["--dot" as string]: look.color }} /><b>{STYLES[id].name}</b><small>{STYLES[id].note}</small></label>)}</div></fieldset>
  </>;
}
