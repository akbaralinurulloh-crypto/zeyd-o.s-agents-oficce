/* Ofisning 3D qahramonlari. Ko'rinish (kiyim, soch, jihoz) roster.js dagi `look` dan olinadi. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .72, ...extra });
export const glow = (color, power = 1.2) => mat(color, { emissive: color, emissiveIntensity: power });

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, typeof material === "number" ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (p, w, h, d, material, x, y, z, r = .05) =>
  add(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, x, y, z);
export const ball = (p, r, material, x, y, z) => add(p, new THREE.SphereGeometry(r, 32, 24), material, x, y, z);
export const cyl = (p, top, bottom, h, material, x, y, z) => add(p, new THREE.CylinderGeometry(top, bottom, h, 32), material, x, y, z);
export const capsule = (p, r, length, material, x, y, z) => add(p, new THREE.CapsuleGeometry(r, length, 8, 20), material, x, y, z);
const torus = (p, r, tube, material, x, y, z, arc = Math.PI * 2) => add(p, new THREE.TorusGeometry(r, tube, 12, 40, arc), material, x, y, z);

function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/* Profil bo'yicha silliq aylanma jism (tana). */
function lathe(parent, profile, material, y, depth) {
  const m = add(parent, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 40), material, 0, y, 0);
  m.scale.z = depth;
  return m;
}

const fabric = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .86, sheen: .6, sheenRoughness: .7, sheenColor: 0x8899cc });
const skinMaterial = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .6, sheen: .35, sheenColor: 0xff9a7a, clearcoat: .08 });

/* [x, y, z, radius, scaleX, scaleY, scaleZ] — bosh markaziga nisbatan soch tutamlari. */
const HAIR = {
  ace: [[-.2, .27, .17, .13, 1.1, .7, 1], [-.07, .34, .22, .14, 1.15, .75, 1], [.09, .37, .21, .155, 1.1, .8, 1], [.22, .3, .16, .12, 1, .75, 1],
    [.02, .39, .05, .2, 1.2, .65, 1.1], [-.19, .31, -.04, .17, 1, .8, 1.1], [.2, .31, -.05, .17, 1, .8, 1.1], [0, .27, -.2, .24, 1.25, .95, .9],
    [.14, .41, .26, .075, 1.3, .8, 1], [-.3, .1, -.08, .12, .65, 1.2, 1], [.3, .1, -.08, .12, .65, 1.2, 1]],
  hunter: [[-.22, .26, .17, .13, 1.2, .6, 1], [-.06, .31, .23, .13, 1.4, .55, 1], [.13, .31, .21, .14, 1.35, .6, 1], [.26, .24, .12, .11, .9, .7, 1],
    [0, .35, .03, .22, 1.3, .55, 1.15], [-.2, .25, -.08, .18, 1, .9, 1.1], [.2, .25, -.08, .18, 1, .9, 1.1], [0, .13, -.21, .25, 1.2, 1.15, .85],
    [-.29, .06, -.1, .13, .7, 1.4, 1], [.29, .06, -.1, .13, .7, 1.4, 1]],
};
HAIR.short = HAIR.ace.slice(0, 8);
HAIR.bob = [...HAIR.hunter, [-.31, -.14, -.08, .15, .7, 1.5, 1], [.31, -.14, -.08, .15, .7, 1.5, 1], [0, -.13, -.23, .25, 1.35, 1.1, .75]];
HAIR.bun = [...HAIR.hunter, [0, .43, -.2, .17, 1, .95, 1]];

