// Everything on the website that follows the scroll. One loop drives it all, and it stops drawing what can't be seen.
import type Lenis from "lenis";
import type { Plate, PlateView } from "./plate";

const seg = (p: number, a: number, b: number) => Math.max(0, Math.min(1, (p - a) / (b - a)));
const soft = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type Motion = { cast: (name: string, color: string, dark?: boolean) => void; destroy: () => void };
export function startMotion(site: HTMLElement, onDay: (i: number) => void, onNoPlate: () => void): Motion {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, $ = (s: string) => site.querySelector<HTMLElement>(s)!;
  const hero = $(".hero"), stage = $(".hero-stage"), through = $(".through"), end = $(".end"), endStage = $(".end-stage"), day = $(".day"), endTitle = $(".end h2"), foot = $("footer");
  const followers = [...site.querySelectorAll<HTMLElement>("[data-p]")], words = [...site.querySelectorAll<HTMLElement>(".words span")];
  let plate: Plate | null = null, lenis: Lenis | null = null, frame = 0, gone = false, born = 0, home: HTMLElement | null = null, pose = { x: 0.1, y: 0.5, zoom: 0.9 }, now = -1, lastHero = -1;
  let cast = { name: "", color: "#f5b301" }, onPlate = "", dim = 0, flash = 0, timer = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

  const font = () => getComputedStyle(document.documentElement).getPropertyValue("--f-archivo").trim() || "Archivo, sans-serif";
  const press = () => { if (plate && onPlate !== cast.name) { plate.name(cast.name, font()); onPlate = cast.name; } plate?.color(cast.color); };
  const size = () => {
    const w = innerWidth, h = stage.clientHeight || innerHeight, wide = w >= 900;
    site.style.setProperty("--ph", String(Math.min(1.12, wide ? (h * 0.8) / 640 : Math.min((h * 0.6) / 640, (w * 0.72) / 300))));
    site.style.setProperty("--ph-day", String(Math.min(1.12, wide ? (h * 0.8) / 640 : (h * 0.5) / 640)));
    // On phones and tablets the plate fills the space above the headline, whatever that is; sideways it sits on the right.
    const top = $("h1").offsetTop - 14, room = top - 56;
    pose = w > h ? { x: 0.56, y: -0.05, zoom: 0.84 } : { x: 0.1, y: 1 - (2 * (56 + room / 2)) / h, zoom: Math.max(0.5, Math.min(1.02, (room * 1.12) / Math.min(w, h))) };
    if (home) plate?.resize(home.clientWidth, plate.canvas.clientHeight || innerHeight);
  };
  const live = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : null; };
  const pinned = (r: DOMRect) => seg(-r.top, 0, Math.max(1, r.height - innerHeight));

  const place = (where: HTMLElement) => { if (home === where || !plate) return; home = where; where.prepend(plate.canvas); plate.resize(where.clientWidth, plate.canvas.clientHeight || innerHeight); };
  const draw = (v: PlateView, t: number) => {
    const age = Math.max(0, t - born), rise = still ? 1 : soft(seg(age, 0.1, 1.9)), arrive = still ? 0 : (1 - seg(age, 0, 2.2)) ** 3;
    if (dim > 0) { dim -= 1 / 60; if (dim < 0.42) press(); }
    flash *= 0.93;
    const dark = dim > 0 ? Math.abs(seg(dim, 0, 0.84) * 2 - 1) : 1;
    return plate!.draw({ ...v, turn: v.turn - arrive * 1.5 + mouse.x * 0.16, tilt: v.tilt + mouse.y * 0.1, spin: v.spin - arrive * 0.9, light: v.light * rise * Math.max(0.03, dark) * (1 + flash * 0.9) }, still ? 0 : t);
  };

  const tick = (ms: number) => {
    if (gone) return;
    frame = requestAnimationFrame(tick); lenis?.raf(ms);
    const t = ms / 1000, wide = innerWidth >= 900;
    mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
    const h = live(hero), e = live(end), d = live(day);
    if (h) {
      const p = still ? 0 : pinned(h), face = soft(seg(p, 0, 0.3)), zoom = seg(p, 0.42, 0.72), inside = p > 0.735;
      if (p !== lastHero) { lastHero = p; stage.style.setProperty("--say", String(1 - seg(p, 0.02, 0.13))); stage.style.setProperty("--mid", String(soft(seg(p, 0.24, 0.3)) * (1 - seg(p, 0.42, 0.47)))); stage.style.setProperty("--in", String(soft(seg(p, 0.71, 0.82)))); stage.style.setProperty("--lamp", String(plate ? soft(seg(p, 0.44, 0.58)) : 1)); stage.style.setProperty("--near", String(plate ? soft(seg(p, 0.6, 0.7)) : 1)); stage.style.setProperty("--walk", String(soft(seg(p, 0.42, 0.8)))); stage.dataset.at = p < 0.1 ? "say" : inside ? "in" : "plate"; }
      if (plate) {
        place(stage); plate.canvas.style.visibility = inside ? "hidden" : "";
        if (!inside) {
          const a = wide ? { x: 0.44, y: -0.05, zoom: 1.03, tilt: -0.16, turn: -0.5 } : { ...pose, tilt: -0.2, turn: -0.42 }, grow = zoom ** 1.6;
          const hole = draw({ x: mix(a.x, 0, face), y: mix(a.y, 0, face), zoom: mix(a.zoom, wide ? 0.86 : 0.94, face) * Math.exp(grow * 3.1), tilt: mix(a.tilt, 0, face), turn: mix(a.turn, 0, face), spin: 0.1 + p * 1.9 * (1 - face) - face * 0.1, light: 1, push: soft(seg(p, 0.6, 0.735)) * 0.42 }, t);
          if (!still) through.style.clipPath = zoom <= 0 ? "circle(0px)" : `circle(${Math.min(hole, 4000).toFixed(1)}px)`;
        } else through.style.clipPath = "none";
      } else if (!still) through.style.clipPath = p > 0.6 ? "none" : "circle(0px)";
    } else if (e && plate) {
      const p = still ? 1 : seg(-e.top + innerHeight * 0.55, 0, innerHeight * 0.55 + foot.offsetHeight), q = 1 - (1 - p) ** 3;
      // At the bottom of the page the plate rests midway between the menu and the headline, never under either.
      const high = endStage.clientHeight, from = foot.offsetHeight + 84, to = endTitle.getBoundingClientRect().top - e.top - 24, room = to - from;
      place(endStage); plate.canvas.style.visibility = room < 110 ? "hidden" : "";
      if (room >= 110) draw({ x: 0, y: mix(-1.1, 1 - (from + to) / high, q), zoom: Math.min(wide ? 0.56 : 0.86, (room * 1.06) / Math.min(innerWidth, high)), tilt: mix(-0.9, -0.05, q), turn: mix(1.5, 0, q), spin: mix(-2.6, 0, q), light: 1 }, t);
    }
    if (d && !still) { const f = pinned(d) * 4, i = Math.min(3, Math.floor(f)); day.style.setProperty("--f", (Math.min(3.999, f) - i).toFixed(4)); if (i !== now) { now = i; onDay(i); } }
    if (!still) for (const el of followers) { const r = live(el); if (!r) continue; const p = el.dataset.p === "pin" ? pinned(r) : seg(innerHeight - r.top, 0, innerHeight * 0.85); if (el.classList.contains("words")) { const at = seg(p, 0.05, 0.9) * (words.length + 5); words.forEach((w, i) => { w.style.opacity = String(mix(0.17, 1, seg(at, i, i + 5))); }); } else el.style.setProperty("--p", p.toFixed(4)); }
  };

  const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; };
  size(); addEventListener("resize", size);
  if (!still) { addEventListener("pointermove", move, { passive: true }); import("lenis").then(({ default: L }) => { if (!gone) lenis = new L({ lerp: 0.11, anchors: true }); }); }
  frame = requestAnimationFrame(tick);
  // The page is readable straight away; the 3D plate arrives just after.
  Promise.all([import("./plate"), document.fonts.load(`900 80px ${font()}`).catch(() => [])]).then(([{ Plate }]) => {
    if (gone) return;
    plate = new Plate(innerWidth < 900); plate.canvas.setAttribute("aria-hidden", "true"); plate.canvas.className = "cast-plate"; press(); born = performance.now() / 1000; size();
    plate.canvas.addEventListener("webglcontextlost", () => { plate = null; home = null; onNoPlate(); });
  }).catch(() => { if (!gone) onNoPlate(); });

  return {
    cast(name, color, dark) {
      cast = { name, color }; clearTimeout(timer);
      if (!plate) return;
      if (dark && !still) { dim = 0.84; return; } // the lights go down and come up on the new name
      dim = 0; if (onPlate !== name) flash = 1;
      plate.color(color); timer = window.setTimeout(press, 90);
    },
    destroy() { gone = true; cancelAnimationFrame(frame); clearTimeout(timer); removeEventListener("resize", size); removeEventListener("pointermove", move); lenis?.destroy(); plate?.destroy(); }
  };
}
