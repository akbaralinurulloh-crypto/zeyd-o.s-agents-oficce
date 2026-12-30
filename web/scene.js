/* Open space ofis: to'siqsiz keng zal, ikki qatorda oltita bo'lim. Har juft agentga 24×15 joy.
   Joylashuv roster.js dan hisoblanadi. Agent ekranlari faqat haqiqiy ma'lumotni ko'rsatadi;
   bezak plakatlarida son yozilmaydi. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { add, box, ball, cyl } from "./characters3d.js";
import { AGENTS, BY_KEY, ROOMS, ROOM_BY_ID } from "./roster.js";

/* ---------- o'lchamlar va joylar ---------- */
const ROOM_W = 24;
const ROOM_D = 15;
const HALL = 2.5;                       // yo'lakning yarim kengligi
const HALF_W = ROOM_W * 1.5;
const BACK_Z = -HALL - ROOM_D;
const FRONT_Z = HALL + ROOM_D;
const DESK_LINE = 7.1;                  // bo'lim ichida stol turgan chiziq (bo'limning orqa chetidan)
const SIDE = 6;                         // agent yarmining markazi (bo'lim markazidan)
const AISLE = 1.15;                     // xonalar orasidagi o'tish yo'lining yarim kengligi
const WALL_END = 5.2;                   // o'sha yo'lni ajratgan oyna devor tugaydigan joy (bo'lim orqasidan)
const PROPS = "assets/v1/props/";

export const roomX = (room) => (room.col - 1) * ROOM_W;
const roomZ = (room) => (room.row ? HALL : BACK_Z);
const doorZ = (room) => (room.row ? HALL : -HALL);
export const roomCenter = (id) => ({ x: roomX(ROOM_BY_ID[id]), z: roomZ(ROOM_BY_ID[id]) + ROOM_D / 2 });
export const FLOOR = { halfWidth: HALF_W + .6, centerZ: 0 };
/* Bo'lim nomlari sahifa ustida oddiy matn bilan yoziladi: har qanday masofada tiniq. */
export const SIGNS = ROOMS.map((room) => ({
  id: room.id, name: room.name, color: room.color, x: roomX(room), y: room.row ? .1 : 8.1, z: room.row ? FRONT_Z + .9 : BACK_Z,
}));

/* face — burilish burchagi (0 = tomoshabinga qaraydi); arm — qaysi qo'l bilan ko'rsatadi; seat — o'tirib ishlaydi. */
function stationsFor(agent) {
  const room = ROOM_BY_ID[agent.room];
  const x = roomX(room), z = roomZ(room), s = agent.side, o = x + s * SIDE;
  const arm = s > 0 ? "R" : "L";
  const spots = {
    board: { x: o - s * 4.1, z: z + 2.3, face: s * .75, arm },
    desk: { x: o, z: z + 6, face: 0, arm: "R", seat: true },
    tool: { x: o + s * 2.3, z: z + 9.6, face: s * .85, arm },
    rest: { x: o - s * 1.6, z: z + 11, face: -s * .15, arm: "R" },
    chat: { x: o - s * .8, z: z + 10.4, face: 0, arm: "R" },
    coffee: { x: x + s * 2, z: room.row ? 1.4 : -1.4, face: 0, arm: "R" },
    mate: { x: x - s * 4.4, z: z + 8.9, face: Math.PI + s * .4, arm: "R" },   // hamxonasining stoli oldi
  };
  if (agent.key === "ace") Object.assign(spots, { flights: spots.board, admin: spots.board, scanner: spots.tool, sheets: spots.tool, middle: spots.rest, sofa: spots.rest });
  if (agent.key === "hunter") Object.assign(spots, { radar: spots.board, ai: spots.board, publish: spots.tool, trash: spots.tool, middle: spots.rest, sofa: spots.rest });
  if (agent.key === "ceo") {
    spots.meet = { x: x + SIDE, z: z + 6.3, face: 0, arm: "R" };
    spots.mate = spots.meet;   // rahbarning hamxonasi yo'q: yig'ilish stoli
    ROOMS.forEach((other) => {
      spots[`tour_${other.id}`] = { x: roomX(other) - 3.2, z: other.row ? 1.3 : -1.3, face: other.row ? 0 : Math.PI, arm: "R" };
    });
  }
  return spots;
}
export const STATIONS = Object.fromEntries(AGENTS.map((agent) => [agent.key, stationsFor(agent)]));
/* Agentlar o'zaro xabari: boshqa agentning stoli oldiga borib gapiradi. */
for (const agent of AGENTS) {
  for (const other of AGENTS) {
    if (agent === other) continue;
    const desk = STATIONS[other.key].desk;
    STATIONS[agent.key][`visit_${other.key}`] = { x: desk.x - other.side * .3, z: desk.z + 2.5, face: Math.PI, arm: "R" };
  }
}

const roomAt = (p) => (Math.abs(p.z) < HALL ? null : ROOMS.find((r) => r.row === (p.z > 0 ? 1 : 0) && Math.abs(p.x - roomX(r)) <= ROOM_W / 2));

/* Jihozlarni aylanib o'tadigan yo'l: bo'lim o'rtasidagi o'tish joyi va umumiy yo'lak. */
export function route(from, to) {
  const out = doorway(from), into = doorway(to);
  const points = walk(out || from, into || to);
  if (out) points.unshift(out);
  if (into) points.push({ x: to.x, z: to.z });
  return points;
}

function doorway(p) {
  const room = roomAt(p);
  if (!room || p.z - roomZ(room) >= WALL_END + .4 || Math.abs(p.x - roomX(room)) <= AISLE) return null;
  return { x: p.x, z: roomZ(room) + WALL_END + .6 };
}

function walk(from, to) {
  const a = roomAt(from), b = roomAt(to);
  let points;
  if (a === b) {
    const line = a ? roomZ(a) + DESK_LINE : 0;
    points = a && (from.z - line) * (to.z - line) < 0 ? [{ x: roomX(a), z: from.z }, { x: roomX(a), z: to.z }, to] : [to];
  } else {
    points = [];
    if (a) points.push({ x: roomX(a), z: from.z }, { x: roomX(a), z: doorZ(a) });
    points.push({ x: a ? roomX(a) : from.x, z: 0 }, { x: b ? roomX(b) : to.x, z: 0 });
    if (b) points.push({ x: roomX(b), z: doorZ(b) }, { x: roomX(b), z: to.z });
    points.push(to);
  }
  return points.map((p) => ({ x: p.x, z: p.z }));
}

/* Renderer: yozuvlar tiniq bo'lishi uchun xiralashtiruvchi effektlarsiz, zich piksel bilan chiziladi. */
export function createStage(container, scene, camera) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;   // jihozlar qimirlamaydi: soya bir marta hisoblanadi
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.prepend(renderer.domElement);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .5;
  const sky = canvasTexture(8, 256);
  const g = sky.ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#7fb0e6"); g.addColorStop(.6, "#c4ddf3"); g.addColorStop(1, "#e9f1f7");
  sky.ctx.fillStyle = g; sky.ctx.fillRect(0, 0, 8, 256);
  scene.background = sky.texture;
  scene.fog = new THREE.Fog(0xd5e6f4, 150, 430);

  return {
    renderer,
    canvas: renderer.domElement,
    resize(w, h) {
      renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2));
      renderer.setSize(w, h, false);
    },
    render: () => renderer.render(scene, camera),
  };
}

/* ---------- chizma yordamchilari ---------- */
function canvasTexture(width, height, scale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale; canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return { ctx, texture, width, height };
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

function shape(ctx, points, color) {
  ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
}

const clip = (value, n) => (value.length > n ? `${value.slice(0, n - 1)}…` : value);
const shown = (value) => (value == null ? "—" : String(value));

/* Takrorlanadigan tasodifiy son: har safar bir xil naqsh chiqadi. */
function noise(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* ---------- suratli materiallar ---------- */
/* Tekstura kelguncha material o'z rangida turadi. */
function textured(material, file, { key = "map", srgb = true, repeat } = {}) {
  new THREE.TextureLoader().load(PROPS + file, (texture) => {
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (repeat) texture.repeat.set(...repeat);
    texture.anisotropy = 16;
    material[key] = texture;
    material.needsUpdate = true;
  });
  return material;
}
const wooden = (color, repeat) => textured(new THREE.MeshStandardMaterial({ color, roughness: .4 }), "wood_floor/Diffuse.jpg", { repeat });

/* ---------- materiallar va birlashtirish ---------- */
const cache = new Map();
function paint(color, roughness = .72, metalness = 0, extra) {
  const key = `${color}|${roughness}|${metalness}|${extra ? JSON.stringify(extra) : ""}`;
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));
  return cache.get(key);
}
const lit = (color, power = 1) => paint(color, .6, 0, { emissive: color, emissiveIntensity: power });

/* Guruhdagi qo'zg'almas shakllarni material bo'yicha birlashtiradi: chizish ancha yengillashadi. */
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const bins = new Map();
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const key = `${mesh.material.uuid}|${mesh.castShadow}`;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(mesh);
  });
  const merged = [...bins.values()].map((meshes) => {
    const parts = meshes.map((mesh) => {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return g.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts, false), meshes[0].material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = true;
    return mesh;
  });
  group.clear();
  group.add(...merged);
}

const MODE_WORD = { online: "ishlayapti", reader: "ma'lumot ulangan", offline: "ulanmagan", paused: "to'xtatilgan" };
const MODE_COLOR = { online: "#58f0a6", reader: "#41b6ff", offline: "#aab4d4", paused: "#ffd45e" };