function buildHead(head, look) {
  const skin = skinMaterial(look.skin);
  const hair = new THREE.MeshPhysicalMaterial({ color: look.hair, roughness: .55, sheen: .5, sheenColor: 0x7a6a8a });
  const center = group(head, 0, .35, 0);
  ball(center, .36, skin, 0, 0, 0).scale.set(1, 1.04, .96);
  ball(center, .25, skin, 0, -.14, .06).scale.set(1.08, .82, 1);                       // iyak
  for (const side of [-1, 1]) {
    ball(center, .078, skin, side * .355, -.02, -.01).scale.set(.6, 1, .85);
    ball(center, .062, mat(0xff7f7f, { transparent: true, opacity: .16 }), side * .2, -.09, .278).scale.set(1.2, .8, .35);
  }

  const eyes = [-1, 1].map((side) => {
    const eye = group(center, side * .126, .028, .322);
    eye.scale.setScalar(1.08);
    ball(eye, .068, mat(0xffffff, { roughness: .25 }), 0, 0, 0).scale.set(1, 1.08, .42);
    ball(eye, .043, mat(look.eye, { roughness: .2 }), 0, -.004, .022).scale.z = .42;
    ball(eye, .023, mat(0x090b14, { roughness: .1 }), 0, -.004, .037).scale.z = .42;
    ball(eye, .011, glow(0xffffff, .9), .016, .017, .047);
    const lid = torus(eye, .07, .008, hair, 0, .012, .016, Math.PI * .8);
    lid.rotation.z = Math.PI * .1;
    const brow = capsule(center, .017, .095, hair, side * .135, .143, .326);
    brow.rotation.z = Math.PI / 2 - side * .1;
    return eye;
  });
  ball(center, .046, skin, 0, -.055, .355).scale.set(.95, .9, 1);
  const smile = torus(center, .085, .014, mat(0x9a443c), 0, -.125, .325, Math.PI);
  smile.rotation.set(.22, 0, Math.PI);
  const mouth = group(center, 0, -.165, .322);
  ball(mouth, .06, mat(0x571f24), 0, 0, 0).scale.set(1.1, .8, .35);
  ball(mouth, .035, mat(0xd9676b), 0, -.022, .012).scale.set(1.2, .5, .35);
  mouth.visible = false;

  const cap = add(center, new THREE.SphereGeometry(.378, 40, 24, 0, Math.PI * 2, 0, Math.PI * .5), hair, 0, .012, -.012);
  cap.rotation.x = -.55;
  for (const [x, y, z, r, sx, sy, sz] of HAIR[look.style]) ball(center, r, hair, x, y, z).scale.set(sx, sy, sz);
  /* peshonadan yonga taralgan tutamlar */
  const sweep = look.style === "ace" || look.style === "short" ? 1 : -1;
  for (let i = 0; i < 5; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sweep * (-.24 + i * .07), .24 + i * .012, .22 - i * .012),
      new THREE.Vector3(sweep * (-.08 + i * .065), .4 + (look.style === "ace" ? .06 : .01) - i * .008, .24 - i * .03),
      new THREE.Vector3(sweep * (.12 + i * .045), .33 - i * .008, .16 - i * .05),
    ]);
    add(center, new THREE.TubeGeometry(curve, 20, .045 - i * .003, 10), hair);
    ball(center, .045 - i * .003, hair, ...curve.getPoint(1).toArray());
  }

  if (look.gear === "visor") {
    const lens = new THREE.MeshPhysicalMaterial({ color: 0x8edcff, transparent: true, opacity: .28, roughness: .03, metalness: .1, clearcoat: 1, emissive: 0x1a6fb8, emissiveIntensity: .35 });
    const rim = mat(0x2f8fe0, { metalness: .6, roughness: .25, emissive: 0x1763a8, emissiveIntensity: .5 });
    for (const side of [-1, 1]) {
      box(center, .245, .165, .035, lens, side * .132, .025, .392, .05).castShadow = false;
      box(center, .25, .022, .045, rim, side * .132, .114, .392);
      box(center, .2, .014, .045, rim, side * .132, -.062, .392);
      box(center, .028, .028, .39, rim, side * .335, .08, .215);
      box(center, .08, .008, .005, glow(0xffffff, .5), side * .15, .065, .413).rotation.z = .4;
    }
    box(center, .05, .022, .04, rim, 0, .085, .4);
    ball(center, .048, mat(0xffffff, { roughness: .2 }), .395, -.06, .035);
    capsule(center, .018, .1, mat(0xffffff, { roughness: .2 }), .4, -.14, .055);
  } else if (look.gear === "glasses") {
    const rim = mat(0x20253f, { metalness: .6, roughness: .3 });
    for (const side of [-1, 1]) {
      torus(center, .088, .011, rim, side * .128, .028, .395);
      box(center, .02, .02, .38, rim, side * .33, .05, .215);
    }
    box(center, .07, .016, .02, rim, 0, .05, .4);
  } else if (look.gear === "headset") {
    const shell = mat(0x222743, { metalness: .5, roughness: .3 });
    torus(center, .43, .03, shell, 0, .02, -.03, Math.PI);
    torus(center, .43, .012, glow(0x43e8ff, .8), 0, .02, .006, Math.PI);
    for (const side of [-1, 1]) {
      cyl(center, .125, .125, .1, shell, side * .415, -.01, -.03).rotation.z = Math.PI / 2;
      const ring = torus(center, .075, .014, glow(0x43e8ff, 1.4), side * .472, -.01, -.03);
      ring.rotation.y = Math.PI / 2;
    }
    capsule(center, .014, .34, shell, .36, -.15, .15).rotation.set(1.15, 0, .52);
    ball(center, .042, glow(0x43e8ff, 1.5), .235, -.2, .335);
  }
  return { eyes, smile, mouth };
}

