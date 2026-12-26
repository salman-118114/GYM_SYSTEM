// Turns a gym's style and colour into the values every screen uses. Text is always kept readable.
export const STYLES = {
  iron: { name: "Iron", note: "Dark and sharp", dark: true,
    vars: { bg: "#15181b", surface: "#1f2428", raised: "#2c3238", line: "#3a4248", text: "#f1f2ee", muted: "#a9b2b8", good: "#7fd29b", warn: "#f0c04a", bad: "#ff9a8c" },
    look: { display: "var(--f-condensed), 'Arial Narrow', sans-serif", body: "var(--f-barlow), system-ui, sans-serif", "display-weight": "700", "display-case": "uppercase", "r-s": "2px", "r-m": "3px", "r-l": "4px", avatar: "3px", shadow: "inset 0 1px 0 rgb(255 255 255 / .06)" } },
  studio: { name: "Studio", note: "Light and soft", dark: false,
    vars: { bg: "#f3f4f5", surface: "#ffffff", raised: "#eaecee", line: "#d6dadd", text: "#17232b", muted: "#505d66", good: "#1b6e41", warn: "#875300", bad: "#b0322a" },
    look: { display: "var(--f-bricolage), system-ui, sans-serif", body: "var(--f-figtree), system-ui, sans-serif", "display-weight": "650", "display-case": "none", "r-s": "8px", "r-m": "12px", "r-l": "20px", avatar: "50%", shadow: "0 1px 2px rgb(20 35 45 / .05), 0 12px 32px -20px rgb(20 35 45 / .28)" } },
  power: { name: "Power", note: "White and loud", dark: false,
    vars: { bg: "#f1f1f2", surface: "#ffffff", raised: "#e6e6e8", line: "#d0d0d4", text: "#101012", muted: "#57575e", good: "#176b3a", warn: "#855000", bad: "#b3261e" },
    look: { display: "var(--f-archivo), system-ui, sans-serif", body: "var(--f-archivo), system-ui, sans-serif", "display-weight": "800", "display-case": "none", "r-s": "4px", "r-m": "8px", "r-l": "10px", avatar: "8px", shadow: "0 0 0 1px #dfdfe3" } },
  night: { name: "Night", note: "Deep and rounded", dark: true,
    vars: { bg: "#0d1020", surface: "#171b30", raised: "#242a45", line: "#333a5a", text: "#eef0fa", muted: "#a6adc8", good: "#7ed6a5", warn: "#f3c55b", bad: "#ff9d95" },
    look: { display: "var(--f-figtree), system-ui, sans-serif", body: "var(--f-figtree), system-ui, sans-serif", "display-weight": "700", "display-case": "none", "r-s": "8px", "r-m": "14px", "r-l": "22px", avatar: "50%", shadow: "inset 0 1px 0 rgb(255 255 255 / .07)" } }
} as const;
export type StyleId = keyof typeof STYLES;
export const isStyle = (s: unknown): s is StyleId => typeof s === "string" && Object.hasOwn(STYLES, s);
export const isColor = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const light = (h: string) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const onColor = (color: string) => (contrast(color, "#ffffff") >= contrast(color, "#111111") ? "#ffffff" : "#111111");
// Moves the colour towards white or black, a little at a time, until it can be read on every background given.
export function readable(color: string, backgrounds: string[], dark: boolean) {
  const from = rgb(color), to = dark ? 255 : 0;
  for (let i = 0; i <= 20; i++) {
    const c = hex(from.map((v) => v + (to - v) * (i / 20)));
    if (backgrounds.every((b) => contrast(c, b) >= 4.5)) return c;
  }
  return dark ? "#ffffff" : "#000000";
}
const mix = (a: string, b: string, part: number) => { const y = rgb(b); return hex(rgb(a).map((v, i) => v + (y[i] - v) * part)); };
export function themeVars(style: string, color: string): Record<string, string> {
  const id = isStyle(style) ? style : "iron", s = STYLES[id], accent = isColor(color) ? color : "#f5b301";
  // Studio's soft backgrounds carry a little of the gym's own colour.
  const vars = id === "studio" ? { ...s.vars, bg: mix(s.vars.bg, accent, .035), raised: mix(s.vars.raised, accent, .05), line: mix(s.vars.line, accent, .06) } : s.vars, { bg, surface, raised } = vars;
  return {
    ...Object.fromEntries([...Object.entries(vars), ...Object.entries(s.look)].map(([k, v]) => ["--" + k, v])),
    "--accent": accent, "--on-accent": onColor(accent), "--accent-text": readable(accent, [bg, surface, raised], s.dark),
    // A white button on a white card, or black on black, needs an outline to look like a button.
    "--edge": contrast(accent, surface) < 1.4 ? `inset 0 0 0 1.5px ${vars.muted}` : "0 0 #0000",
    colorScheme: s.dark ? "dark" : "light"
  };
}
