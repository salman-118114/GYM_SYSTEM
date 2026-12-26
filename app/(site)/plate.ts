// The weight plate with the gym's name cast into it. Everything is made here in code: no model or picture files.
import * as T from "three";

export type PlateView = { x: number; y: number; zoom: number; tilt: number; turn: number; spin: number; light: number; push?: number };
const BORE = 0.112;

// Lettering and grooves are drawn as a height map (white is raised) and a paint map (white is the gym's colour).
function drawFace(size: number, name: string, font: string) {
  const make = () => { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d")!] as const; };
  const [height, h] = make(), [paint, p] = make(), R = size / 2;
  h.fillStyle = "#000"; h.fillRect(0, 0, size, size); p.fillStyle = "#000"; p.fillRect(0, 0, size, size);
  const arc = (text: string, radius: number, px: number, bottom: boolean, most: number) => {
    const style = (c: CanvasRenderingContext2D) => { c.font = `900 ${px}px ${font}`; if ("fontStretch" in c) c.fontStretch = "expanded"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff"; };
    style(h); style(p);
    const chars = [...new Intl.Segmenter().segment(text)].map((s) => s.segment), gap = px * 0.05, widths = chars.map((c) => h.measureText(c).width + gap), total = widths.reduce((a, b) => a + b, 0), squeeze = Math.min(1, (most * radius) / total);
    let at = -(total * squeeze) / radius / 2;
    chars.forEach((c, i) => {
      const step = (widths[i] * squeeze) / radius, a = at + step / 2; at += step;
      for (const ctx of [h, p]) { ctx.save(); ctx.translate(R, R); ctx.rotate(bottom ? -a : a); ctx.translate(0, bottom ? radius : -radius); ctx.scale(squeeze, 1); ctx.fillText(c, 0, 0); ctx.restore(); }
    });
  };
  const text = (name.trim() || "Your Gym").toUpperCase(), n = [...text].length;
  arc(text, R * 0.665, R * (n > 14 ? 0.235 : 0.285), false, 3.75);
  arc("20 KG", R * 0.665, R * 0.2, true, 1.2);
  // Two small bars finish the ring where the lettering stops.
  for (const ctx of [h, p]) { ctx.strokeStyle = "#fff"; ctx.lineWidth = R * 0.022; for (const s of [0, Math.PI]) { ctx.beginPath(); ctx.arc(R, R, R * 0.665, s + 0.42 * (s ? -1 : 1) - 0.09, s + 0.42 * (s ? -1 : 1) + 0.09); ctx.stroke(); } }
  return [height, paint] as const;
}

export class Plate {
  readonly canvas = document.createElement("canvas");
  private gl: T.WebGLRenderer; private scene = new T.Scene(); private camera = new T.PerspectiveCamera(26, 1, 0.02, 60);
  private body = new T.Group(); private rig = new T.Group(); private size: number; private face: T.WebGLRenderTarget; private maker = new T.Scene(); private flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private baker: T.ShaderMaterial; private rubber: T.MeshPhysicalMaterial; private paintMap: T.CanvasTexture | null = null; private heightMap: T.CanvasTexture | null = null; private rim: T.PointLight; private key: T.SpotLight; private dust: T.Points; private u = { paint: { value: null as T.Texture | null }, ink: { value: new T.Color("#f5b301") } };
  private wide = 1; private high = 1; private ink = new T.Color("#f5b301");

  constructor(small: boolean) {
    this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.15;
    this.gl.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2)); this.size = small ? 1024 : 2048;
    this.scene.environment = this.studio();
    this.face = new T.WebGLRenderTarget(this.size, this.size, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.face.texture.anisotropy = this.gl.capabilities.getMaxAnisotropy();
    // Turns the height map into surface direction on the graphics chip, with a soft bevel and rubber grain.
    this.baker = new T.ShaderMaterial({ depthTest: false, uniforms: { h: { value: null }, px: { value: 1 / this.size } }, vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: `varying vec2 v; uniform sampler2D h; uniform float px;
        float n(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453); }
        float s(vec2 p){ float a=0.; for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++) a+=texture2D(h,p+vec2(float(i),float(j))*px*${small ? "1.0" : "1.7"}).r; return a/25.; }
        void main(){ float e=px*1.5; vec2 d=vec2(s(v-vec2(e,0.))-s(v+vec2(e,0.)), s(v-vec2(0.,e))-s(v+vec2(0.,e)))*${small ? "2.3" : "3.2"};
          float r=length(v-.5)*2.; vec2 g=(vec2(n(v/px*.55),n(v/px*.55+9.))-.5)*(r>.4?.16:.0);
          gl_FragColor=vec4(normalize(vec3(d+g,1.))*.5+.5,1.); }` });
    this.maker.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.baker));

    this.rubber = new T.MeshPhysicalMaterial({ color: "#15171a", roughness: 0.62, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.42, normalMap: this.face.texture, normalScale: new T.Vector2(1, 1) });
    this.rubber.onBeforeCompile = (s) => { s.uniforms.paint = this.u.paint; s.uniforms.ink = this.u.ink;
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D paint; uniform vec3 ink;").replace("#include <map_fragment>", "float painted = texture2D(paint, vNormalMapUv).r; diffuseColor.rgb = mix(diffuseColor.rgb, ink, painted);").replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, .42, painted);"); };
    const flatUv = (g: T.BufferGeometry) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2 + 0.5, p.getY(i) / 2 + 0.5); g.computeVertexNormals(); return g; };
    const turn = (points: number[][], round = 200) => flatUv(new T.LatheGeometry([...points].reverse().map(([r, z]) => new T.Vector2(r, z)), round).rotateX(Math.PI / 2));
    // Profile of a bumper plate, from the hub outwards, then round the edge and back.
    const soft = (pts: number[][], cut: number) => pts.flatMap((p, i) => { const a = pts[i - 1], b = pts[i + 1]; if (!a || !b) return [p]; const to = (q: number[]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(cut / l, 0.45); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, s = to(a), e = to(b); return [0, 0.25, 0.5, 0.75, 1].map((t) => [0, 1].map((x) => (1 - t) ** 2 * s[x] + 2 * t * (1 - t) * p[x] + t * t * e[x])); });
    this.body.add(new T.Mesh(turn(soft([[0.3, -0.1], [0.3, 0.115], [0.41, 0.115], [0.435, 0.07], [0.895, 0.07], [0.925, 0.13], [0.985, 0.13], [1, 0.1], [1, -0.1], [0.97, -0.13], [0.3, -0.13]], 0.014)), this.rubber));
    const steel = new T.MeshPhysicalMaterial({ color: "#c9ced2", metalness: 1, roughness: 0.24, anisotropy: 0.85, side: T.DoubleSide });
    this.body.add(new T.Mesh(turn(soft([[BORE, -0.13], [BORE, 0.135], [0.15, 0.135], [0.162, 0.108], [0.27, 0.1], [0.285, 0.122], [0.304, 0.122], [0.304, -0.13]], 0.009)), steel));
    const bolt = new T.CylinderGeometry(0.0155, 0.0175, 0.02, 6).rotateX(Math.PI / 2), dark = new T.MeshStandardMaterial({ color: "#6b7277", metalness: 1, roughness: 0.35 });
    for (let i = 0; i < 6; i++) { const m = new T.Mesh(bolt, dark), a = (i / 6) * Math.PI * 2 + 0.3; m.position.set(Math.cos(a) * 0.216, Math.sin(a) * 0.216, 0.112); this.body.add(m); }
    this.rig.add(this.body); this.scene.add(this.rig);

    this.key = new T.SpotLight("#fff6e6", 40, 14, 0.5, 0.9, 2); this.key.position.set(-2.4, 3.4, 3.2); this.scene.add(this.key, this.key.target);
    this.rim = new T.PointLight("#f5b301", 14, 9, 2); this.rim.position.set(2, -0.6, -0.9); this.scene.add(this.rim);
    // Chalk hanging in the light.
    const n = small ? 90 : 220, at = new Float32Array(n * 3); for (let i = 0; i < n; i++) at.set([(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3.4, Math.random() * 2.4 - 0.6], i * 3);
    this.dust = new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(at, 3)), new T.PointsMaterial({ size: 0.011, color: "#fff3dc", transparent: true, opacity: 0.4, depthWrite: false, map: this.dot() })); this.scene.add(this.dust);
  }
  private dot() { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d")!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(1, "transparent"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c); }
  // A dark photo studio with three long softboxes, for the reflections.
  private studio() {
    const room = new T.Scene(); room.background = new T.Color("#050607");
    const box = (x: number, y: number, z: number, w: number, h: number, power: number, color = "#ffffff") => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    box(-3.5, 4, 3, 5, 0.9, 15); box(4.5, 1, 2.5, 0.7, 5, 9, "#dfe9ff"); box(0, -4, 3, 6, 0.5, 2.2); box(-5, -0.5, -1, 0.6, 5, 7); box(0.5, 1.5, 6, 2.2, 0.35, 5);
    const pm = new T.PMREMGenerator(this.gl), map = pm.fromScene(room, 0.015).texture; pm.dispose(); return map;
  }
  name(name: string, font: string) {
    const [h, p] = drawFace(this.size, name, font);
    this.heightMap?.dispose(); this.paintMap?.dispose();
    this.heightMap = new T.CanvasTexture(h); this.paintMap = new T.CanvasTexture(p); this.paintMap.anisotropy = this.gl.capabilities.getMaxAnisotropy();
    this.baker.uniforms.h.value = this.heightMap; this.u.paint.value = this.paintMap;
    this.gl.setRenderTarget(this.face); this.gl.render(this.maker, this.flat); this.gl.setRenderTarget(null);
  }
  color(hex: string) { this.ink.set(hex); }
  resize(w: number, h: number) { this.wide = w; this.high = h; this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  // x and y are in half screens from the middle; zoom 1 fits the plate to the shorter side; push moves the camera on through the hole. Returns the hole's radius on screen.
  draw(v: PlateView, time: number) {
    const half = Math.tan((this.camera.fov * Math.PI) / 360), fit = 1.12 / (half * Math.min(1, this.camera.aspect)), d = fit / v.zoom, at = d - (v.push ?? 0);
    this.camera.position.z = at + 0.13;
    this.rig.position.set(v.x * half * d * this.camera.aspect, v.y * half * d, 0); this.rig.rotation.set(v.tilt, v.turn, 0); this.body.rotation.z = v.spin;
    this.u.ink.value.lerp(this.ink, 0.12); this.rim.color.copy(this.u.ink.value);
    this.key.intensity = 40 * v.light; this.key.position.x = -2.4 + Math.sin(time * 0.35) * 1.1; this.rim.intensity = 14 * v.light; this.scene.environmentIntensity = 0.75 * v.light; this.scene.environmentRotation.y = Math.sin(time * 0.22) * 0.35;
    this.dust.position.y = (time * 0.03) % 0.6; this.dust.rotation.y = Math.sin(time * 0.06) * 0.15; (this.dust.material as T.PointsMaterial).opacity = 0.4 * v.light;
    this.gl.render(this.scene, this.camera);
    return (BORE / (half * Math.max(at, 0.004))) * (this.high / 2);
  }
  destroy() { this.scene.traverse((o) => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose?.(); }); this.face.dispose(); this.heightMap?.dispose(); this.paintMap?.dispose(); this.gl.dispose(); this.canvas.remove(); }
}