function buildHand(elbow, look, side) {
  const skin = skinMaterial(look.skin);
  const hand = group(elbow, 0, -.325, 0);
  box(hand, .13, .12, .085, skin, 0, -.02, 0, .04);
  for (let i = 0; i < 3; i++) capsule(hand, .022, .06, skin, -.043 + i * .043, -.11, .006);
  capsule(hand, .027, .05, skin, -side * .08, -.04, .02).rotation.z = -side * .7;
  torus(elbow, .088, .022, fabric(look.topDark), 0, -.25, 0).rotation.x = Math.PI / 2;
  if (look.watch && side < 0) {
    torus(elbow, .092, .016, mat(0x14182c), 0, -.29, 0).rotation.x = Math.PI / 2;
    box(elbow, .07, .06, .03, glow(0x43e8ff, 1), 0, -.29, .1, .012);
  }
}

/* Oyoq ostidagi yumshoq soya: qahramon polga "o'tirib" turadi. */
let shadowMap = null;
function addContactShadow(parent) {
  if (!shadowMap) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    shadowMap = new THREE.CanvasTexture(canvas);
  }
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.05), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, .045, .02);
  parent.add(plane);
}

/* Bir xil ko'rinishdagi qismlarni bitta shaklga birlashtiradi: 11 qahramon brauzerni sekinlashtirmaydi. */
function compact(node, keep) {
  const bins = new Map();
  for (const child of [...node.children]) {
    if (child.children.length) { compact(child, keep); continue; }
    if (!child.isMesh || keep.has(child) || child.material.map) continue;
    const m = child.material;
    const key = [m.type, m.color.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.sheen].join();
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(child);
  }
  for (const meshes of bins.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return g.applyMatrix4(mesh.matrix);
    });
    const merged = mergeGeometries(parts, false);
    if (!merged) continue;
    node.add(new THREE.Mesh(merged, meshes[0].material));
    node.remove(...meshes);
  }
}