export function buildOffice(scene, onChange = () => {}) {
  const screens = [];
  const animations = [];
  const deco = new THREE.Group();       // qo'zg'almas jihozlar: oxirida birlashtiriladi
  scene.add(deco);

  /* Chizib turiladigan ekran (2 barobar zichlikda). `key` bo'lsa, faqat mazmuni o'zgarganda qayta chiziladi. */
  function screen(parent, w, h, px, py, draw, x, y, z, { key, clear = false } = {}) {
    const surface = canvasTexture(px, py, 2);
    const material = new THREE.MeshBasicMaterial({ map: surface.texture, toneMapped: false, transparent: clear, depthWrite: !clear });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    m.position.set(x, y, z);
    parent.add(m);
    let last = null;
    screens.push((t, s) => {
      if (key) { const next = String(key(s, t)); if (next === last) return; last = next; }
      surface.ctx.clearRect(0, 0, px, py);
      draw(surface.ctx, t, s);
      surface.texture.needsUpdate = true;
    });
    return m;
  }
  function flat(parent, w, h, material, x, y, z) {
    const m = add(parent, new THREE.PlaneGeometry(w, h), material, x, y, z);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    return m;
  }
  const group = (parent, x, y, z, turn = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = turn;
    parent.add(g);
    return g;
  };
  const still = (m) => { m.castShadow = false; return m; };
  const moving = (build) => { const g = new THREE.Group(); scene.add(g); build(g); g.traverse((o) => { o.castShadow = false; }); mergeStatic(g); return g; };

  const black = paint(0x23262e, .42, .55);
  const steel = paint(0x8d96a8, .28, .85);
  const white = paint(0xf4f1ea, .35);
  const oak = wooden(0xf0d2ac, [1, .5]);
  const walnut = wooden(0xb9855a, [1, .5]);
  const chrome = paint(0xc3c9d2, .24, 1);
  const leather = paint(0x23262d, .45, .1);
  const frame = paint(0x2b2f36, .35, .7);
  const glass = new THREE.MeshStandardMaterial({ color: 0xd6ecff, roughness: .05, transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide });
  const bezel = paint(0x11151f, .3, .6);
  const terracotta = paint(0xc9714e, .65);

  /* ---------- umumiy jihozlar ---------- */
  const plants = [];
  function plant(x, z, scale = 1) { plants.push([x, z, scale]); }
  function loadPlants() {
    new GLTFLoader().load(`${PROPS}potted_plant_04/potted_plant_04.gltf`, ({ scene: model }) => {
      model.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      plants.forEach(([x, z, scale], i) => {
        const copy = model.clone();
        copy.position.set(x, 0, z);
        copy.scale.setScalar(4.6 * scale);
        copy.rotation.y = i * 2.4;
        scene.add(copy);
      });
      onChange();
    });
  }

  /* Oyna devor: qora ramka va shaffof oyna. axis "z" — chuqurlik bo'ylab, "x" — eniga. */
  function partition(x, z0, z1, height = 3.1) {
    const length = z1 - z0, middle = (z0 + z1) / 2, parts = Math.max(1, Math.round(length / 2.6));
    for (let i = 0; i <= parts; i++) box(deco, .1, height, .1, frame, x, height / 2, z0 + i * length / parts, .02);
    box(deco, .12, .1, length, frame, x, height, middle, .02);
    box(deco, .12, .14, length, frame, x, .07, middle, .02);
    const pane = add(scene, new THREE.PlaneGeometry(length, height - .2), glass, x, height / 2, middle);
    pane.rotation.y = Math.PI / 2;
    pane.castShadow = false;
  }

  /* Panorama deraza va uning ortidagi shahar hamda kuzgi daraxtlar. */
  function windows(z) {
    const width = HALF_W * 2 + 2.2, parts = Math.round(width / 4.1);
    still(box(deco, width, .45, .3, white, 0, .22, z, .06));
    for (let i = 0; i <= parts; i++) still(box(deco, .16, 6.2, .18, frame, -width / 2 + i * width / parts, 3.5, z, .03));
    for (const y of [.5, 4.6]) still(box(deco, width, .09, .16, frame, 0, y, z, .02));
    still(box(deco, width + .4, .3, .5, frame, 0, 6.65, z, .08));
    add(scene, new THREE.PlaneGeometry(width, 6.1), glass, 0, 3.55, z).castShadow = false;
  }

  function outdoors() {
    const random = noise(137), dummy = new THREE.Object3D();
    const ground = add(scene, new THREE.PlaneGeometry(700, 700), paint(0x626c7d, 1), 0, -6, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.castShadow = false;

    const facades = ["#9aa9bd", "#bcb4a6", "#7f93ad", "#c6cfda"].map((base) => {
      const surface = canvasTexture(128, 256);
      surface.ctx.fillStyle = base; surface.ctx.fillRect(0, 0, 128, 256);
      for (let y = 8; y < 250; y += 18) for (let x = 7; x < 120; x += 16) { surface.ctx.fillStyle = random() > .5 ? "#d6eafa" : "#87abd0"; surface.ctx.fillRect(x, y, 10, 11); }
      return new THREE.MeshBasicMaterial({ map: surface.texture });
    });
    const block = new THREE.BoxGeometry(1, 1, 1);
    const building = (x, z, w, h, i) => {
      const m = add(scene, block, facades[i % 4], x, -6 + h / 2, z);
      m.scale.set(w, h, w);
      m.castShadow = false;
    };
    for (let i = 0; i < 80; i++) building(-90 + random() * 180, BACK_Z - 24 - random() * 60, 3 + random() * 5, 5 + random() * 10, i);
    for (let i = 0; i < 50; i++) building((i % 2 ? 1 : -1) * (HALF_W + 16 + random() * 40), BACK_Z + random() * 50, 3 + random() * 5, 4 + random() * 7, i);

    const spots = [];
    for (let x = -HALF_W - 2; x <= HALF_W + 2; x += 4.4) spots.push([x + random() * 2, .6 + random() * 1.6, BACK_Z - 4.5 - random() * 3.5, 1.8 + random() * .7]);
    for (const side of [-1, 1]) for (let z = BACK_Z + 2; z < FRONT_Z; z += 5.5) spots.push([side * (HALF_W + 4.5 + random() * 2), -1.2 + random(), z + random() * 2, 1.5 + random() * .6]);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.1, .18, 1, 8), paint(0x5b4434, 1), spots.length);
    const perTree = 300;
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, flatShading: true }), spots.length * perTree);
    const tones = [0xd9822b, 0xe8a33d, 0xc25a22, 0xf0b84a, 0xb8481f].map((c) => new THREE.Color(c));
    spots.forEach(([x, y, z, size], n) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, (y - 6) / 2, z); dummy.scale.set(size, y + 6, size); dummy.updateMatrix();
      trunks.setMatrixAt(n, dummy.matrix);
      for (let i = 0; i < perTree; i++) {
        const a = random() * Math.PI * 2, u = random() * 2 - 1, r = Math.cbrt(random()) * size, q = Math.sqrt(1 - u * u);
        dummy.position.set(x + Math.cos(a) * q * r * 1.15, y + u * r * .85, z + Math.sin(a) * q * r * .85);
        dummy.rotation.set(random() * 3, random() * 3, random() * 3); dummy.scale.setScalar(.13 + random() * .15); dummy.updateMatrix();
        leaves.setMatrixAt(n * perTree + i, dummy.matrix);
        leaves.setColorAt(n * perTree + i, tones[Math.floor(random() * tones.length)]);
      }
    });
    scene.add(trunks, leaves);
  }

  function sofa(x, z, turn, color, width = 3.2) {
    const g = group(deco, x, 0, z, turn);
    const cloth = paint(color, .92);
    box(g, width, .42, 1.15, cloth, 0, .36, 0, .16);
    box(g, width, .8, .34, cloth, 0, .88, -.46, .15);
    for (const side of [-1, 1]) {
      box(g, .32, .42, 1.15, cloth, side * (width / 2 - .1), .7, 0, .14);
      box(g, .1, .16, .1, black, side * (width / 2 - .25), .08, .4, .03);
      box(g, .62, .5, .22, white, side * width * .24, .86, -.24, .1);
    }
  }
  /* Charm ofis kreslosi: o'tirg'ich balandligi odam modeliga mos. */
  function officeChair(g, cover) {
    box(g, .82, .14, .76, cover, 0, .62, 0, .065);
    const back = group(g, 0, 1.18, -.42);
    back.rotation.x = -.08;
    box(back, .74, .92, .11, cover, 0, 0, 0, .055);
    box(back, .5, .22, .15, cover, 0, .54, .01, .07);
    box(back, .1, .44, .05, chrome, 0, -.52, -.03, .02);
    for (const side of [-1, 1]) { box(g, .09, .06, .48, cover, side * .45, .93, -.04, .025); box(g, .05, .3, .07, chrome, side * .45, .77, -.12, .02); }
    cyl(g, .055, .055, .47, chrome, 0, .31, 0);
    for (let i = 0; i < 5; i++) {
      const angle = i / 5 * Math.PI * 2;
      box(g, .07, .05, .44, chrome, Math.sin(angle) * .22, .1, Math.cos(angle) * .22, .02).rotation.y = angle;
      ball(g, .055, black, Math.sin(angle) * .42, .055, Math.cos(angle) * .42);
    }
  }
  function chair(x, z, turn, color) {
    officeChair(group(deco, x, 0, z, turn), color == null ? leather : paint(color, .5, .1));
  }
  function coffeeTable(x, z, radius = .8) {
    cyl(deco, radius, radius, .09, walnut, x, .62, z);
    cyl(deco, .09, .09, .6, black, x, .3, z);
    cyl(deco, radius * .55, radius * .6, .05, black, x, .03, z);
    cyl(deco, .1, .08, .18, terracotta, x + radius * .35, .76, z);
  }
  function beanbag(x, z, color) {
    const seat = ball(deco, .72, paint(color, .95), x, .42, z);
    seat.scale.set(1, .62, 1);
    const back = ball(deco, .5, paint(color, .95), x, .78, z - .34);
    back.scale.set(1.1, .9, .55);
  }
  function lamp(x, z) {
    cyl(deco, .32, .36, .07, black, x, .04, z);
    cyl(deco, .035, .035, 2.7, black, x, 1.4, z);
    still(cyl(deco, .24, .46, .45, lit(0xffd9a0, .75), x, 2.9, z));
  }
  function shelf(x, z, turn, width = 2.6) {
    const g = group(deco, x, 0, z, turn);
    for (const dx of [-width / 2, width / 2]) box(g, .09, 2.5, .6, walnut, dx, 1.25, 0, .02);
    const random = noise(Math.round(Math.abs(x * 11 + z)) + 9);
    for (let level = 0; level < 4; level++) {
      const y = .12 + level * .76;
      box(g, width, .07, .6, walnut, 0, y, 0, .02);
      if (level === 3) break;
      for (let dx = -width / 2 + .2; dx < width / 2 - .2;) {
        const w = .09 + random() * .11, h = .36 + random() * .24;
        box(g, w, h, .4, paint([0x3f6fd1, 0xe0674f, 0xf2b33d, 0x2f9e75, 0x8a63c9, 0xe9e4da][Math.floor(random() * 6)], .7), dx + w / 2, y + .04 + h / 2, 0, .015);
        dx += w + .03;
      }
    }
  }
  function suitcase(parent, x, y, z, color, turn = 0) {
    const g = group(parent, x, y, z, turn);
    box(g, .85, 1, .36, paint(color, .45, .15), 0, .56, 0, .09);
    for (const side of [-1, 1]) { box(g, .05, .96, .38, black, side * .24, .56, 0, .015); cyl(g, .07, .07, .1, black, side * .3, .05, 0); }
    box(g, .4, .1, .08, black, 0, 1.13, 0, .03);
  }
  function tripod(x, z, height) {
    for (let i = 0; i < 3; i++) {
      const leg = cyl(deco, .035, .035, height, black, x + Math.cos(i * 2.09) * .28, height / 2 - .02, z + Math.sin(i * 2.09) * .28);
      leg.rotation.set(Math.sin(i * 2.09) * (.55 / height), 0, -Math.cos(i * 2.09) * (.55 / height));
    }
  }
  /* Oyoqli plakat: matn va shakllar tiniq, son yozilmaydi. */
  function poster(w, h, px, py, draw, x, z, { turn = 0, base = .9, key = () => 1 } = {}) {
    const g = group(scene, x, 0, z, turn);
    still(box(g, w + .16, h + .16, .1, black, 0, base + h / 2, 0, .04));
    for (const side of [-1, 1]) { still(box(g, .09, base + .1, .09, black, side * w * .36, (base + .1) / 2, 0, .03)); still(box(g, .12, .07, .75, black, side * w * .36, .035, 0, .025)); }
    screen(g, w, h, px, py, (ctx, t, s) => draw(ctx, px, py, s), 0, base + h / 2, .06, { key });
  }

  /* ---------- pol, devor, yo'lak ---------- */
  still(box(deco, HALF_W * 2 + 3, .6, FRONT_Z - BACK_Z + 4.4, paint(0x1a1f2e, .5, .4), 0, -.52, .8, .2));
  const parquet = new THREE.MeshStandardMaterial({ color: 0xf1e3d0, roughness: .55 });
  textured(parquet, "wood_floor/Diffuse.jpg", { repeat: [24, 12] });
  textured(parquet, "wood_floor/nor_gl.jpg", { key: "normalMap", srgb: false, repeat: [24, 12] });
  still(add(scene, new THREE.BoxGeometry(HALF_W * 2 + 2.2, .22, FRONT_Z - BACK_Z + 3.6), parquet, 0, -.12, .8));
  flat(scene, HALF_W * 2, HALL * 2 - .8, paint(0xb9bcc4, .8), 0, .008, 0);

  /* har bir agentning xonasi: gilam, nom yozuvi */
  for (const agent of AGENTS) {
    const room = ROOM_BY_ID[agent.room];
    const o = roomX(room) + agent.side * SIDE, z = roomZ(room);
    const tint = new THREE.Color(agent.color);
    flat(scene, 9.4, 8.2, paint(tint.clone().lerp(new THREE.Color(0xd8d2c6), .74).getHex(), .96), o, .012, z + 7.4);
    for (const dz of [-1, 1]) flat(deco, 9.4, .14, paint(tint.getHex(), .8), o, .022, z + 7.4 + dz * 4.1);
    const label = screen(scene, 6.4, .9, 640, 90, (ctx) => text(ctx, `${agent.name.toUpperCase()} XONASI`, 320, 46, "#2b3147", 44, "center", 800),
      o, .035, z + 10.9, { key: () => 1, clear: true });
    label.rotation.x = -Math.PI / 2;
  }

  windows(BACK_Z - .8);
  outdoors();
  screen(scene, 10, 1.5, 1000, 150, (ctx) => {
    panel(ctx, 5, 5, 990, 140, 40, "#10162b", "#66d9ff", 8);
    text(ctx, "ZEYD O.S", 500, 80, "#ffffff", 96, "center", 800);
  }, -ROOM_W / 2, 7.65, BACK_Z - .7, { key: () => 1, clear: true });

  /* bo'limlar va xonalar orasida oyna devorlar */
  for (const x of [-ROOM_W / 2, ROOM_W / 2]) {
    partition(x, BACK_Z - .6, -HALL - .4);
    partition(x, HALL + .4, FRONT_Z - 3);
    for (const z of [-HALL + .2, HALL - .2]) plant(x, z, .9);
  }
  for (const room of ROOMS) {
    const x = roomX(room), z = roomZ(room);
    partition(x - AISLE, z + .2, z + WALL_END);
    if (room.id !== "boss") { partition(x + AISLE, z + .2, z + WALL_END); continue; }
    partition(x + AISLE, z + .2, z + 5);       // majlislar zali devori, o'rtada eshik o'rni
    partition(x + AISLE, z + 8.4, z + 13.2);
  }
  for (const x of [-HALF_W - .9, HALF_W + .9]) {
    partition(x, BACK_Z - .6, -HALL - .4);
    partition(x, HALL + .4, FRONT_Z - 1);
    for (const z of [BACK_Z + 1, -HALL - 1.5, HALL + 1.5, FRONT_Z - .5]) plant(x - Math.sign(x) * .9, z, 1.1);
  }
  /* yo'lak uchlari: choyxona va suv */
  for (const side of [-1, 1]) {
    const x = side * (HALF_W - 1.2);
    box(deco, 1.3, 1.1, 3.2, walnut, x, .55, 0, .1);
    box(deco, 1.45, .1, 3.35, white, x, 1.15, 0, .04);
    box(deco, .6, .75, .55, black, x, 1.58, -.8, .08);
    still(box(deco, .03, .14, .3, lit(0xffb74d, 1.2), x - side * .31, 1.7, -.8, .01));
    [terracotta, white, terracotta].forEach((m, i) => cyl(deco, .11, .09, .22, m, x, 1.31, .1 + i * .4));
    cyl(deco, .36, .36, 1.2, white, x - side * 2.2, .6, -1.5);
    cyl(deco, .3, .3, .7, paint(0x8fd3ff, .1, .1, { transparent: true, opacity: .6 }), x - side * 2.2, 1.55, -1.5);
  }

  /* ---------- agent ish joyi: katta ekran, stol, monitor, kreslo ---------- */
  function drawHeader(ctx, agent, state) {
    ctx.fillStyle = "#0b1430"; ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = "#16234a"; ctx.fillRect(0, 0, 640, 90);
    ctx.fillStyle = agent.color; ctx.fillRect(0, 88, 640, 6);
    text(ctx, agent.name, 22, 46, "#ffffff", 46, "left", 800);
    text(ctx, MODE_WORD[state.mode], 618, 46, MODE_COLOR[state.mode], 28, "right", 800);
  }

  function drawWaiting(ctx, agent, message) {
    text(ctx, agent.icon, 320, 210, agent.color, 100);
    text(ctx, message, 320, 320, "#c3cdec", 40);
  }

  function drawFigures(ctx, agent, state) {
    const figures = (state.figures || []).slice(0, 4);
    if (!figures.length) { drawWaiting(ctx, agent, "Ma'lumot ulanmagan"); return; }
    figures.forEach(([label, value], i) => {
      const wide = figures.length === 3 && i === 2;
      const x = wide ? 16 : 16 + (i % 2) * 308, y = 104 + Math.floor(i / 2) * 124;
      panel(ctx, x, y, wide ? 608 : 300, 116, 18, "#1b2850");
      const size = shown(value).length > 12 ? 31 : shown(value).length > 7 ? 40 : 68;   // so'zli qiymat sig'sin
      text(ctx, shown(value), x + 18, y + 40, "#ffffff", size, "left", 800);
      text(ctx, label, x + 18, y + 92, "#c3cdec", 32, "left", 600);
    });
    if (state.line) text(ctx, clip(state.line, 40), 320, 374, agent.color, 29, "center", 700);
  }

  function drawFlights(ctx, agent, state) {
    const flights = state.flights;
    if (!flights || !flights.length) {
      drawWaiting(ctx, agent, flights ? "Ochiq reys yo'q" : "Jadval ulanmagan");
      return;
    }
    flights.slice(0, 5).forEach((f, i) => {
      const y = 124 + i * 55;
      ctx.fillStyle = i % 2 ? "#121f42" : "#182a55"; ctx.fillRect(10, y - 26, 620, 52);
      text(ctx, f.date.slice(0, 5), 24, y, "#9ee0ff", 36, "left", 800);
      text(ctx, clip(f.route, 22), 138, y, "#ffffff", 32, "left", 700);
      panel(ctx, 528, y - 21, 90, 42, 12, f.full ? "#b02f49" : "#137f4f");
      text(ctx, String(f.count), 573, y + 1, "#ffffff", 34, "center", 800);
    });
  }

  function drawRadar(ctx, agent, state, t) {
    const sources = state.sources;
    const cx = 160, cy = 230;
    ctx.strokeStyle = "rgba(185,140,255,.6)"; ctx.lineWidth = 3;
    for (const r of [42, 84, 124]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    if (state.online) {
      const a = t * (state.active === "radar" ? 3.4 : 1.3);
      for (let i = 0; i < 12; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 124, a - (i + 1) * .06, a - i * .06); ctx.closePath();
        ctx.fillStyle = `rgba(185,140,255,${.4 - i * .032})`; ctx.fill();
      }
      for (let i = 0; i < Math.min((sources || []).length, 6); i++) {
        const angle = i * 1.9 + .7, radius = 48 + (i % 3) * 30;
        disc(ctx, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 9 + Math.sin(t * 3 + i) * 2, "#ffc844");
      }
    }
    [["Joylandi", state.posted], ["Navbatda", state.pending], ["Rad etildi", state.rejected]].forEach(([label, value], i) => {
      const y = 104 + i * 98;
      panel(ctx, 322, y, 302, 88, 16, "#1b2850");
      text(ctx, shown(value), 340, y + 45, "#ffffff", 56, "left", 800);
      text(ctx, label, 608, y + 45, "#c3cdec", 30, "right", 600);
    });
    text(ctx, sources ? `${sources.length} ta manba` : "Ulanmagan", cx, 380, "#cbb0ff", 30);
  }

  /* Old qator ekranlari alohida guruhda: orqa qatorga qaralganda ko'rinishni to'smasligi uchun yashiriladi. */
  const front = new THREE.Group();
  const frontFrames = new THREE.Group();
  front.add(frontFrames);
  scene.add(front);
  const frames = (z) => (z > 0 ? frontFrames : deco);

  function wallScreen(x, z, w, h, draw, key) {
    still(box(frames(z), w + .22, h + .22, .14, bezel, x, .9 + h / 2, z, .06));
    for (const side of [-1, 1]) { still(box(frames(z), .14, 1, .14, black, x + side * w * .34, .5, z, .04)); still(box(frames(z), .2, .08, 1, black, x + side * w * .34, .04, z, .03)); }
    screen(z > 0 ? front : scene, w, h, 640, 400, draw, x, .9 + h / 2, z + .09, { key });
  }

  function boardScreen(agent) {
    const room = ROOM_BY_ID[agent.room];
    const x = roomX(room) + agent.side * SIDE, z = roomZ(room) + .6;
    const mine = (s) => s.agents[agent.key];
    const radar = agent.key === "hunter";
    still(box(frames(z), 6.9, .07, .1, lit(new THREE.Color(agent.color).getHex(), .9), x, .84, z + .04, .02));
    wallScreen(x, z, 6.8, 4.25, (ctx, t, s) => {
      const state = mine(s);
      drawHeader(ctx, agent, state);
      if (agent.key === "ace") drawFlights(ctx, agent, state);
      else if (radar) drawRadar(ctx, agent, state, t);
      else drawFigures(ctx, agent, state);
    }, (s, t) => JSON.stringify([mine(s).mode, mine(s).figures, mine(s).line, mine(s).flights, mine(s).posted,
      mine(s).pending, mine(s).rejected, mine(s).sources?.length, radar && mine(s).online ? Math.floor(t * 8) : 0]));
  }

  function workplace(agent) {
    const spot = STATIONS[agent.key].desk;
    const x = spot.x, z = spot.z + 1.12, s = agent.side;
    const color = new THREE.Color(agent.color);
    box(deco, 3, .1, 1.2, agent.key === "ceo" ? walnut : oak, x, 1.08, z, .045);
    box(deco, 2.7, .6, .07, paint(color.clone().multiplyScalar(.55).getHex(), .7), x, .68, z + .52, .03);
    for (const side of [-1, 1]) {
      box(deco, .08, 1.02, 1.1, black, x + side * 1.42, .52, z, .03);
      box(deco, .55, .85, 1, oak, x + side * 1.05, .47, z - .02, .05);
    }
    box(deco, .8, .032, .28, black, x, 1.147, z - .42, .012);
    box(deco, .12, .045, .18, black, x + s * .6, 1.152, z - .42, .022);
    cyl(deco, .1, .08, .22, paint(color.getHex(), .3), x + s * .75, 1.24, z + .05);
    for (let i = 0; i < 3; i++) box(deco, .4, .012, .5, white, x + s * .3, 1.136 + i * .013, z + .24, .004).rotation.y = i * .09 - .06;
    /* stol chirog'i */
    cyl(deco, .14, .16, .05, black, x + s * 1.22, 1.15, z + .34);
    cyl(deco, .025, .025, .6, black, x + s * 1.22, 1.45, z + .34);
    still(cyl(deco, .08, .19, .2, lit(0xffe2ac, .8), x + s * 1.1, 1.78, z + .3));

    /* monitor: agent o'tirib ishlaganda chiziqlar yuguradi */
    const monitor = new THREE.Group();
    monitor.position.set(x - s * .92, 1.13, z + .05);
    monitor.rotation.y = s * .45;
    scene.add(monitor);
    cyl(monitor, .17, .21, .035, black, 0, .02, 0);
    box(monitor, .07, .24, .05, black, 0, .14, 0, .02);
    box(monitor, 1, .62, .05, bezel, 0, .53, 0, .022);
    mergeStatic(monitor);
    screen(monitor, .92, .54, 170, 100, (ctx, t, st) => {
      const mine = st.agents[agent.key];
      ctx.fillStyle = "#101a38"; ctx.fillRect(0, 0, 170, 100);
      if (!mine.online) { text(ctx, "o'chiq", 85, 50, "#8f9ecb", 24); return; }
      if (mine.active === "desk") {
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = i % 2 ? agent.color : "#58f0a6";
          ctx.fillRect(14, 14 + i * 16, 28 + 112 * Math.abs(Math.sin(t * 3.5 + i * 1.4)), 7);
        }
      } else text(ctx, agent.icon, 85, 52, agent.color, 50);
    }, 0, .53, .03, { key: (st, t) => `${st.agents[agent.key].online}|${st.agents[agent.key].active === "desk" ? Math.floor(t * 8) : "-"}` });

    /* kreslo: o'tirganda stolga suriladi, turganda chetga chiqadi */
    const seat = new THREE.Group();
    scene.add(seat);
    officeChair(seat, paint(color.clone().multiplyScalar(.32).getHex(), .45, .1));
    seat.traverse((o) => { o.castShadow = false; });
    mergeStatic(seat);
    seat.position.set(x - s * 1.9, 0, spot.z - .05);
    animations.push((t, st) => {
      const seated = st.agents[agent.key].active === "desk";
      seat.position.x += ((seated ? x : x - s * 1.9) - seat.position.x) * .14;
    });

    /* ish halqasi: agent turgan ish joyi yonadi */
    const ring = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    animations.push((t, st) => {
      const active = st.agents[agent.key].active;
      const at = ["coffee", "chat", "rest", "sofa", "middle", "mate"].includes(active) || /^(tour|visit)_/.test(String(active)) ? null : STATIONS[agent.key][active];
      ring.visible = Boolean(at) && st.agents[agent.key].online;
      if (at) ring.position.set(at.x, .045, at.z);
      ring.scale.setScalar(1 + Math.sin(t * 4) * .05);
    });
  }

  for (const agent of AGENTS) { boardScreen(agent); workplace(agent); }

  /* ---------- bo'lim jihozlari ---------- */
  /* o — agent yarmining markazi, s — tashqi tomon, z — bo'limning orqa cheti */
  const half = (key) => {
    const agent = BY_KEY[key], room = ROOM_BY_ID[agent.room];
    return { o: roomX(room) + agent.side * SIDE, s: agent.side, z: roomZ(room), x: roomX(room) };
  };
  const isUsing = (s, key, ...names) => names.includes(s.agents[key].active);
  const heading = (ctx, w, value, color) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, 74);
    text(ctx, value, w / 2, 40, "#ffffff", 40, "center", 800);
  };
  const board = (w, h, title, color, body, x, z, options) => poster(w, h, w * 150, h * 150, (ctx, px, py, s) => {
    ctx.fillStyle = "#f6f3ec"; ctx.fillRect(0, 0, px, py);
    heading(ctx, px, title, color);
    body(ctx, px, py, s);
  }, x, z, options);

  /* ===== CEO ===== */
  {
    const { o, z, x } = half("ceo");
    const meet = x + SIDE;
    /* majlislar zali: gilam, katta stol, sakkizta kreslo, papkalar */
    flat(scene, 10.4, 11.4, paint(0x333a55, .96), meet, .014, z + 8.4);
    for (const dz of [-1, 1]) flat(deco, 10.4, .16, paint(0xd8ae4a, .5, .5), meet, .024, z + 8.4 + dz * 5.7);
    const title = screen(scene, 7, .9, 700, 90, (ctx) => text(ctx, "MAJLISLAR ZALI", 350, 46, "#ffd45e", 52, "center", 800),
      meet - .6, .04, z + 12.3, { key: () => 1, clear: true });
    title.rotation.x = -Math.PI / 2;
    box(deco, 7, .11, 2.6, walnut, meet, 1.075, z + 9, .05);
    for (const dx of [-2.4, 2.4]) box(deco, .16, 1.02, 1.9, chrome, meet + dx, .51, z + 9, .04);
    box(deco, 4.8, .1, .14, chrome, meet, .82, z + 9, .03);
    const folders = [0xf2c94c, 0x6c8ecf, 0xd9d4c7];
    [-2.4, 0, 2.4].forEach((dx, i) => {
      chair(meet + dx, z + 7.45, 0);
      chair(meet + dx, z + 10.55, Math.PI);
      for (const side of [-1, 1]) {
        box(deco, .46, .012, .6, white, meet + dx - .14, 1.138, z + 9 + side * .78, .004).rotation.y = .1 * side;
        box(deco, .5, .05, .64, paint(folders[(i + (side > 0 ? 1 : 0)) % 3], .6), meet + dx + .48, 1.155, z + 9 + side * .62, .008).rotation.y = -.18 * side;
        cyl(deco, .08, .07, .2, paint(0x9fd8ff, .08, .1, { transparent: true, opacity: .55 }), meet + dx - .65, 1.23, z + 9 + side * .45);
      }
    });
    chair(meet - 4.2, z + 9, Math.PI / 2);
    chair(meet + 4.2, z + 9, -Math.PI / 2);

    /* umumiy holat ekrani */
    wallScreen(meet, z + .6, 7.6, 4.75, (ctx, t, s) => {
      ctx.fillStyle = "#0b1430"; ctx.fillRect(0, 0, 640, 400);
      ctx.fillStyle = "#16234a"; ctx.fillRect(0, 0, 640, 78);
      text(ctx, "JAMOA HOLATI", 20, 40, "#58f0a6", 38, "left", 800);
      text(ctx, (s.clock || "").slice(0, 5), 620, 40, "#ffffff", 44, "right", 800);
      AGENTS.forEach((agent, i) => {
        const col = i < 6 ? 0 : 1, row = i < 6 ? i : i - 6;
        const px = 28 + col * 314, py = 108 + row * 52;
        const state = s.agents[agent.key];
        disc(ctx, px, py, 12, MODE_COLOR[state.mode]);
        text(ctx, agent.name, px + 22, py, "#ffffff", 30, "left", 700);
        if (state.alerts > 0) {
          panel(ctx, px + 252, py - 19, 44, 38, 19, "#b02f49");
          text(ctx, String(state.alerts), px + 274, py + 1, "#ffffff", 26, "center", 800);
        }
      });
    }, (s) => JSON.stringify([s.clock?.slice(0, 5), AGENTS.map((a) => [s.agents[a.key].mode, s.agents[a.key].alerts])]));

    /* globus */
    const gx = o - 4.4, gz = z + 9.6;
    cyl(deco, .45, .55, .16, walnut, gx, .08, gz);
    cyl(deco, .07, .09, 1, steel, gx, .62, gz);
    const earth = canvasTexture(512, 256);
    earth.ctx.fillStyle = "#1d6fc4"; earth.ctx.fillRect(0, 0, 512, 256);
    const land = noise(61);
    for (let i = 0; i < 26; i++) {
      const ex = land() * 512, ey = 40 + land() * 176;
      for (let j = 0; j < 7; j++) disc(earth.ctx, ex + land() * 54 - 27, ey + land() * 34 - 17, 5 + land() * 15, "#3fb56e");
    }
    const sphere = add(scene, new THREE.SphereGeometry(.68, 32, 24), paint(0xffffff, .45, .1, { map: earth.texture }), gx, 1.75, gz);
    animations.push((t) => { sphere.rotation.y = t * .25; });

    shelf(o - 5, z + 3.8, Math.PI / 2, 3);
    /* mukofotlar javoni */
    box(deco, .7, .9, 2.4, walnut, o - 5.1, .45, z + 6.8, .08);
    for (const [dz, h] of [[-.75, .55], [0, .8], [.75, .55]]) {
      cyl(deco, .14, .18, .1, black, o - 5.1, .95, z + 6.8 + dz);
      cyl(deco, .04, .04, h * .5, paint(0xffd45e, .2, .85), o - 5.1, 1 + h * .25, z + 6.8 + dz);
      cyl(deco, .24, .09, h * .55, paint(0xffd45e, .2, .85), o - 5.1, 1 + h * .75, z + 6.8 + dz);
    }
    /* mehmon burchagi */
    sofa(o - .6, z + 13.8, Math.PI, 0x2b2e38, 3.6);
    sofa(o - 3.8, z + 12.4, Math.PI / 2, 0x2b2e38, 2.4);
    coffeeTable(o - .6, z + 12.2);
    lamp(o - 4.2, z + 14.2);
    plant(o + 2.4, z + 14, 1.2);
    board(3.4, 2.1, "BOSH MAQSAD", "#8a6b1f", (ctx, w, h, s) => {
      const f = s?.agents.ceo.goal?.followers;
      if (!f || f.current == null) {
        text(ctx, "Haqiqiy lid", w / 2, 140, "#1a2140", 52, "center", 800);
        text(ctx, "va haqiqiy sotuv", w / 2, 202, "#1a2140", 44, "center", 700);
        text(ctx, "Muhtasham Travel", w / 2, 272, "#6b7390", 30);
        return;
      }
      text(ctx, `${f.current} / ${f.target}`, w / 2, 130, "#1a2140", 56, "center", 800);
      text(ctx, `obunachi · ${f.deadline} gacha`, w / 2, 180, "#4a5272", 30);
      panel(ctx, 30, 210, w - 60, 30, 15, "#d9d3c4");
      panel(ctx, 30, 210, Math.max(30, (w - 60) * Math.min(f.current / f.target, 1)), 30, 15, "#8a6b1f");
      text(ctx, `kuniga +${f.needed_per_day} kerak`, w / 2, 278, "#1a2140", 32, "center", 700);
    }, meet + 3.6, z + 13.6, { turn: -.3, base: .6, key: (s) => JSON.stringify(s.agents.ceo.goal?.followers ?? null) });
    plant(meet - 4.4, z + 13.6, 1.2);
  }

  /* ===== KONTENT: kontent ovchisi ===== */
  {
    const { o, s, z } = half("content_hunter");
    /* lentalar devori: telefon formatidagi videolar navbat bilan almashadi */
    const wall = group(scene, o + s * 4.9, 0, z + 5.6, -s * 1.15);
    still(box(wall, 3.5, 3.3, .14, bezel, 0, 2.1, 0, .06));
    for (const side of [-1, 1]) still(box(wall, .1, .5, .7, black, side * 1.4, .22, 0, .03));
    for (let i = 0; i < 8; i++) {
      screen(wall, .72, 1.46, 90, 182, (ctx, t) => {
        const hue = (i * 47 + Math.floor(t / 2.5) * 63) % 360;
        const g = ctx.createLinearGradient(0, 0, 0, 182);
        g.addColorStop(0, `hsl(${hue} 75% 66%)`); g.addColorStop(1, `hsl(${(hue + 60) % 360} 60% 34%)`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, 90, 182);
        disc(ctx, 45, 82, 23, "rgba(255,255,255,.85)");
        shape(ctx, [[38, 69], [38, 95], [59, 82]], "#1a2140");
        ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.fillRect(10, 154, 56, 6); ctx.fillRect(10, 166, 38, 5);
      }, -1.23 + (i % 4) * .82, 2.9 - Math.floor(i / 4) * 1.58, .09, { key: (st, t) => Math.floor(t / 2.5) });
    }
    /* magnit: kontentni tortib oladi */
    const mx = o + s * 4.2, mz = z + 9.6;
    cyl(deco, .6, .7, .5, white, mx, .25, mz);
    const magnet = moving((g) => {
      add(g, new THREE.TorusGeometry(.55, .2, 14, 28, Math.PI), paint(0xe0483a, .3, .3), 0, .5, 0);
      for (const side of [-1, 1]) {
        box(g, .4, .55, .4, paint(0xe0483a, .3, .3), side * .55, .25, 0, .05);
        box(g, .42, .26, .42, steel, side * .55, -.14, 0, .05);
      }
    });
    magnet.position.set(mx, 1.2, mz);
    animations.push((t, st) => { magnet.position.y = 1.2 + Math.sin(t * (isUsing(st, "content_hunter", "tool") ? 5 : 1.4)) * .1; magnet.rotation.y = t * .5; });
    shelf(o + s * 3.4, z + 14, Math.PI, 3);
    for (let i = 0; i < 3; i++) {
      box(deco, 1.1, .65, .85, paint([0xe9a24a, 0xd88a34, 0xf2b866][i], .8), o - s * 3.8 + (i === 2 ? .55 : i * 1.15), i === 2 ? 1 : .34, z + 13.4, .05);
    }
    tripod(o - s * 1.2, z + 13.2, 1.7);
    box(deco, .55, 1, .07, black, o - s * 1.2, 2.1, z + 13.2, .03);
    still(box(deco, .46, .86, .03, lit(0x6fc3ff, .8), o - s * 1.2, 2.1, z + 13.25, .01));
    plant(o + s * 5.2, z + 1.6, 1.2, terracotta);
  }

  /* ===== KONTENT: video tahlilchi ===== */
  {
    const { o, s, z } = half("video_analyst");
    /* montaj pulti: uch ekranli vaqt chizig'i */
    const desk = group(scene, o + s * 4.8, 0, z + 5.4, -s * 1.15);
    still(box(desk, 3.8, .12, 1, oak, 0, 1.05, 0, .045));
    for (const side of [-1, 1]) still(box(desk, .1, 1, .9, black, side * 1.8, .5, 0, .03));
    for (let i = -1; i <= 1; i++) {
      still(box(desk, 1.2, .8, .06, bezel, i * 1.24, 1.78, -.2, .025));
      still(box(desk, .07, .3, .07, black, i * 1.24, 1.22, -.22, .02));
      screen(desk, 1.1, .7, 176, 112, (ctx, t, st) => {
        ctx.fillStyle = "#14102a"; ctx.fillRect(0, 0, 176, 112);
        ctx.fillStyle = "#3a2f63"; ctx.fillRect(8, 8, 160, 60);
        shape(ctx, [[78, 24], [78, 54], [104, 39]], "#ff7d92");
        for (let row = 0; row < 3; row++) {
          for (let c = 0; c < 6; c++) { ctx.fillStyle = ["#ff7d92", "#43e8ff", "#ffd45e"][(c + row + i + 3) % 3]; ctx.fillRect(8 + c * 27, 74 + row * 12, 23, 9); }
        }
        ctx.fillStyle = "#ffffff"; ctx.fillRect(8 + ((t * (st.agents.video_analyst.online ? 40 : 0) + i * 50 + 200) % 160), 72, 3, 38);
      }, i * 1.24, 1.78, -.16, { key: (st, t) => (st.agents.video_analyst.online ? Math.floor(t * 6) : 0) });
    }
    for (let i = 0; i < 6; i++) still(cyl(desk, .07, .07, .08, [paint(0xff7d92, .3), paint(0x43e8ff, .3), white][i % 3], -.9 + i * .36, 1.17, .22));
    /* tahlil serveri */
    const rx = o + s * 4.4, rz = z + 9.8;
    box(deco, 1.1, 2.8, 1.5, black, rx, 1.4, rz, .08);
    const blink = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: 0xff7d92, emissive: 0xff7d92, emissiveIntensity: 1.4 }));
    const lamps = new THREE.Group();
    scene.add(lamps);
    for (let i = 0; i < 7; i++) {
      box(deco, .05, .27, 1.2, steel, rx - s * .57, .42 + i * .35, rz, .02);
      for (let j = 0; j < 3; j++) still(box(lamps, .04, .07, .07, blink[(i + j) % 2], rx - s * .61, .42 + i * .35, rz - .4 + j * .17, .01));
    }
    mergeStatic(lamps);
    animations.push((t, st) => {
      const speed = isUsing(st, "video_analyst", "tool", "desk") ? 12 : 2.5;
      blink.forEach((m, i) => { m.emissiveIntensity = st.agents.video_analyst.online ? (Math.sin(t * speed + i * Math.PI) > 0 ? 1.6 : .2) : .05; });
    });
    /* kinoproyektor */
    const px = o + s * 2.6, pz = z + 13.4;
    tripod(px, pz, 1.4);
    box(deco, .9, .5, .6, black, px, 1.65, pz, .08);
    cyl(deco, .15, .15, .2, steel, px - s * .52, 1.65, pz).rotation.z = Math.PI / 2;
    for (const dx of [-.25, .28]) cyl(deco, .27, .27, .09, steel, px + dx, 2.15, pz).rotation.x = Math.PI / 2;
    /* kattalashtiruvchi oyna */
    const lx = o - s * 2.8, lz = z + 13.2;
    cyl(deco, .4, .5, .14, black, lx, .07, lz);
    cyl(deco, .06, .06, 1.2, walnut, lx, .7, lz);
    add(deco, new THREE.TorusGeometry(.6, .09, 12, 36), steel, lx, 1.9, lz);
    still(cyl(deco, .56, .56, .03, paint(0x9fd8ff, .05, .3, { transparent: true, opacity: .4 }), lx, 1.9, lz)).rotation.x = Math.PI / 2;
    beanbag(o + s * .2, z + 13.3, 0xd95c78);
    plant(o + s * 5.2, z + 1.6, 1.2);
  }

  /* ===== IJOD: ijodkor ===== */
  {
    const { o, s, z } = half("creative");
    /* suratga olish maydoni: yashil fon, kamera, yoritgichlar */
    const bx = o + s * 5.2, bz = z + 6.4;
    box(deco, .16, 3.6, 4.6, paint(0x35b86a, .95), bx, 1.95, bz, .05);
    flat(deco, 2.2, 4.4, paint(0x35b86a, .95), bx - s * 1.1, .024, bz);
    for (const dz of [-2.4, 2.4]) { cyl(deco, .06, .06, 4, black, bx, 2, bz + dz); cyl(deco, .3, .34, .07, black, bx, .04, bz + dz); }
    const cx = o + s * 2.7, cz = z + 5.2;
    tripod(cx, cz, 1.55);
    box(deco, .75, .5, .5, black, cx, 1.75, cz, .09);
    cyl(deco, .17, .22, .34, bezel, cx + s * .52, 1.75, cz).rotation.z = Math.PI / 2;
    box(deco, .3, .2, .3, steel, cx - s * .1, 2.1, cz, .05);
    const record = ball(scene, .08, new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff3b5c, emissiveIntensity: 1.8 }), cx - s * .3, 2.1, cz);
    record.castShadow = false;
    animations.push((t, st) => { record.visible = isUsing(st, "creative", "tool") && Math.sin(t * 5) > 0; });
    for (const dz of [-2.9, 3]) {
      cyl(deco, .045, .045, 2.8, black, bx - s * 2.2, 1.4, bz + dz);
      cyl(deco, .3, .34, .06, black, bx - s * 2.2, .03, bz + dz);
      box(deco, .24, 1, 1, bezel, bx - s * 2.15, 3, bz + dz, .08);
      still(box(deco, .05, .84, .84, lit(0xfff3da, .9), bx - s * 2.01, 3, bz + dz, .02));
    }
    /* rejissyor kreslosi */
    const dx = o + s * 3.9, dz = z + 11.6;
    for (const side of [-1, 1]) for (const turn of [-.4, .4]) box(deco, .08, 1.2, .08, walnut, dx + side * .45, .6, dz, .02).rotation.x = turn;
    box(deco, .95, .08, .7, paint(0xc64fb0, .8), dx, .86, dz, .035);
    box(deco, .95, .4, .08, paint(0xc64fb0, .8), dx, 1.45, dz - .4, .035);
    /* ulkan xlopushka */
    poster(1.9, 1.25, 285, 188, (ctx, w) => {
      ctx.fillStyle = "#14161f"; ctx.fillRect(0, 0, w, 188);
      for (let i = 0; i < 6; i++) shape(ctx, [[i * 52, 0], [i * 52 + 26, 0], [i * 52 + 6, 46], [i * 52 - 20, 46]], "#ffffff");
      text(ctx, "SSENARIY", w / 2, 92, "#ffffff", 44, "center", 800);
      text(ctx, "KADR · OVOZ · MATN", w / 2, 145, "#ff9ce0", 24);
    }, o + s * 1.2, z + 13.6, { base: .35 });
    board(3, 2, "G'OYALAR TAXTASI", "#a8348f", (ctx) => {
      ["#ff6fd0", "#ffd45e", "#43e8ff", "#58f0a6", "#8f9bff", "#ff9f5a"].forEach((color, i) => {
        panel(ctx, 24 + (i % 3) * 140, 96 + Math.floor(i / 3) * 96, 122, 80, 12, color);
      });
    }, o - s * 3.4, z + 13.4, { turn: s * .2, base: .5 });
    /* mikrofon */
    cyl(deco, .3, .34, .06, black, o - s * .8, .03, z + 13.2);
    cyl(deco, .035, .035, 1.7, black, o - s * .8, .9, z + 13.2);
    cyl(deco, .14, .14, .34, steel, o - s * .8, 1.9, z + 13.2);
  }

  /* ===== IJOD: nashr agenti ===== */
  {
    const { o, s, z } = half("publishing");
    /* uchirish maydonchasi va raketa (nashr paytida ko'tariladi) */
    const rx = o + s * 4.4, rz = z + 9.6;
    cyl(deco, 1.05, 1.2, .26, black, rx, .13, rz);
    still(add(deco, new THREE.TorusGeometry(.85, .045, 8, 48), lit(0x8f9bff, 1.3), rx, .28, rz)).rotation.x = Math.PI / 2;
    const rocket = moving((g) => {
      cyl(g, .34, .4, 1.6, white, 0, .8, 0);
      add(g, new THREE.ConeGeometry(.34, .75, 24), paint(0xff5470, .3), 0, 1.97, 0);
      ball(g, .16, lit(0x41b6ff, 1), 0, 1.1, .3);
      for (let i = 0; i < 3; i++) box(g, .08, .55, .4, paint(0x5566d8, .4), Math.sin(i * 2.09) * .42, .24, Math.cos(i * 2.09) * .42, .025).rotation.y = i * 2.09;
    });
    rocket.position.set(rx, .3, rz);
    animations.push((t, st) => {
      const up = isUsing(st, "publishing", "tool") ? 1 + Math.sin(t * 3) * .2 : 0;
      rocket.position.y += (.3 + up - rocket.position.y) * .08;
    });
    /* post ko'rinishi: katta telefon */
    const phone = group(scene, o + s * 4.8, 0, z + 4.8, -s * 1);
    still(box(phone, 1.9, 3.5, .18, bezel, 0, 1.95, 0, .08));
    still(box(phone, .9, .2, .6, black, 0, .1, 0, .08));
    screen(phone, 1.7, 3.2, 170, 320, (ctx) => {
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 170, 320);
      disc(ctx, 24, 28, 14, "#8f9bff");
      text(ctx, "Muhtasham", 46, 28, "#1a2140", 18, "left", 800);
      const g = ctx.createLinearGradient(0, 52, 170, 232);
      g.addColorStop(0, "#ffb36b"); g.addColorStop(1, "#8a5cf0");
      ctx.fillStyle = g; ctx.fillRect(0, 52, 170, 180);
      shape(ctx, [[68, 118], [68, 166], [110, 142]], "#ffffff");
      text(ctx, "♡  ✉  ➤", 12, 256, "#1a2140", 26, "left");
      ctx.fillStyle = "#c9cede"; ctx.fillRect(12, 278, 140, 8); ctx.fillRect(12, 294, 96, 8);
    }, 0, 1.95, .1, { key: () => 1 });
    board(3.2, 2.2, "NASHR TAQVIMI", "#3b49a8", (ctx) => {
      ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"].forEach((day, i) => {
        text(ctx, day, 40 + i * 66, 106, "#1a2140", 26, "center", 800);
        for (let row = 0; row < 3; row++) panel(ctx, 12 + i * 66, 130 + row * 62, 56, 52, 8, "#ffffff", "#c2c8da", 2);
      });
    }, o - s * 3.2, z + 13.4, { turn: s * .2, base: .45 });
    /* uchirish tugmasi va serverlar */
    const bx = o + s * 1.6, bz = z + 13.2;
    box(deco, .9, 1, .9, steel, bx, .5, bz, .12);
    cyl(deco, .34, .36, .12, black, bx, 1.07, bz);
    const button = cyl(scene, .26, .26, .16, lit(0xff3b5c, .7), bx, 1.18, bz);
    button.castShadow = false;
    animations.push((t, st) => { button.position.y = isUsing(st, "publishing", "tool") ? 1.13 + Math.abs(Math.sin(t * 5)) * .05 : 1.18; });
    for (let i = 0; i < 2; i++) {
      box(deco, .8, 1.5, .9, black, o - s * .6 + i * .95, .75, z + 13.4, .07);
      still(box(deco, .5, .06, .03, lit(0x58f0a6, 1.2), o - s * .6 + i * .95, 1.2, z + 13.87, .01));
    }
    plant(o + s * 5.2, z + 13.2, 1.2, terracotta);
  }

  /* ===== SAVDO: muloqot agenti ===== */
  {
    const { o, s, z } = half("engagement");
    /* suzib turgan xabar pufakchalari */
    const bx = o + s * 4.4, bz = z + 9.6;
    cyl(deco, .6, .72, .22, black, bx, .11, bz);
    cyl(deco, .06, .06, 1.1, steel, bx, .75, bz);
    const talk = [[0, 1.8, 1.15, 0x22a56c], [.45, 2.75, .85, 0xffffff], [-.4, 3.45, .65, 0x41b6ff]].map(([dz, y, size, color]) => {
      const g = moving((inner) => {
        box(inner, .22, .66, 1.15, paint(color, .35), 0, 0, 0, .1);
        for (const pz of [-.28, 0, .28]) ball(inner, .075, bezel, -s * .12, 0, pz);
        add(inner, new THREE.ConeGeometry(.12, .28, 4), paint(color, .35), 0, -.44, -.34).rotation.x = Math.PI;
      });
      g.scale.setScalar(size);
      g.position.set(bx, y, bz + dz);
      return { g, y };
    });
    animations.push((t, st) => talk.forEach(({ g, y }, i) => {
      g.position.y = y + Math.sin(t * (isUsing(st, "engagement", "tool") ? 4 : 1.2) + i * 2) * .1;
    }));
    /* yordam peshtaxtasi va quloqchinlar */
    const cx = o + s * 4.8, cz = z + 4.6;
    box(deco, 1, 1.15, 3.4, white, cx, .58, cz, .12);
    box(deco, 1.2, .1, 3.55, walnut, cx, 1.2, cz, .045);
    for (let i = -1; i <= 1; i++) {
      cyl(deco, .16, .18, .06, black, cx, 1.28, cz + i * 1.05);
      cyl(deco, .03, .03, .55, steel, cx, 1.55, cz + i * 1.05);
      add(deco, new THREE.TorusGeometry(.26, .045, 10, 28, Math.PI), black, cx, 1.85, cz + i * 1.05);
      for (const side of [-1, 1]) cyl(deco, .11, .11, .13, paint(0x58f0a6, .4), cx + side * .26, 1.83, cz + i * 1.05).rotation.z = Math.PI / 2;
    }
    /* qo'ng'iroq: shoshilinch xabar bo'lsa chayqaladi */
    const nx = o - s * 3, nz = z + 13.2;
    cyl(deco, .4, .5, .14, black, nx, .07, nz);
    cyl(deco, .05, .05, 2, steel, nx, 1.1, nz);
    const bell = moving((g) => {
      cyl(g, .18, .46, .6, paint(0xffd45e, .2, .85), 0, -.3, 0);
      ball(g, .2, paint(0xffd45e, .2, .85), 0, 0, 0);
      ball(g, .1, walnut, 0, -.66, 0);
    });
    bell.position.set(nx, 2.55, nz);
    animations.push((t, st) => { bell.rotation.z = st.agents.engagement.alerts > 0 ? Math.sin(t * 8) * .3 : 0; });
    board(3, 2, "MULOQOT TARTIBI", "#17784e", (ctx) => {
      ["1. Salomlashish", "2. Savolni aniqlash", "3. Aniq javob", "4. Aloqa so'rash"].forEach((line, i) => text(ctx, line, 40, 112 + i * 50, "#1a2140", 32, "left", 700));
    }, o + s * 1, z + 13.5, { base: .5 });
    beanbag(o + s * 4, z + 13, 0x22a56c);
    plant(o + s * 5.2, z + 1.6, 1.2);
  }

  /* ===== SAVDO: sotuv agenti ===== */
  {
    const { o, s, z } = half("sales");
    /* sotuv voronkasi va aylanuvchi tanga */
    const fx = o + s * 4.4, fz = z + 9.6;
    [[1.1, 2.55], [.86, 2.05], [.62, 1.55], [.4, 1.05]].forEach(([r, y], i) => {
      cyl(deco, r, r - .2, .42, paint([0x2f7d46, 0x58a83c, 0x8fcf44, 0xb6e35a][i], .35, .2), fx, y, fz);
    });
    cyl(deco, .1, .1, .8, steel, fx, .5, fz);
    cyl(deco, .65, .75, .14, black, fx, .07, fz);
    const coin = moving((g) => {
      cyl(g, .34, .34, .08, paint(0xffd45e, .2, .85), 0, 0, 0).rotation.x = Math.PI / 2;
      cyl(g, .22, .22, .1, paint(0xe0a92c, .25, .85), 0, 0, 0).rotation.x = Math.PI / 2;
    });
    coin.position.set(fx, 3.35, fz);
    animations.push((t, st) => {
      coin.rotation.y = t * (isUsing(st, "sales", "tool") ? 5 : 1);
      coin.position.y = 3.35 + Math.sin(t * 2) * .09;
    });
    /* safar anjomlari: pasportlar stoli va chamadonlar */
    const tx = o + s * 4.7, tz = z + 4.6;
    box(deco, 1.3, .1, 2.2, walnut, tx, 1, tz, .045);
    for (const side of [-1, 1]) box(deco, 1, .95, .1, black, tx, .48, tz + side * .95, .03);
    for (let i = 0; i < 3; i++) box(deco, .42, .07, .58, paint(0x1f6b46, .5), tx - .25 + i * .06, 1.09 + i * .075, tz - .5, .02);
    box(deco, .7, .45, .6, black, tx, 1.28, tz + .5, .07);
    still(box(deco, .03, .2, .4, lit(0x58f0a6, .9), tx - s * .36, 1.34, tz + .5, .01));
    suitcase(deco, o + s * 2.6, 0, z + 13.2, 0x2f6fd1, .3);
    suitcase(deco, o + s * 3.7, 0, z + 13.4, 0xd9534f, -.2);
    suitcase(deco, o + s * 4.7, 0, z + 13, 0xf2b33d, .5);
    board(3.3, 2.1, "LIDDAN SOTUVGACHA", "#2c6b26", (ctx) => {
      [["Yangi", "#8fd0ff"], ["Aloqa", "#ffd45e"], ["Sotuv", "#8fe06a"]].forEach(([name, color], i) => {
        text(ctx, name, 87 + i * 160, 108, "#1a2140", 32, "center", 800);
        for (let j = 0; j < 3 - i; j++) panel(ctx, 20 + i * 160, 136 + j * 56, 134, 44, 10, color);
      });
    }, o - s * 1.6, z + 13.5, { base: .45 });
    /* umra safari plakati */
    poster(2.4, 2.9, 300, 362, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0f2c5c"); g.addColorStop(1, "#e99a4f");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      text(ctx, "UMRA", w / 2, 56, "#ffffff", 66, "center", 800);
      text(ctx, "Muhtasham Travel", w / 2, 106, "#ffe2b0", 28);
      ctx.fillStyle = "#101a30";
      ctx.fillRect(60, 270, 180, 92); ctx.beginPath(); ctx.arc(150, 272, 62, Math.PI, 0); ctx.fill(); ctx.fillRect(147, 190, 6, 24);
      for (const mx of [34, 266]) { ctx.fillRect(mx - 9, 170, 18, 192); shape(ctx, [[mx - 14, 170], [mx + 14, 170], [mx, 132]], "#101a30"); ctx.fillRect(mx - 16, 226, 32, 8); }
    }, o + s * 5, z + 1.4, { turn: -s * .5, base: .6 });
    plant(o - s * 4.4, z + 13.4, 1.1, terracotta);
  }

  /* ===== TAHLIL: tahlil agenti ===== */
  {
    const { o, s, z } = half("analytics");
    /* uch o'lchamli ustunli diagramma */
    const bx = o + s * 4.5, bz = z + 9.6;
    box(deco, 1, .34, 2.8, black, bx, .17, bz, .08);
    const columns = [0, 1, 2, 3, 4].map((i) => {
      const bar = box(scene, .55, 1, .38, lit([0x2f8fe6, 0x43e8ff, 0x2f8fe6, 0x58f0a6, 0x43e8ff][i], .35), bx, 1, bz - 1.02 + i * .51, .05);
      bar.castShadow = false;
      return bar;
    });
    animations.push((t, st) => columns.forEach((bar, i) => {
      const tall = .7 + i * .3 + Math.sin(t * (isUsing(st, "analytics", "tool") ? 2.5 : .5) + i * 1.7) * .32;
      bar.scale.y = tall;
      bar.position.y = .34 + tall / 2;
    }));
    /* doiraviy diagramma stoli */
    const px = o + s * 4.4, pz = z + 4.6;
    cyl(deco, 1.35, 1.35, .1, white, px, .95, pz);
    cyl(deco, .14, .2, .9, black, px, .47, pz);
    cyl(deco, .7, .8, .06, black, px, .03, pz);
    [[0, 2.5, 0x2f8fe6, .34], [2.5, 1.8, 0x58f0a6, .5], [4.3, 1.98, 0xffd45e, .24]].forEach(([start, length, color, height]) => {
      add(deco, new THREE.CylinderGeometry(1, 1, height, 32, 1, false, start, length), paint(color, .4), px, 1 + height / 2, pz);
    });
    board(3.4, 2.1, "O'LCHA VA SOLISHTIR", "#146a83", (ctx) => {
      ctx.strokeStyle = "#c2c8da"; ctx.lineWidth = 2;
      for (let y = 110; y <= 290; y += 45) { ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(480, y); ctx.stroke(); }
      ctx.strokeStyle = "#2f8fe6"; ctx.lineWidth = 9; ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath(); [270, 235, 250, 190, 205, 150, 118].forEach((y, i) => (i ? ctx.lineTo(40 + i * 71, y) : ctx.moveTo(40, y))); ctx.stroke();
    }, o - s * 2.8, z + 13.5, { turn: s * .15, base: .45 });
    for (let i = 0; i < 2; i++) {
      box(deco, .85, 2.2, .9, black, o + s * (3 + i), 1.1, z + 13.6, .07);
      still(box(deco, .55, .06, .03, lit(0x43e8ff, 1.2), o + s * (3 + i), 1.7, z + 14.07, .01));
    }
    beanbag(o + s * .4, z + 13.2, 0x1f8fae);
    plant(o + s * 5.2, z + 1.6, 1.2);
  }

  /* ===== TAHLIL: strategiya agenti ===== */
  {
    const { o, s, z } = half("strategy");
    /* shaxmat stoli */
    const cx = o + s * 4.3, cz = z + 9.6;
    cyl(deco, .12, .12, .9, black, cx, .45, cz);
    cyl(deco, .6, .66, .06, black, cx, .03, cz);
    box(deco, 1.8, .1, 1.8, walnut, cx, .94, cz, .04);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) still(box(deco, .2, .012, .2, (i + j) % 2 ? white : bezel, cx - .7 + i * .2, .996, cz - .7 + j * .2, .003));
    for (const [i, j, light] of [[0, 1, 1], [1, 0, 1], [3, 2, 1], [4, 1, 1], [5, 5, 0], [6, 7, 0], [4, 6, 0], [7, 4, 0]]) {
      const x = cx - .7 + i * .2, pz = cz - .7 + j * .2, m = light ? white : paint(0x1f7d74, .3, .2);
      cyl(deco, .04, .08, .26, m, x, 1.13, pz);
      ball(deco, .062, m, x, 1.29, pz);
    }
    chair(cx, cz - 1.6, 0, 0x1f7d74);
    chair(cx, cz + 1.6, Math.PI, 0x1f7d74);
    board(3.6, 2.3, "STRATEGIYA", "#155a54", (ctx) => {
      [["Maqsad", 40, 110], ["Tajriba", 300, 110], ["Natija", 300, 240], ["Xulosa", 40, 240]].forEach(([name, x, y]) => {
        panel(ctx, x, y, 200, 74, 14, "#e3f6f3", "#1f7d74", 5);
        text(ctx, name, x + 100, y + 39, "#12403c", 36, "center", 800);
      });
      for (const [x, y, a] of [[270, 147, 0], [400, 212, Math.PI / 2], [270, 277, Math.PI], [140, 212, -Math.PI / 2]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); shape(ctx, [[-18, -14], [18, 0], [-18, 14]], "#e0674f"); ctx.restore();
      }
    }, o + s * 4.8, z + 4.4, { turn: -s * 1.05, base: .6 });
    /* nishon va o'q */
    const tx = o - s * 2.6, tz = z + 13.3;
    tripod(tx, tz, 1.4);
    [[.9, 0xe0483a], [.68, 0xffffff], [.46, 0xe0483a], [.24, 0xffffff]].forEach(([r, color], i) => { cyl(deco, r, r, .1 + i * .02, paint(color, .5), tx, 2.1, tz).rotation.x = Math.PI / 2; });
    cyl(deco, .03, .03, .9, walnut, tx, 2.1, tz + .5).rotation.x = Math.PI / 2;
    add(deco, new THREE.ConeGeometry(.12, .24, 4), paint(0x43e8ff, .4), tx, 2.1, tz + 1).rotation.x = Math.PI / 2;
    /* teleskop */
    const sx = o + s * 2.2, sz = z + 13.2;
    tripod(sx, sz, 1.5);
    cyl(deco, .19, .13, 1.6, paint(0x1f7d74, .3, .5), sx, 1.75, sz).rotation.z = s * 1.15;
    plant(o + s * 5.2, z + 13.4, 1.2, terracotta);
  }

  /* ===== TELEGRAM: Ace — aeroport burchagi ===== */
  {
    const { o, s, z } = half("ace");
    /* pasport skaneri */
    const px = o + s * 4.2, pz = z + 9.6;
    box(deco, 1.4, .1, 1.7, oak, px, 1.05, pz, .045);
    box(deco, 1, 1, 1.2, paint(0x1f4f8f, .5, .25), px, .5, pz, .08);
    box(deco, 1, .2, 1.2, white, px, 1.2, pz, .07);
    box(deco, .8, .02, .95, bezel, px, 1.31, pz, .008);
    const laser = box(scene, .76, .03, .05, lit(0x4dffb0, 2), px, 1.34, pz, .012);
    animations.push((t, st) => { laser.visible = st.agents.ace.active === "scanner"; laser.position.z = pz + Math.sin(t * 3) * .4; });
    /* yuk lentasi: Ace ishlayotganda chamadonlar yuradi */
    const bx = o + s * 5.1, bz = z + 5.2;
    box(deco, 1.1, .55, 5, steel, bx, .28, bz, .08);
    box(deco, .85, .05, 4.8, bezel, bx, .58, bz, .02);
    const bags = [0x2f6fd1, 0xd9534f, 0xf2b33d].map((color) => moving((g) => suitcase(g, 0, 0, 0, color, Math.PI / 2)));
    animations.push((t, st) => bags.forEach((bag, i) => {
      bag.scale.setScalar(.8);
      bag.position.set(bx, .6, bz - 2 + ((t * (st.agents.ace.online ? .45 : 0) + i * 1.4) % 4.1));
    }));
    /* samolyot maketi */
    const ax = o - s * 2.4, az = z + 13.2;
    cyl(deco, .45, .55, .14, black, ax, .07, az);
    cyl(deco, .05, .05, 1.5, steel, ax, .85, az);
    cyl(deco, .24, .24, 2.2, white, ax, 1.8, az).rotation.z = Math.PI / 2;
    ball(deco, .24, white, ax + 1.1, 1.8, az);
    add(deco, new THREE.ConeGeometry(.24, .6, 24), white, ax - 1.4, 1.8, az).rotation.z = Math.PI / 2;
    box(deco, .5, .07, 2.6, paint(0x2f8fe6, .35, .3), ax, 1.76, az, .03);
    box(deco, .35, .06, 1, paint(0x2f8fe6, .35, .3), ax - 1.2, 1.82, az, .025);
    box(deco, .4, .6, .07, paint(0x2f8fe6, .35, .3), ax - 1.25, 2.15, az, .03);
    /* ro'yxatga olish peshtaxtasi */
    poster(2.8, 1, 420, 150, (ctx, w, h) => {
      ctx.fillStyle = "#123f78"; ctx.fillRect(0, 0, w, h);
      text(ctx, "RO'YXATGA OLISH", w / 2, 54, "#ffffff", 42, "center", 800);
      text(ctx, "✈  REYSLAR", w / 2, 110, "#9ee0ff", 32);
    }, o + s * 2, z + 13.6, { base: 1.3 });
    box(deco, 2.9, 1.1, .8, white, o + s * 2, .55, z + 13.1, .1);
    plant(o + s * 4.8, z + 13.4, 1.1);
  }

  /* ===== TELEGRAM: Agent Hunter — kuzatuv burchagi ===== */
  {
    const { o, s, z } = half("hunter");
    /* nashr antennasi */
    const ax = o + s * 4.4, az = z + 9.6;
    cyl(deco, .55, .75, .26, black, ax, .13, az);
    cyl(deco, .09, .16, 2.6, steel, ax, 1.45, az);
    for (const y of [.9, 1.6, 2.3]) add(deco, new THREE.TorusGeometry(.24, .03, 8, 24), black, ax, y, az).rotation.x = Math.PI / 2;
    const beacon = ball(scene, .27, new THREE.MeshStandardMaterial({ color: 0x43e8ff, emissive: 0x43e8ff, emissiveIntensity: 1.5 }), ax, 2.95, az);
    beacon.castShadow = false;
    const waves = [0, 1, 2].map(() => {
      const wave = add(scene, new THREE.TorusGeometry(1.2, .03, 8, 48), new THREE.MeshBasicMaterial({ color: 0x43e8ff, transparent: true }), ax, 2.95, az);
      wave.rotation.x = Math.PI / 2; wave.castShadow = false;
      return wave;
    });
    /* sun'iy yo'ldosh likopchasi */
    const dx = o + s * 4.6, dz = z + 4.8;
    cyl(deco, .6, .75, .3, black, dx, .15, dz);
    cyl(deco, .12, .12, 1.4, steel, dx, 1, dz);
    const dish = moving((g) => {
      add(g, new THREE.SphereGeometry(1.1, 32, 14, 0, Math.PI * 2, 0, .85), paint(0xeef0f6, .35, .3, { side: THREE.DoubleSide }), 0, 0, .95).rotation.x = -Math.PI / 2;
      cyl(g, .03, .03, .85, black, 0, 0, .3).rotation.x = Math.PI / 2;
      ball(g, .1, lit(0xb98cff, 1.2), 0, 0, .75);
    });
    dish.position.set(dx, 2.2, dz);
    animations.push((t, st) => {
      dish.rotation.set(-.35, -s * .5 + (st.agents.hunter.online ? Math.sin(t * .6) * .5 : 0), 0);
      beacon.material.emissiveIntensity = st.agents.hunter.online ? 1.5 : .1;
      waves.forEach((wave, i) => {
        const k = (t * 1.1 + i / 3) % 1;
        wave.visible = st.agents.hunter.active === "publish";
        wave.scale.setScalar(.3 + k * 1.1); wave.material.opacity = 1 - k;
      });
    });
    /* rad etilganlar qutisi */
    const tx = o + s * 2.2, tz = z + 13.2;
    cyl(deco, .5, .4, 1, paint(0xb93a54, .32, .55), tx, .5, tz);
    const lid = cyl(scene, .58, .58, .12, paint(0xff7d92, .28, .55), tx, 1.07, tz);
    lid.castShadow = false;
    animations.push((t, st) => {
      const open = st.agents.hunter.active === "trash" ? Math.abs(Math.sin(t * 4)) : 0;
      lid.position.y = 1.07 + open * .35; lid.rotation.z = -open * .35;
    });
    /* gazeta taxlamlari va qog'oz samolyotcha */
    for (const [dxx, n] of [[3.6, 7], [4.6, 4]]) for (let i = 0; i < n; i++) box(deco, .8, .11, .6, i % 2 ? white : paint(0xc9ced9, .8), o + s * dxx, .07 + i * .115, z + 13.4, .02).rotation.y = (i % 3 - 1) * .1;
    const paper = moving((g) => {
      for (const side of [-1, 1]) add(g, new THREE.ConeGeometry(.28, 1, 3), paint(0x6fc3ff, .4, .1, { side: THREE.DoubleSide }), side * .12, 0, 0).rotation.set(Math.PI / 2, side * .5, 0);
    });
    animations.push((t) => {
      paper.position.set(o + Math.cos(t * .5) * 2.4, 4.6 + Math.sin(t * 1.3) * .25, z + 11 + Math.sin(t * .5) * 2);
      paper.rotation.y = -t * .5;
    });
    sofa(o - s * 2.2, z + 13.6, Math.PI, 0x5a46a8, 2.8);
    plant(o + s * 5.2, z + 1.6, 1.2, terracotta);
  }

  mergeStatic(deco);
  mergeStatic(frontFrames);
  loadPlants();

  /* ---------- yorug'lik ---------- */
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x8a7560, .72));
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.2);
  sun.position.set(-20, 32, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 30, bottom: -30, near: 1, far: 100 });
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .04; sun.shadow.radius = 3;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xc9dcff, .6);
  fill.position.set(24, 14, 14);
  scene.add(fill);

  let drawn = -1;
  return {
    update(t, state) {
      front.visible = !state.cutaway;
      for (const animate of animations) animate(t, state);
      if (t - drawn < .1) return;
      drawn = t;
      for (const draw of screens) draw(t, state);
    },
  };
}
