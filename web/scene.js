/* Bitta umumiy 3D ofis: chapda Ace hududi, o'ngda Agent Hunter hududi, o'rtada yo'lak va umumiy dam olish burchagi.
   Devor ekranlari va yozuvlar haqiqiy ma'lumotni ko'rsatadi: reyslar, manba kanallar, bugungi sonlar. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { mat, glow, add, box, ball, cyl } from "./characters3d.js";

const BLUE = "#41b6ff";
const VIOLET = "#b98cff";
const GREEN = "#58f0a6";
const WALL_Z = -7.5;
const CORRIDOR = -3;

/* face — qahramonning burilish burchagi (0 = tomoshabinga qaraydi); arm — qaysi qo'l bilan ko'rsatadi; seat — o'tirib ishlaydi. */
export const STATIONS = {
  ace: {
    flights: { x: -7.45, z: -5.9, face: -.55, arm: "L" },
    admin: { x: -2.2, z: -5.9, face: -.55, arm: "L" },
    scanner: { x: -8.5, z: -.45, face: 0, arm: "R" },
    desk: { x: -4.4, z: -.4, face: 0, arm: "R", seat: true },
    sheets: { x: -9.45, z: -3.3, face: -1.05, arm: "L" },
    sofa: { x: -6.2, z: 5.45, face: .15, arm: "R" },
    coffee: { x: -1.05, z: 4.7, face: 1.05, arm: "R" },
    middle: { x: -2.2, z: 2.9, face: .2, arm: "R" },
    chat: { x: -2.9, z: 3.2, face: 0, arm: "R" },
  },
  hunter: {
    radar: { x: 2.2, z: -5.9, face: .55, arm: "R" },
    ai: { x: 7.7, z: -5.6, face: .55, arm: "R" },
    desk: { x: 4.4, z: -.4, face: 0, arm: "R", seat: true },
    publish: { x: 8.9, z: -2, face: .8, arm: "R" },
    trash: { x: 7.7, z: 1.25, face: .75, arm: "R" },
    sofa: { x: 6.2, z: 5.45, face: -.15, arm: "L" },
    coffee: { x: 1.05, z: 4.7, face: -1.05, arm: "L" },
    middle: { x: 2.2, z: 2.9, face: -.2, arm: "R" },
    chat: { x: 2.9, z: 3.2, face: 0, arm: "R" },
  },
};
const WORK_SPOTS = ["flights", "admin", "scanner", "desk", "sheets", "radar", "ai", "publish", "trash"];

/* Jihozlarni aylanib o'tadigan yo'l: orqadagi yo'lak va o'rtadagi o'tish joyi. */
export function route(from, to, side) {
  const front = (p) => p.z > 2.5;
  const lane = side * .95;
  let points;
  if (front(from) && front(to)) points = [to];
  else if (front(from)) points = [{ x: lane, z: 3 }, { x: lane, z: CORRIDOR }, { x: to.x, z: CORRIDOR }, to];
  else if (front(to)) points = [{ x: from.x, z: CORRIDOR }, { x: lane, z: CORRIDOR }, { x: lane, z: 3 }, to];
  else if (Math.abs(from.x - to.x) < .3) points = [to];
  else points = [{ x: from.x, z: CORRIDOR }, { x: to.x, z: CORRIDOR }, to];
  return points.map((p) => ({ x: p.x, z: p.z }));
}

/* Renderer: muhit yoritilishi, yumshoq soyalar, silliqlash va yorug'lik shu'lasi (bloom). */
export function createStage(container, scene, camera) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  container.prepend(renderer.domElement);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .36;
  const sky = canvasTexture(8, 256);
  const g = sky.ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#111a3b"); g.addColorStop(.6, "#090e22"); g.addColorStop(1, "#04060f");
  sky.ctx.fillStyle = g; sky.ctx.fillRect(0, 0, 8, 256);
  scene.background = sky.texture;

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .36, .55, .92));
  composer.addPass(new OutputPass());

  return {
    renderer,
    canvas: renderer.domElement,
    resize(w, h) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
    },
    render: () => composer.render(),
  };
}

/* ---------- chizma yordamchilari ---------- */
function canvasTexture(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx: canvas.getContext("2d"), texture, width, height };
}

function text(ctx, value, x, y, color, size, align = "center", weight = 700) {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(value, x, y);
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
}

function panel(ctx, x, y, w, h, r, fill, stroke, line = 3) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
}

const clip = (value, n) => (value.length > n ? `${value.slice(0, n - 1)}…` : value);
const shown = (value) => (value == null ? "—" : String(value));

/* Takrorlanadigan tasodifiy son: har safar bir xil naqsh chiqadi. */
function noise(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* ---------- pol naqshlari ---------- */
function tileTexture() {
  const { ctx, texture } = canvasTexture(1024, 1024);
  const random = noise(17);
  for (let x = 0; x < 4; x++) {
    for (let y = 0; y < 4; y++) {
      ctx.fillStyle = `hsl(226 18% ${15 + random() * 4}%)`;
      ctx.fillRect(x * 256, y * 256, 256, 256);
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = random() > .5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.12)";
        ctx.fillRect(x * 256 + random() * 252, y * 256 + random() * 252, 2 + random() * 4, 2);
      }
    }
  }
  ctx.strokeStyle = "rgba(5,8,18,.9)"; ctx.lineWidth = 5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * 256, 0); ctx.lineTo(i * 256, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * 256); ctx.lineTo(1024, i * 256); ctx.stroke();
  }
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3.2, 2);
  return texture;
}