export class Character {
  constructor(look, phase = 0) {
    this.look = look;
    this.phase = phase;
    this.root = new THREE.Group();
    this.body = group(this.root);
    const top = fabric(look.top), dark = fabric(look.topDark), pants = fabric(look.pants);

    this.legs = [-1, 1].map((side) => {
      const hip = group(this.body, side * .165, .95, 0);
      ball(hip, .14, pants, 0, -.02, 0);
      capsule(hip, .128, .25, pants, 0, -.22, 0);
      const knee = group(hip, 0, -.45, 0);
      capsule(knee, .112, .25, pants, 0, -.19, 0);
      torus(knee, .11, .022, pants, 0, -.33, 0).rotation.x = Math.PI / 2;
      box(knee, .25, .15, .4, mat(look.shoe, { roughness: .35 }), 0, -.415, .065, .075);
      box(knee, .27, .06, .43, mat(look.sole, { roughness: .5 }), 0, -.49, .07, .028);
      for (const z of [.1, .17]) box(knee, .12, .012, .022, mat(0x2a3050), 0, -.338, z, .005);
      return { hip, knee };
    });

    lathe(this.body, [[0, 0], [.27, .02], [.29, .16], [.29, .26], [0, .27]], pants, .84, .78);
    lathe(this.body, [[0, 0], [.285, .01], [.3, .06], [.29, .2], [.33, .4], [.37, .55], [.36, .64], [.28, .72], [.15, .77], [0, .775]], top, 1.0, .74);
    torus(this.body, .288, .03, dark, 0, 1.04, 0).rotation.x = Math.PI / 2;
    this.body.children.at(-1).scale.y = .75;

    if (look.wear === "hoodie") {
      const hood = torus(this.body, .235, .105, dark, 0, 1.72, -.095);
      hood.rotation.x = Math.PI / 2 - .38;
      ball(this.body, .21, dark, 0, 1.58, -.2).scale.set(1.15, .9, .7);
      box(this.body, .38, .19, .06, dark, 0, 1.2, .205, .06);
      for (const side of [-1, 1]) {
        capsule(this.body, .011, .24, mat(0xeef6ff), side * .085, 1.52, .285).rotation.set(-.12, 0, side * .05);
        cyl(this.body, .022, .022, .06, mat(0xd7e8ff, { metalness: .7, roughness: .3 }), side * .092, 1.36, .295);
      }
      if (look.pin) add(this.body, new THREE.ConeGeometry(.045, .11, 3), glow(0xffffff, .4), .17, 1.56, .262).rotation.z = -.9;
    } else if (look.wear === "sweater") {
      torus(this.body, .17, .035, dark, 0, 1.75, 0).rotation.x = Math.PI / 2;
      box(this.body, .3, .05, .04, dark, 0, 1.45, .262, .015);
      cyl(this.body, .05, .05, .02, glow(look.accent, .5), .17, 1.56, .262).rotation.x = Math.PI / 2;
    } else {
      box(this.body, .21, .55, .05, fabric(0xf4f1ff), 0, 1.4, .235, .02).rotation.x = -.06;
      for (const side of [-1, 1]) {
        box(this.body, .095, .42, .05, dark, side * .145, 1.49, .262, .02).rotation.set(-.1, 0, -side * .24);
        box(this.body, .13, .025, .03, dark, side * .2, 1.22, .22, .01);
        box(this.body, .11, .06, .07, dark, side * .12, 1.76, .1, .025).rotation.z = side * .45;
      }
      box(this.body, .52, .065, .41, mat(0x1c1f33), 0, 1.04, 0, .028);
      box(this.body, .09, .06, .02, mat(0xffc844, { metalness: .8, roughness: .25 }), 0, 1.04, .212, .012);
      cyl(this.body, .068, .068, .025, mat(0xffc844, { metalness: .8, roughness: .22 }), .23, 1.49, .27).rotation.x = Math.PI / 2;
      torus(this.body, .035, .01, mat(0xb03a2e), .23, 1.49, .288);
      if (look.tie) box(this.body, .075, .42, .02, mat(look.tie, { roughness: .4 }), 0, 1.47, .272, .008).rotation.x = -.06;
    }
    cyl(this.body, .105, .12, .17, skinMaterial(look.skin), 0, 1.79, 0);

    this.arms = [-1, 1].map((side) => {
      const shoulder = group(this.body, side * .42, 1.6, 0);
      ball(shoulder, .135, top, -side * .015, -.005, 0);
      capsule(shoulder, .104, .21, top, 0, -.17, 0);
      const elbow = group(shoulder, 0, -.35, 0);
      ball(elbow, .1, top, 0, 0, 0);
      capsule(elbow, .092, .17, top, 0, -.12, 0);
      buildHand(elbow, look, side);
      if (look.wear === "hoodie") box(shoulder, .025, .2, .09, dark, side * .102, -.2, 0, .01);
      return { shoulder, elbow };
    });

    addContactShadow(this.root);
    this.head = group(this.body, 0, 1.78, 0);
    this.face = buildHead(this.head, look);
    this.props = this.buildProps();
    this.angles = new Float32Array(15);
    compact(this.root, new Set([this.face.smile]));
    this.root.traverse((o) => { o.castShadow = false; });   // soya o'rniga oyoq ostidagi yumshoq dog'
  }

  buildProps() {
    const props = {};
    const make = (name) => { const g = group(this.body); g.visible = false; props[name] = g; return g; };
    const gold = glow(0xd9b75a, .4);
    const passport = make("passport");
    box(passport, .3, .4, .05, mat(0x14265a, { roughness: .45 }), 0, 0, 0, .02);
    torus(passport, .07, .012, gold, 0, .01, .033);
    ball(passport, .025, gold, 0, .01, .028).scale.z = .3;
    box(passport, .16, .025, .01, gold, 0, .13, .03);
    box(passport, .1, .018, .01, gold, 0, -.12, .03);
    const sheet = make("sheet");
    box(sheet, .32, .4, .04, mat(0x1fa463), 0, 0, 0, .03);
    for (const y of [-.1, 0, .1]) box(sheet, .2, .016, .01, mat(0xffffff), 0, y, .027);
    for (const x of [-.1, 0, .1]) box(sheet, .016, .216, .01, mat(0xffffff), x, 0, .027);
    const phone = make("phone");
    box(phone, .17, .32, .035, mat(0xcfd9ee, { metalness: .7, roughness: .25 }), 0, 0, 0, .03);
    box(phone, .14, .27, .008, glow(0x2f8fe0, .9), 0, 0, .022);
    const holo = make("holo");
    const glass = mat(0x43e8ff, { transparent: true, opacity: .3, emissive: 0x43e8ff, emissiveIntensity: .6 });
    box(holo, .52, .34, .02, glass, 0, 0, 0, .01).castShadow = false;
    for (const [y, w] of [[.08, .36], [0, .24], [-.08, .31]]) box(holo, w, .024, .008, glow(0xd7fdff, 1), -(.4 - w) / 2, y, .016, .004);
    return props;
  }