/* Archa (herringbone) parket — Ace hududi. */
function parquetTexture() {
  const { ctx, texture } = canvasTexture(768, 1024);
  const random = noise(29);
  ctx.fillStyle = "#6b4c37"; ctx.fillRect(0, 0, 768, 1024);
  const w = 128, h = 38;
  for (let col = 0; col < 6; col++) {
    const lean = col % 2 ? -1 : 1;
    for (let row = -5; row < 30; row++) {
      ctx.save();
      ctx.beginPath(); ctx.rect(col * w, 0, w, 1024); ctx.clip();
      ctx.translate(col * w + w / 2, row * h + h / 2);
      ctx.transform(1, lean * .85, 0, 1, 0, 0);
      ctx.fillStyle = `hsl(${27 + random() * 7} ${31 + random() * 9}% ${44 + random() * 13}%)`;
      ctx.fillRect(-w / 2, -h / 2, w, h - 2.5);
      ctx.strokeStyle = "rgba(70,45,28,.35)";
      for (let i = 0; i < 3; i++) {
        const y = -h / 2 + 5 + random() * (h - 12);
        ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.bezierCurveTo(-20, y + random() * 5, 20, y - random() * 5, w / 2, y); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = "rgba(50,30,18,.7)"; ctx.fillRect(col * w - 1, 0, 3, 1024);
  }
  return texture;
}

/* Olti burchakli slanets — Agent Hunter hududi. */
function hexTexture() {
  const { ctx, texture } = canvasTexture(768, 1024);
  const random = noise(43);
  ctx.fillStyle = "#0e0b22"; ctx.fillRect(0, 0, 768, 1024);
  const r = 46, dx = r * Math.sqrt(3), dy = r * 1.5;
  for (let row = 0; row * dy < 1100; row++) {
    for (let col = 0; col * dx < 860; col++) {
      const x = col * dx + (row % 2 ? dx / 2 : 0), y = row * dy;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 180 * (60 * i - 30);
        ctx.lineTo(x + (r - 2.5) * Math.cos(a), y + (r - 2.5) * Math.sin(a));
      }
      ctx.closePath();
      ctx.fillStyle = `hsl(${250 + random() * 14} ${30 + random() * 10}% ${19 + random() * 7}%)`;
      ctx.fill();
      if (random() > .93) { ctx.strokeStyle = "rgba(185,140,255,.7)"; ctx.lineWidth = 2.5; ctx.stroke(); }
    }
  }
  return texture;
}

export function buildOffice(scene) {
  const screens = [];
  const animations = [];

  /* Chizib turiladigan ekran (devordagi taxta, monitor va h.k.). `key` bo'lsa, faqat mazmuni o'zgarganda chiziladi. */
  function screen(parent, w, h, px, py, draw, x, y, z, { key, clear = false } = {}) {
    const surface = canvasTexture(px, py);
    const material = new THREE.MeshBasicMaterial({ map: surface.texture, toneMapped: false, color: 0xd6d6d6, transparent: clear, depthWrite: !clear });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    m.position.set(x, y, z);
    parent.add(m);
    let last = null;
    screens.push((t, s) => {
      if (key) { const next = String(key(s)); if (next === last) return; last = next; }
      surface.ctx.clearRect(0, 0, px, py);
      draw(surface.ctx, t, s, px, py);
      surface.texture.needsUpdate = true;
    });
    return m;
  }

  /* Yozuv kartasi: belgi, sarlavha va haqiqiy qiymatli kichik satr. */
  function drawCard(ctx, icon, title, subtitle, color) {
    panel(ctx, 4, 4, 552, 152, 30, "rgba(8,13,31,.94)", "rgba(255,255,255,.14)", 3);
    panel(ctx, 18, 22, 116, 116, 26, color);
    text(ctx, icon, 76, 84, "#071022", 62);
    text(ctx, title, 158, 58, "#ffffff", 40, "left", 800);
    text(ctx, subtitle, 158, 110, "#a9b8e0", 33, "left", 600);
  }
  function card(icon, title, subtitle, color, x, y, z, width = 2.5) {
    const surface = canvasTexture(560, 160);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: surface.texture, toneMapped: false, color: 0xe6e6e6 }));
    sprite.scale.set(width, width * 160 / 560, 1);
    sprite.position.set(x, y, z);
    scene.add(sprite);
    let last = null;
    screens.push((t, s) => {
      const line = subtitle(s);
      if (line === last) return;
      last = line;
      surface.ctx.clearRect(0, 0, 560, 160);
      drawCard(surface.ctx, icon, title, line, color);
      surface.texture.needsUpdate = true;
    });
  }
  /* Tekis (devor yoki stol oldidagi) yozuv: aylantirganda jihozga kirib ketmaydi. */
  function plate(icon, title, subtitle, color, x, y, z, width = 2.15) {
    screen(scene, width, width * 160 / 560, 560, 160, (ctx, t, s) => drawCard(ctx, icon, title, subtitle(s), color), x, y, z, { key: subtitle, clear: true });
  }

  const bezel = mat(0x0d1228, { metalness: .7, roughness: .3 });
  const steel = mat(0x303a5e, { metalness: .85, roughness: .3 });
  const wood = mat(0xc99b6d, { roughness: .36 });
  function frame(w, h, color, x, y) {
    box(scene, w + .24, h + .24, .12, bezel, x, y, WALL_Z + .2, .05);
    box(scene, w + .4, .04, .08, glow(color, 1), x, y - h / 2 - .19, WALL_Z + .2, .018);
  }
  /* Devordagi agent rasmi. */
  function picture(file, color, x, y, size) {
    const map = new THREE.TextureLoader().load(file);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    frame(size, size, color, x, y);
    add(scene, new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, toneMapped: false, color: 0xcccccc }), x, y, WALL_Z + .29);
  }
  function flat(w, h, material, x, y, z) {
    const m = add(scene, new THREE.PlaneGeometry(w, h), material, x, y, z);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    return m;
  }

  /* ---------- pol tuzilishi ---------- */
  box(scene, 25.2, .5, 16.2, mat(0x0b0f22, { metalness: .5, roughness: .5 }), 0, -.46, 0, .18).castShadow = false;
  const floor = add(scene, new THREE.BoxGeometry(24.4, .22, 15.4), mat(0xffffff, { map: tileTexture(), roughness: .34, metalness: .22 }), 0, -.11, 0);
  floor.castShadow = false;
  box(scene, 25.2, .03, .06, glow(0x4a6bff, 1.1), 0, -.2, 8.12, .01).castShadow = false;

  function platform(x, map, edge, rough) {
    flat(10.1, 13.7, mat(0xffffff, { map, roughness: rough, metalness: .08 }), x, .012, -.4);
    for (const side of [-1, 1]) {
      box(scene, .12, .045, 13.85, steel, x + side * 5.1, .022, -.4, .015).castShadow = false;
      box(scene, .035, .02, 13.7, glow(edge, 1.6), x + side * 5.0, .028, -.4, .008).castShadow = false;
    }
    box(scene, 10.3, .045, .12, steel, x, .022, 6.5, .015).castShadow = false;
    box(scene, 10.0, .02, .035, glow(edge, 1.6), x, .028, 6.4, .008).castShadow = false;
  }
  platform(-6.7, parquetTexture(), 0x41b6ff, .42);
  platform(6.7, hexTexture(), 0xb98cff, .38);

  /* o'rtadagi yo'lak: ketma-ket yonadigan yo'l belgilari */
  flat(2.7, 13.9, mat(0x171d38, { roughness: .6, metalness: .25 }), 0, .008, -.4);
  const dashes = [];
  for (let i = 0; i < 12; i++) {
    const m = box(scene, .13, .014, .52, glow(0x66d9ff, .3), 0, .018, -6.4 + i * .85, .006);
    m.castShadow = false;
    dashes.push(m);
  }
  animations.push((t) => dashes.forEach((m, i) => { m.material.emissiveIntensity = .15 + Math.max(0, Math.sin(t * 3 - i * .62)) * 1.5; }));

  /* ish joylari ostidagi halqalar: agent ishlayotgan joy yonadi */
  for (const key of ["ace", "hunter"]) {
    for (const [name, spot] of Object.entries(STATIONS[key])) {
      if (!WORK_SPOTS.includes(name)) continue;
      const material = new THREE.MeshBasicMaterial({ color: key === "ace" ? 0x41b6ff : 0xb98cff, transparent: true, opacity: .2, depthWrite: false });
      const ring = flat(1, 1, material, spot.x, .035, spot.z);
      ring.geometry = new THREE.RingGeometry(.82, .9, 64);
      const fill = flat(1, 1, material.clone(), spot.x, .03, spot.z);
      fill.geometry = new THREE.CircleGeometry(.82, 64);
      animations.push((t, s) => {
        const on = s[key].active === name;
        material.opacity = on ? .95 : .17;
        fill.material.opacity = on ? .16 + Math.sin(t * 4) * .07 : 0;
        ring.scale.setScalar(on ? 1 + Math.sin(t * 4) * .05 : 1);
      });
    }
  }

  /* poldagi hudud nomlari */
  function decal(value, color, x, z) {
    const s = canvasTexture(1024, 160);
    text(s.ctx, value.split("").join(" "), 512, 82, color, 104, "center", 800);
    flat(6, .94, new THREE.MeshBasicMaterial({ map: s.texture, transparent: true, opacity: .55, depthWrite: false, toneMapped: false }), x, .042, z);
  }
  decal("ACE", "#bfe8ff", -6.4, 2.75);
  decal("AGENT HUNTER", "#e2d1ff", 6.4, 2.75);

  /* ofis nomi: kirish tomonidagi chiroqli lavha */
  const nameplate = canvasTexture(1200, 220);
  panel(nameplate.ctx, 8, 8, 1184, 204, 60, "rgba(7,12,30,.94)", "#66d9ff", 8);
  const shine = nameplate.ctx.createLinearGradient(260, 0, 940, 0);
  shine.addColorStop(0, "#7fe0ff"); shine.addColorStop(1, "#c9a6ff");
  text(nameplate.ctx, "ZEYD O.S", 600, 116, shine, 124, "center", 800);
  flat(5.2, .95, new THREE.MeshBasicMaterial({ map: nameplate.texture, transparent: true, depthWrite: false, toneMapped: false }), 0, .06, 7);

  /* ---------- devorlar ---------- */
  box(scene, 24.7, 6.7, .3, mat(0x1d2548, { roughness: .85 }), 0, 3.35, WALL_Z - .04, .02);
  for (let x = -12; x <= 12.05; x += .36) {
    if (Math.abs(x) < 2.95) continue;
    box(scene, .15, 6.5, .05, mat(x < 0 ? 0x2a3b6c : 0x3a306d, { roughness: .75 }), x, 3.3, WALL_Z + .14, .02);
  }
  box(scene, 5.75, 6.5, .08, mat(0x141b37, { roughness: .55, metalness: .3 }), 0, 3.3, WALL_Z + .13, .03);
  for (const x of [-2.93, 2.93]) box(scene, .06, 6.5, .08, glow(0x66d9ff, 1.1), x, 3.3, WALL_Z + .19, .02);
  box(scene, 24.9, .22, .46, mat(0x10162f, { metalness: .65, roughness: .35 }), 0, 6.75, WALL_Z + .02, .08);
  box(scene, 12.2, .09, .08, glow(0x2f9fe8, 1.6), -6.1, .13, WALL_Z + .2, .03);
  box(scene, 12.2, .09, .08, glow(0x9a63f5, 1.6), 6.1, .13, WALL_Z + .2, .03);
  /* yon tomonlar: shisha to'siqlar */
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc8ff, transparent: true, opacity: .12, roughness: .04, metalness: .2, side: THREE.DoubleSide, depthWrite: false });
  for (const side of [-1, 1]) {
    box(scene, .34, .34, 15.4, mat(0x232d54, { roughness: .6 }), side * 12.28, .17, 0, .07);
    const pane = add(scene, new THREE.BoxGeometry(.06, 1.7, 15.2), glass, side * 12.28, 1.2, 0);
    pane.castShadow = false; pane.receiveShadow = false;
    box(scene, .13, .1, 15.4, steel, side * 12.28, 2.1, 0, .03);
    for (let z = -7.5; z <= 7.6; z += 2.5) box(scene, .15, 2.1, .09, steel, side * 12.28, 1.05, z, .03);
  }

  /* hudud sarlavhalari */
  function title(value, sub, color, x, width) {
    screen(scene, width, width * 190 / 760, 760, 190, (ctx, t, s) => {
      panel(ctx, 5, 5, 750, 180, 40, "rgba(7,12,30,.9)", color, 6);
      text(ctx, value, 380, 72, "#ffffff", 76, "center", 800);
      text(ctx, sub(s), 380, 142, color, 36, "center", 700);
    }, x, 5.55, WALL_Z + .27, { key: sub, clear: true });
  }
  const modeWord = (a) => ({ online: "● ishlayapti", reader: "◐ ma'lumot ulangan", offline: "○ oflayn", paused: "⏸ pauzada", demo: "namoyish" }[a.mode]);
  title("ACE", (s) => `reys xizmati · ${modeWord(s.ace)}`, BLUE, -6.3, 4.1);
  title("AGENT HUNTER", (s) => `kontent markazi · ${modeWord(s.hunter)}`, VIOLET, 6.3, 4.1);

  /* markaziy video devor: haqiqiy sonlar va oxirgi 7 kun */
  frame(5.2, 2.5, 0x58f0a6, 0, 4.95);
  screen(scene, 5.2, 2.5, 1040, 500, (ctx, t, s, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0b1530"); bg.addColorStop(1, "#060b1c");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    text(ctx, s.demo ? "ZEYD O.S · NAMOYISH" : "ZEYD O.S · BUGUN", 36, 46, s.demo ? "#f5b52e" : GREEN, 38, "left", 800);
    text(ctx, s.clock || "", w - 36, 46, "#ffffff", 44, "right", 800);
    const column = (x, name, color, items, history, keys) => {
      text(ctx, name, x, 112, color, 34, "left", 800);
      items.forEach(([label, value], i) => {
        panel(ctx, x + i * 160, 140, 148, 140, 18, "rgba(255,255,255,.05)", "rgba(255,255,255,.09)", 2);
        text(ctx, shown(value), x + i * 160 + 74, 196, "#ffffff", 62, "center", 800);
        text(ctx, label, x + i * 160 + 74, 253, "#93a3cd", 26, "center", 600);
      });
      text(ctx, "oxirgi 7 kun", x, 316, "#6f80ad", 25, "left", 600);
      const totals = history ? history.map((row) => keys.reduce((sum, k) => sum + (row[k] || 0), 0)) : [0, 0, 0, 0, 0, 0, 0];
      const max = Math.max(1, ...totals);
      totals.forEach((value, i) => {
        const tall = Math.max(5, value / max * 116);
        panel(ctx, x + i * 68, 462 - tall, 46, tall, [8, 8, 0, 0], value ? color : "#24325a");
        if (value) text(ctx, String(value), x + i * 68 + 23, 448 - tall, "#dfe8ff", 24);
      });
      if (!history) text(ctx, s.demo ? "namoyish" : "ulanmagan", x + 232, 400, "#6f80ad", 30);
    };
    column(36, "ACE", BLUE, [["reys", s.ace.flights ? s.ace.flights.length : null], ["mijoz", s.ace.clients], ["yozildi", s.ace.done]], s.ace.history, ["done"]);
    column(540, "AGENT HUNTER", VIOLET, [["joylandi", s.hunter.posted], ["navbat", s.hunter.pending], ["rad", s.hunter.rejected]], s.hunter.history, ["posted", "rejected", "attention"]);
    ctx.fillStyle = "#222d4a"; ctx.fillRect(518, 96, 3, 366);
    ctx.fillStyle = GREEN; ctx.fillRect(0, h - 7, ((t * 110) % w), 7);
  }, 0, 4.95, WALL_Z + .29);

  /* umumiy deraza: Toshkent vaqti bo'yicha kunduz yoki tun */
  frame(4.5, 2.2, 0x9fd4ff, 0, 2.08);
  screen(scene, 4.5, 2.2, 675, 330, (ctx, t, s, w, h) => {
    const hour = Number((s.clock || "12").slice(0, 2));
    const night = hour >= 18 || hour < 6;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, night ? "#070b26" : "#4aa8f5"); sky.addColorStop(1, night ? "#2b2561" : "#d5eeff");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    if (night) {
      const random = noise(11);
      for (let i = 0; i < 70; i++) disc(ctx, random() * w, random() * h * .6, .6 + random() * 1.3, `rgba(255,255,255,${.35 + .5 * Math.abs(Math.sin(t + i))})`);
      disc(ctx, 560, 66, 27, "#f4f1d8"); disc(ctx, 548, 58, 24, "#0d1131");
    } else {
      disc(ctx, 560, 66, 30, "#fff2b0");
      for (let i = 0; i < 3; i++) {
        const cx = ((t * (16 + i * 7) + i * 250) % (w + 180)) - 90;
        for (const [dx, dy, r] of [[0, 0, 24], [30, -12, 31], [64, 0, 23]]) disc(ctx, cx + dx, 70 + i * 36 + dy, r, "rgba(255,255,255,.85)");
      }
    }
    text(ctx, "✈", ((t * 55) % (w + 120)) - 60, 104 - Math.sin(t * .6) * 16, night ? "#e8ecff" : "#12396b", 52);
    const random = noise(5);
    for (let x = 0; x < w; x += 38) {
      const tall = 50 + random() * 115;
      ctx.fillStyle = night ? "#11102e" : "#5d7fa8"; ctx.fillRect(x, h - tall, 33, tall);
      for (let y = h - tall + 9; y < h - 8; y += 16) {
        for (let k = 0; k < 2; k++) {
          ctx.fillStyle = night ? (random() > .45 ? "#ffd988" : "#262450") : "rgba(220,240,255,.7)";
          ctx.fillRect(x + 6 + k * 13, y, 7, 8);
        }
      }
    }
    ctx.fillStyle = "#18203f";
    for (const x of [w / 3, w * 2 / 3]) ctx.fillRect(x - 3, 0, 6, h);
  }, 0, 2.08, WALL_Z + .29);

  /* ---------- Ace ish joylari ---------- */
  frame(3.35, 2.5, 0x41b6ff, -9.5, 2.95);
  screen(scene, 3.35, 2.5, 670, 500, (ctx, t, s, w, h) => {
    ctx.fillStyle = "#071126"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#10285a"; ctx.fillRect(0, 0, w, 76);
    text(ctx, "✈  OCHIQ REYSLAR", w / 2, 40, "#a8e0ff", 40, "center", 800);
    const flights = s.demo ? null : s.ace.flights;
    if (!flights || !flights.length) {
      text(ctx, s.demo ? "namoyish" : flights ? "ochiq reys yo'q" : "jadval ulanmagan", w / 2, h / 2 + 30, "#6e80b0", 34);
      return;
    }
    flights.slice(0, 6).forEach((f, i) => {
      const y = 116 + i * 63;
      const lit = s.ace.active === "flights" && Math.floor(t * 2) % Math.min(flights.length, 6) === i;
      ctx.fillStyle = lit ? "#3a3410" : i % 2 ? "#0d1a36" : "#102043"; ctx.fillRect(14, y - 28, w - 28, 56);
      text(ctx, f.date.slice(0, 5), 30, y, lit ? "#ffd45e" : "#8fd6ff", 32, "left", 800);
      text(ctx, clip(f.route, 22), 140, y - 9, "#ffffff", 28, "left", 700);
      text(ctx, clip(f.airline || "", 26), 140, y + 18, "#7f93c4", 19, "left", 600);
      panel(ctx, w - 112, y - 21, 84, 42, 12, f.full ? "#a52c45" : "#12774a");
      text(ctx, String(f.count), w - 70, y + 1, "#ffffff", 30);
    });
    if (flights.length > 6) text(ctx, `yana ${flights.length - 6} ta reys`, w / 2, h - 14, "#6e80b0", 20);
  }, -9.5, 2.95, WALL_Z + .29);

  picture("img/ace.webp", 0x41b6ff, -6.3, 3.35, 1.6);

  frame(1.5, 2.15, 0x9fd4ff, -3.95, 2.6);
  screen(scene, 1.5, 2.15, 240, 344, (ctx, t, s, w) => {
    ctx.fillStyle = "#0f2e58"; ctx.fillRect(0, 0, w, 344);
    text(ctx, "ADMIN", w / 2, 42, "#ffffff", 42, "center", 800);
    disc(ctx, w / 2, 144, 48, "#3a6bb4");
    panel(ctx, 48, 204, 144, 80, [54, 54, 10, 10], "#3a6bb4");
    const waiting = s.demo ? 0 : s.ace.waiting;
    text(ctx, waiting == null ? "ulanmagan" : waiting ? `${waiting} ta kutmoqda` : "navbat bo'sh", w / 2, 316, waiting ? "#ffd45e" : "#9fc4f5", 25);
    if (s.ace.alerts > 0) {
      disc(ctx, 196, 94, 32 + Math.sin(t * 6) * 3, "#ff5470");
      text(ctx, String(s.ace.alerts), 196, 96, "#ffffff", 36);
    }
  }, -3.95, 2.6, WALL_Z + .29);
  box(scene, 1.95, .13, .55, wood, -3.95, 1.33, WALL_Z + .46, .04);
  cyl(scene, .13, .13, .07, mat(0xd9b75a, { metalness: .9, roughness: .2 }), -4.5, 1.43, WALL_Z + .5);
  ball(scene, .09, mat(0xd9b75a, { metalness: .9, roughness: .2 }), -4.5, 1.5, WALL_Z + .5);

  function desk(x) {
    box(scene, 2.65, .1, 1.14, wood, x, 1.08, .72, .045);
    box(scene, 2.36, .74, .07, mat(0x151d3b, { roughness: .5, metalness: .25 }), x, .62, 1.22, .03);
    for (const side of [-1, 1]) {
      box(scene, .09, 1.02, .09, steel, x + side * 1.21, .52, .28, .03);
      box(scene, .09, 1.02, .09, steel, x + side * 1.21, .52, 1.15, .03);
      box(scene, .09, .07, .96, steel, x + side * 1.21, .05, .72, .02);
    }
  }
  function monitor(key, x, color, turn) {
    const g = new THREE.Group();
    g.position.set(x, 1.13, .74);
    g.rotation.y = turn;
    scene.add(g);
    cyl(g, .17, .21, .035, steel, 0, .02, 0);
    box(g, .06, .24, .05, steel, 0, .14, 0, .02);
    box(g, .93, .58, .05, bezel, 0, .51, 0, .022);
    const draw = (ctx, t, s, w, h) => {
      ctx.fillStyle = "#0a1124"; ctx.fillRect(0, 0, w, h);
      if (!s[key].online) { text(ctx, "oflayn", w / 2, h / 2, "#44527d", 26); return; }
      ctx.fillStyle = "#18264a"; ctx.fillRect(0, 0, w, 24);
      for (const [i, c] of ["#ff6b6b", "#ffd45e", "#58f0a6"].entries()) disc(ctx, 14 + i * 16, 12, 5, c);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 3 ? color : "#58f0a6";
        ctx.fillRect(16 + (i % 3) * 14, 38 + i * 20, 48 + 148 * Math.abs(Math.sin(t * (s[key].active === "desk" ? 3.5 : .5) + i * 1.4)), 8);
      }
    };
    screen(g, .85, .5, 260, 160, draw, 0, .51, .029);
    screen(g, .85, .5, 260, 160, draw, 0, .51, -.029).rotation.y = Math.PI;
  }
  function deskSet(key, x, side, accent) {
    desk(x);
    monitor(key, x + side * .92, accent, -side * 2.45);
    box(scene, .76, .032, .27, mat(0xe6ecfa, { roughness: .32 }), x - side * .02, 1.147, .42, .012);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) box(scene, .05, .01, .038, mat(0x8290bd), x - side * .02 - .31 + c * .062, 1.17, .325 + r * .062, .004);
    box(scene, .11, .045, .17, mat(0xe6ecfa, { roughness: .28 }), x - side * .56, 1.152, .42, .022);
    cyl(scene, .095, .08, .2, mat(key === "ace" ? 0xffb74d : 0x43e8ff, { roughness: .22 }), x - side * .98, 1.23, .6);
    [0, 1, 2].forEach((i) => { box(scene, .38, .012, .48, mat(0xf4f1e8), x - side * .55, 1.136 + i * .013, .94, .004).rotation.y = i * .09 - .06; });
    cyl(scene, .12, .14, .035, steel, x - side * 1.08, 1.148, 1);
    box(scene, .035, .46, .035, steel, x - side * 1.08, 1.38, 1, .012).rotation.z = side * .25;
    cyl(scene, .05, .12, .14, mat(key === "ace" ? 0x2f8fe0 : 0x7a57ca, { metalness: .4 }), x - side * .99, 1.62, .96).rotation.z = side * .9;
    /* kreslo: o'tirganda stolga suriladi, turganda chetga chiqadi */
    const chair = new THREE.Group();
    scene.add(chair);
    const seatColor = mat(key === "ace" ? 0x2563b0 : 0x6443b8, { roughness: .75 });
    box(chair, .8, .13, .74, seatColor, 0, .57, 0, .06);
    box(chair, .74, .94, .12, seatColor, 0, 1.15, -.43, .06);
    box(chair, .44, .2, .13, mat(0x141a33, { roughness: .8 }), 0, 1.45, -.42, .06);
    for (const s of [-1, 1]) { box(chair, .08, .26, .08, steel, s * .44, .72, -.05, .03); box(chair, .12, .06, .46, bezel, s * .44, .87, .02, .028); }
    cyl(chair, .055, .055, .45, steel, 0, .29, 0);
    for (let i = 0; i < 5; i++) {
      const angle = i / 5 * Math.PI * 2;
      box(chair, .07, .05, .42, steel, Math.sin(angle) * .2, .09, Math.cos(angle) * .2, .02).rotation.y = angle;
      ball(chair, .055, bezel, Math.sin(angle) * .4, .06, Math.cos(angle) * .4);
    }
    chair.position.set(x + side * 1.75, 0, -.8);
    animations.push((t, s) => {
      const seated = s[key].active === "desk";
      chair.position.x += ((seated ? x : x + side * 1.75) - chair.position.x) * .14;
      chair.position.z += ((seated ? -.42 : -.8) - chair.position.z) * .14;
    });
  }

  deskSet("ace", -4.4, 1, "#58d0ff");
  plate("📝", "ISH STOLI", (s) => (s.ace.done == null ? "arizalar" : `bugun ${s.ace.done} yozildi`), BLUE, -4.4, .66, 1.27);
  const steam = [0, 1].map(() => ball(scene, .045, mat(0xffffff, { transparent: true, opacity: .4 }), -5.38, 1.4, .6));
  animations.push((t) => steam.forEach((puff, i) => {
    const k = (t * .6 + i * .5) % 1;
    puff.position.set(-5.38 + Math.sin(k * 7) * .05, 1.36 + k * .42, .6);
    puff.material.opacity = .45 * (1 - k);
    puff.castShadow = false;
  }));

  desk(-8.5);
  box(scene, 1.16, .17, .74, mat(0xe8eefc, { roughness: .22, metalness: .22 }), -8.5, 1.22, .72, .06);
  box(scene, .98, .02, .58, mat(0x0c1830, { roughness: .06, metalness: .65 }), -8.5, 1.31, .72, .008);
  const laser = box(scene, .94, .025, .035, glow(0x4dffb0, 3), -8.5, 1.33, .72, .01);
  animations.push((t, s) => { laser.visible = s.ace.active === "scanner"; laser.position.z = .72 + Math.sin(t * 3) * .25; });
  box(scene, .34, .025, .46, mat(0x14265a, { roughness: .4 }), -9.45, 1.15, .6, .008).rotation.y = .35;
  plate("🛂", "PASPORT SKANERI", () => "rasm botda o'qiladi", BLUE, -8.5, .66, 1.27);

  box(scene, 1, 2.7, 1.6, mat(0x0f6a42, { metalness: .4, roughness: .36 }), -11.35, 1.35, -3.3, .09);
  const drawers = [0, 1, 2, 3].map((i) => {
    const d = new THREE.Group();
    d.position.set(-10.82, .43 + i * .62, -3.3);
    scene.add(d);
    box(d, .1, .53, 1.38, mat(0x1fa463, { metalness: .32, roughness: .33 }), 0, 0, 0, .035);
    box(d, .07, .07, .46, mat(0xd9ffe9, { metalness: .85, roughness: .18 }), .08, .08, 0, .025);
    box(d, .02, .12, .3, mat(0xf4f1e8), .06, -.11, 0, .006);
    return d;
  });
  animations.push((t, s) => drawers.forEach((d, i) => {
    const goal = s.ace.active === "sheets" && i === 2 ? -10.45 : -10.82;
    d.position.x += (goal - d.position.x) * .12;
  }));
  card("▦", "GOOGLE SHEETS", (s) => (s.ace.clients == null ? "jadval ulanmagan" : `${s.ace.clients} ta mijoz`), GREEN, -10.7, 3.35, -3.3, 2.7);

  /* globus: reyslar atrofida aylanadigan samolyot */
  const globe = new THREE.Group();
  globe.position.set(-10.75, 0, 1.35);
  scene.add(globe);
  cyl(globe, .36, .46, .14, steel, 0, .07, 0);
  cyl(globe, .06, .08, .8, steel, 0, .5, 0);
  const earth = canvasTexture(512, 256);
  earth.ctx.fillStyle = "#1d6fc4"; earth.ctx.fillRect(0, 0, 512, 256);
  const land = noise(61);
  for (let i = 0; i < 26; i++) {
    const x = land() * 512, y = 40 + land() * 176;
    for (let j = 0; j < 7; j++) disc(earth.ctx, x + land() * 54 - 27, y + land() * 34 - 17, 5 + land() * 15, "#3fb56e");
  }
  const sphere = add(globe, new THREE.SphereGeometry(.52, 48, 32), mat(0xffffff, { map: earth.texture, roughness: .45, metalness: .1 }), 0, 1.42, 0);
  const orbit = new THREE.Group();
  orbit.position.set(0, 1.42, 0); orbit.rotation.z = .42;
  globe.add(orbit);
  add(orbit, new THREE.TorusGeometry(.72, .012, 8, 72), glow(0x66d9ff, 1.4), 0, 0, 0).rotation.x = Math.PI / 2;
  const jet = add(orbit, new THREE.ConeGeometry(.06, .2, 4), glow(0xffffff, 1.2), .72, 0, 0);
  animations.push((t) => {
    sphere.rotation.y = t * .25;
    jet.position.set(Math.cos(t * .9) * .72, 0, Math.sin(t * .9) * .72);
    jet.rotation.set(Math.PI / 2, 0, t * .9);
  });

  /* ---------- Agent Hunter ish joylari ---------- */
  frame(2.65, 2.65, 0x43e8ff, 4.3, 2.9);
  screen(scene, 2.65, 2.65, 530, 530, (ctx, t, s) => {
    ctx.fillStyle = "#081020"; ctx.fillRect(0, 0, 530, 530);
    ctx.strokeStyle = "rgba(67,232,255,.4)"; ctx.lineWidth = 3;
    for (const r of [78, 156, 234]) { ctx.beginPath(); ctx.arc(265, 265, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = "rgba(67,232,255,.28)"; ctx.fillRect(30, 264, 470, 2); ctx.fillRect(264, 30, 2, 470);
    const sources = s.demo ? null : s.hunter.sources;
    if (!s.hunter.online) { text(ctx, "radar o'chiq", 265, 265, "#5b78a8", 38); return; }
    const a = t * (s.hunter.active === "radar" ? 3.4 : 1.3);
    for (let i = 0; i < 14; i++) {
      ctx.beginPath(); ctx.moveTo(265, 265); ctx.arc(265, 265, 234, a - (i + 1) * .055, a - i * .055); ctx.closePath();
      ctx.fillStyle = `rgba(67,232,255,${.34 - i * .023})`; ctx.fill();
    }
    (sources || ["", "", ""]).slice(0, 5).forEach((name, i) => {
      const angle = i * 1.9 + .7, radius = 88 + (i % 3) * 54;
      const x = 265 + Math.cos(angle) * radius, y = 265 + Math.sin(angle) * radius;
      disc(ctx, x, y, 12 + Math.sin(t * 3 + i) * 3, "#ffc844");
      if (name) text(ctx, clip(name, 18), Math.min(Math.max(x, 100), 430), y + 32, "#ffffff", 25);
    });
  }, 4.3, 2.9, WALL_Z + .29);
  plate("📡", "KANALLAR RADARI", (s) => (s.hunter.sources ? `${s.hunter.sources.length} ta manba` : "ulanmagan"), VIOLET, 4.3, 1.02, WALL_Z + .3, 2.6);

  picture("img/hunter.webp", 0x9a63f5, 6.75, 3.35, 1.5);

  const lights = [];
  for (const x of [8.8, 10.5]) {
    box(scene, 1.42, 3.55, 1.04, mat(0x151033, { metalness: .7, roughness: .28 }), x, 1.78, -6.7, .07);
    box(scene, .05, 3.35, .03, glow(0x9a63f5, 1.2), x - .66, 1.78, -6.16, .01);
    for (let i = 0; i < 9; i++) {
      box(scene, 1.16, .26, .05, mat(0x2b2360, { metalness: .65, roughness: .32 }), x, .43 + i * .355, -6.17, .02);
      for (let j = 0; j < 6; j++) box(scene, .045, .13, .02, bezel, x + .03 + j * .085, .43 + i * .355, -6.14, .006);
      for (let j = 0; j < 3; j++) lights.push({ m: ball(scene, .034, glow(0x43e8ff, 1.9), x - .44 + j * .14, .43 + i * .355, -6.13), seed: i * 2 + j * 3 + x });
    }
  }
  animations.push((t, s) => {
    const speed = s.hunter.active === "ai" ? 13 : 2.5;
    for (const { m, seed } of lights) {
      const color = !s.hunter.online ? 0x35305c : Math.sin(t * speed + seed) > 0 ? 0x43e8ff : 0xb98cff;
      m.material.color.setHex(color); m.material.emissive.setHex(color);
      m.material.emissiveIntensity = s.hunter.online ? 1.9 : .1;
    }
  });
  card("🧠", "AI TAHLIL", (s) => (s.hunter.pending == null ? "ulanmagan" : `navbatda ${s.hunter.pending}`), VIOLET, 9.65, 4.15, -6, 2.5);

  deskSet("hunter", 4.4, -1, "#43e8ff");
  const holo = mat(0x4dffb0, { transparent: true, opacity: .26, emissive: 0x4dffb0, emissiveIntensity: 1.1 });
  const holoPlates = [0, 1].map((i) => box(scene, .72 - i * .16, .46 - i * .1, .022, holo, 3.35 + i * .35, 1.75 + i * .45, .95 - i * .2, .01));
  animations.push((t, s) => holoPlates.forEach((p, i) => {
    p.visible = s.hunter.active === "desk"; p.castShadow = false;
    p.rotation.y = Math.sin(t * 1.5 + i) * .4; p.position.y = 1.75 + i * .45 + Math.sin(t * 2.2 + i * 2) * .06;
  }));
  plate("🧹", "TOZALASH STOLI", (s) => (s.hunter.waiting == null ? "reklama va raqam" : `qo'lda ko'rish: ${s.hunter.waiting}`), VIOLET, 4.4, .66, 1.27);

  cyl(scene, .46, .64, .24, steel, 10.4, .12, -2);
  cyl(scene, .07, .12, 2.15, mat(0x9d8ce0, { metalness: .82, roughness: .22 }), 10.4, 1.2, -2);
  for (const y of [.9, 1.45, 1.95]) add(scene, new THREE.TorusGeometry(.16, .028, 10, 28), steel, 10.4, y, -2).rotation.x = Math.PI / 2;
  const dish = add(scene, new THREE.SphereGeometry(.36, 32, 16, 0, Math.PI * 2, 0, Math.PI * .36), mat(0xdfe6ff, { metalness: .6, roughness: .25, side: THREE.DoubleSide }), 10.15, 1.75, -1.85);
  dish.rotation.set(-.7, 0, 1.15);
  const beacon = ball(scene, .24, glow(0x43e8ff, 1.9), 10.4, 2.45, -2);
  const rings = [0, 1, 2].map(() => {
    const ring = add(scene, new THREE.TorusGeometry(1, .024, 8, 64), new THREE.MeshBasicMaterial({ color: 0x43e8ff, transparent: true }), 10.4, 2.45, -2);
    ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    return ring;
  });
  animations.push((t, s) => {
    beacon.material.emissiveIntensity = s.hunter.online ? 1.9 : .1;
    rings.forEach((ring, i) => {
      const k = (t * 1.1 + i / 3) % 1;
      ring.visible = s.hunter.active === "publish";
      ring.scale.setScalar(.3 + k * 1.25); ring.material.opacity = 1 - k;
    });
  });
  card("📢", "NASHR", (s) => (s.hunter.posted == null ? "ulanmagan" : `bugun ${s.hunter.posted} post`), "#43e8ff", 10.45, 3.35, -2, 2.3);

  cyl(scene, .47, .37, .95, mat(0xb93a54, { metalness: .55, roughness: .32 }), 9.05, .48, 1.65);
  for (let i = 0; i < 16; i++) {
    const angle = i / 16 * Math.PI * 2;
    box(scene, .035, .76, .035, mat(0xff8a9d, { metalness: .55, roughness: .3 }), 9.05 + Math.sin(angle) * .43, .48, 1.65 + Math.cos(angle) * .43, .014);
  }
  const lid = cyl(scene, .53, .53, .11, mat(0xff7d92, { metalness: .55, roughness: .28 }), 9.05, 1.02, 1.65);
  animations.push((t, s) => {
    const open = s.hunter.active === "trash" ? Math.abs(Math.sin(t * 4)) : 0;
    lid.position.y = 1.02 + open * .3; lid.rotation.z = -open * .35;
  });
  card("🗑", "RAD QUTISI", (s) => (s.hunter.rejected == null ? "ulanmagan" : `bugun ${s.hunter.rejected} ta`), "#ff7d92", 9.35, 1.85, 1.75, 2.2);

  /* ---------- umumiy dam olish burchagi ---------- */
  function sofa(x, color, dark) {
    const base = mat(dark, { roughness: .92 }), cloth = mat(color, { roughness: .92 });
    box(scene, 2.85, .34, 1.18, base, x, .3, 5.35, .14);
    for (const side of [-1, 1]) box(scene, 1.22, .22, .98, cloth, x + side * .62, .55, 5.43, .11);
    box(scene, 2.85, 1.08, .34, base, x, .86, 4.7, .16);
    for (const side of [-1, 1]) {
      box(scene, 1.2, .62, .2, cloth, x + side * .62, 1.03, 4.9, .1);
      box(scene, .34, .52, 1.18, cloth, x + side * 1.42, .73, 5.35, .16);
      for (const z of [4.82, 5.85]) cyl(scene, .05, .035, .14, wood, x + side * 1.3, .07, z);
    }
    box(scene, .5, .46, .16, mat(0xffc844, { roughness: .88 }), x + .92, .92, 5.07, .08).rotation.z = .2;
  }
  sofa(-6.2, 0x3a82d1, 0x255089);
  sofa(6.2, 0x7a57ca, 0x4a338a);
  cyl(scene, 1.92, 1.92, .016, mat(0x9a7640, { roughness: 1 }), 0, .026, 5.05).castShadow = false;
  cyl(scene, 1.7, 1.7, .018, mat(0xe3bd74, { roughness: 1 }), 0, .03, 5.05).castShadow = false;
  add(scene, new THREE.TorusGeometry(1.92, .022, 8, 96), glow(0xffc844, 1.1), 0, .045, 5.05).rotation.x = Math.PI / 2;
  cyl(scene, .66, .66, .07, wood, 0, .96, 5.15);
  cyl(scene, .08, .08, .9, steel, 0, .49, 5.15);
  cyl(scene, .36, .42, .05, steel, 0, .06, 5.15);
  for (const [x, color] of [[-.32, 0x41b6ff], [.32, 0xb98cff]]) {
    cyl(scene, .095, .08, .19, mat(color, { roughness: .18 }), x, 1.09, 5.1);
    add(scene, new THREE.TorusGeometry(.055, .016, 8, 20), mat(color, { roughness: .18 }), x + Math.sign(x) * .1, 1.09, 5.1);
  }
  box(scene, .52, .6, .42, mat(0x2d3552, { metalness: .75, roughness: .22 }), 0, 1.29, 5.38, .08);
  box(scene, .3, .15, .025, glow(0xffb74d, 1.2), 0, 1.44, 5.6, .01);
  box(scene, .34, .05, .12, mat(0xc8d2ee, { metalness: .85, roughness: .2 }), 0, 1.12, 5.62, .02);
  plate("☕", "TANAFFUS", () => "umumiy burchak", "#ffc844", 0, .52, 5.84, 1.7);

  function plant(x, z, scale) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.scale.setScalar(scale);
    scene.add(g);
    cyl(g, .34, .24, .58, mat(0xe7e2da, { roughness: .45 }), 0, .29, 0);
    cyl(g, .36, .36, .06, mat(0xc99b6d, { roughness: .5 }), 0, .57, 0);
    const random = noise(Math.round(Math.abs(x * 100 + z * 10)) + 3);
    for (let i = 0; i < 28; i++) {
      const angle = i * 2.4, reach = .08 + random() * .3;
      const leaf = ball(g, .17, mat([0x237a47, 0x2fae62, 0x58d48a][i % 3], { roughness: .55 }), Math.cos(angle) * reach, .76 + random() * .78, Math.sin(angle) * reach);
      leaf.scale.set(.5, 1.3, .18);
      leaf.rotation.set(Math.sin(angle) * .75, -angle, -Math.cos(angle) * .75);
    }
    animations.push((t) => { g.rotation.z = Math.sin(t * .9 + x) * .014; });
  }
  plant(-11.3, 6.4, 1.2); plant(11.3, 6.4, 1.2); plant(-2.45, -6.75, .85); plant(2.45, -6.75, .85); plant(-11.3, 3.4, .9); plant(11.3, -4.4, .95);

  /* kitob javoni va suv apparati */
  const shelf = mat(0x8a6446, { roughness: .55 });
  for (const y of [.08, .72, 1.36]) box(scene, .58, .08, 1.9, shelf, -11.7, y, -.55, .03);
  for (const z of [-1.5, .4]) box(scene, .58, 1.36, .08, shelf, -11.7, .72, z, .03);
  const books = noise(23);
  for (const y of [.12, .76]) {
    for (let z = -1.38; z < .28; z += .15) {
      const tall = .34 + books() * .2;
      box(scene, .4, tall, .11, mat([0x41b6ff, 0xffc844, 0xff7d92, 0x58d48a, 0xb98cff][Math.floor(books() * 5)], { roughness: .5 }), -11.7, y + tall / 2, z, .015);
    }
  }
  box(scene, .62, 1.15, .62, mat(0xe6ecfa, { roughness: .3 }), 11.6, .58, 4, .1);
  cyl(scene, .26, .26, .62, mat(0x7fd0ff, { transparent: true, opacity: .55, roughness: .04, metalness: .22 }), 11.6, 1.48, 4);
  box(scene, .06, .09, .16, glow(0x41b6ff, 1), 11.27, .82, 4, .02);

  /* ---------- yorug'lik ---------- */
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x3d3150, 1));
  const sun = new THREE.DirectionalLight(0xffedd6, 2.15);
  sun.position.set(7, 15, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 45 });
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; sun.shadow.radius = 4;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x8fb8ff, .6);
  fill.position.set(-9, 7, 6);
  scene.add(fill);
  const zone = (color, x) => { const l = new THREE.PointLight(color, 0, 17, 1.4); l.position.set(x, 4.2, -1.2); scene.add(l); return l; };
  const aceLight = zone(0x55bbff, -6), hunterLight = zone(0xb37dff, 6);
  animations.push((t, s) => {
    aceLight.intensity += ((s.ace.online ? 19 : 4) - aceLight.intensity) * .06;
    hunterLight.intensity += ((s.hunter.online ? 19 : 4) - hunterLight.intensity) * .06;
  });

  let drawn = -1;
  return {
    update(t, state) {
      for (const animate of animations) animate(t, state);
      if (t - drawn < .09) return;
      drawn = t;
      for (const draw of screens) draw(t, state);
    },
  };
}