  /* pose: idle | walk | type | sit | sittype | scan | carry | pointL | pointR | cheer | alert | sleep | think | talk | wave
     look — boshni tomoshabinga burish burchagi (null bo'lsa, atrofga qaraydi). */
  animate(dt, t, pose, prop, look = null) {
    const wave = Math.sin(t * 9);
    // [shLx, shLz, elL, shRx, shRz, elR, hipL, hipR, kneeL, kneeR, headX, headZ, bodyY, headY, lean]
    const a = [0, -.11, -.16, 0, .11, -.16, 0, 0, 0, 0, 0, 0, Math.sin(t * 2.2) * .012, Math.sin(t * .7) * .2, 0];
    const holdLeft = () => { a[0] = -.55; a[1] = -.05; a[2] = -1.15; };
    const seat = () => { a[6] = a[7] = -1.52; a[8] = a[9] = 1.5; a[12] = -.31 + Math.sin(t * 2) * .006; };
    const typing = () => {
      a[0] = a[3] = -.5; a[2] = -1.05 + Math.sin(t * 17) * .1; a[5] = -1.05 + Math.cos(t * 19) * .1;
      a[1] = .08; a[4] = -.08; a[10] = .2; a[13] = Math.sin(t * 1.3) * .14;
    };
    if (pose === "walk") {
      const s = Math.sin(t * 8.5);
      a[0] = s * .55; a[3] = -s * .55; a[2] = a[5] = -.35;
      a[6] = -s * .62; a[7] = s * .62;
      a[8] = Math.max(0, Math.cos(t * 8.5)) * .95; a[9] = Math.max(0, -Math.cos(t * 8.5)) * .95;
      a[12] = Math.abs(Math.cos(t * 8.5)) * .065; a[13] = 0; a[14] = .08;
    } else if (pose === "type") {
      typing();
    } else if (pose === "sittype") {
      seat(); typing(); a[14] = .08;
    } else if (pose === "sit") {
      seat(); a[0] = a[3] = -.35; a[2] = a[5] = -.9; if (prop) holdLeft();
    } else if (pose === "scan" || pose === "carry") {
      holdLeft(); a[3] = -.55; a[4] = .05; a[5] = -1.15; a[10] = pose === "scan" ? .22 : .05; a[13] = 0;
    } else if (pose === "pointL") {
      a[0] = -.35; a[1] = -1.85 - Math.sin(t * 3) * .13; a[2] = -.25; a[13] = -.35;
    } else if (pose === "pointR") {
      a[3] = -.35; a[4] = 1.85 + Math.sin(t * 3) * .13; a[5] = -.25; a[13] = .35;
      if (prop) holdLeft();
    } else if (pose === "cheer") {
      a[4] = 2.65 + wave * .16; a[5] = -.2; a[12] = Math.abs(Math.sin(t * 5)) * .13; a[10] = -.12;
      if (prop) holdLeft(); else a[1] = -2.65 + wave * .16;
    } else if (pose === "alert") {
      a[1] = -2.3 - wave * .28; a[4] = 2.3 - wave * .28; a[2] = a[5] = -.5; a[13] = Math.sin(t * 6) * .3;
    } else if (pose === "wave") {
      a[4] = 2.3; a[3] = -.15; a[5] = -.75 + Math.sin(t * 11) * .45; a[11] = -.09; a[13] = 0;
    } else if (pose === "think") {
      a[3] = -.75; a[4] = -.28; a[5] = -2.35; a[0] = -.35; a[1] = .22; a[2] = -1.35;
      a[10] = -.08; a[11] = .14; a[13] = .12 + Math.sin(t * 1.5) * .08;
    } else if (pose === "talk") {
      a[0] = -.42 + Math.sin(t * 3.1) * .2; a[1] = -.2; a[2] = -1.15 + Math.sin(t * 4.3) * .35;
      a[3] = -.42 + Math.cos(t * 2.7) * .2; a[4] = .2; a[5] = -1.15 + Math.cos(t * 3.7) * .35;
      a[10] = Math.sin(t * 2.6) * .07; a[11] = Math.sin(t * 1.7) * .06; a[13] = Math.sin(t * 1.2) * .1;
    } else if (pose === "sleep") {
      seat(); a[0] = a[3] = -.35; a[2] = a[5] = -.85;
      a[10] = .28; a[11] = .24; a[12] = -.3 + Math.sin(t * 1.4) * .012; a[13] = 0; a[14] = -.12;
    } else if (prop) {
      holdLeft();
    }

    if (look !== null) a[13] = look;
    const k = Math.min(1, dt * 12);
    const c = this.angles;
    for (let i = 0; i < a.length; i++) c[i] += (a[i] - c[i]) * k;
    const [L, R] = this.arms;
    L.shoulder.rotation.set(c[0], 0, c[1]); L.elbow.rotation.x = c[2];
    R.shoulder.rotation.set(c[3], 0, c[4]); R.elbow.rotation.x = c[5];
    this.legs[0].hip.rotation.x = c[6]; this.legs[1].hip.rotation.x = c[7];
    this.legs[0].knee.rotation.x = c[8]; this.legs[1].knee.rotation.x = c[9];
    this.head.rotation.set(c[10], c[13], c[11]);
    this.body.position.y = c[12];
    this.body.rotation.x = c[14];

    const closed = pose === "sleep" || (t + this.phase) % 3.8 < .13;
    for (const eye of this.face.eyes) eye.scale.y = closed ? .1 : 1;
    const talking = pose === "talk";
    this.face.mouth.visible = talking || pose === "cheer" || pose === "wave";
    this.face.smile.visible = !this.face.mouth.visible;
    this.face.mouth.scale.y = talking ? .25 + Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3)) * .95 : .7;

    const both = pose === "scan" || pose === "carry";
    for (const [name, g] of Object.entries(this.props)) {
      g.visible = name === prop && (pose !== "walk" || both);
      if (name === prop) {
        g.position.set(both ? 0 : -.3, 1.34 + (pose === "scan" ? Math.sin(t * 2.4) * .06 : 0), .66);
        g.rotation.x = -.25;
      }
    }
  }
}

/* Suhbat va ro'yxat uchun kichik portretlar: har bir qahramonning boshi bir marta suratga olinadi. */
export function portraits(agents, size = 128) {
  const result = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return result;
  }
  renderer.setSize(size, size, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4a6a, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0dd, 1.8);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, .1, 20);
  camera.position.set(.35, 2.2, 2.7);
  camera.lookAt(0, 2.04, 0);
  for (const agent of agents) {
    const character = new Character(agent.look);
    character.animate(1, 0, "idle");
    scene.add(character.root);
    scene.background = new THREE.Color(agent.color).multiplyScalar(.28);
    renderer.render(scene, camera);
    result[agent.key] = renderer.domElement.toDataURL("image/png");
    scene.remove(character.root);
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}
