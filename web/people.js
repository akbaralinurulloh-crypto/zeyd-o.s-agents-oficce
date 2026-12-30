/* Realistik agentlar: Microsoft Rocketbox modellari va harakatlari (MIT, assets/v1/LICENSE.txt).
   Yuklanib bo'lguncha ofisda oddiy qahramonlar turadi; yuklanmasa ham ofis ishlayveradi.
   Interfeys characters3d.js dagi Character bilan bir xil: root va animate(). */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const ASSETS = "assets/v1/people/";     // fayl o'zgarsa, papka nomi ham o'zgaradi (brauzer bir yil keshlaydi)
export const SCALE = 1.45;              // model metr hisobida: stol va kreslo shu o'lchamga mos
const UNIT = .01 * SCALE;               // model santimetrda
const BASE_HIP = 89.5;                  // harakatlar yozib olingan skeletning tos balandligi
const STRIDE = 1.4 * SCALE;             // yurish klipi shu tezlikda oyoqni sirpantirmaydi

async function loadKind(id, gltf, textures, clips) {
  const map = async (part, color) => {
    const t = await textures.loadAsync(`${ASSETS}${id}_${part}.webp`);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const scene = (await gltf.loadAsync(`${ASSETS}${id}.glb`)).scene;
  const meshes = [];
  scene.traverse((node) => node.isMesh && meshes.push(node));
  /* Modelda bor qismlargina yuklanadi: hammada alohida soch yoki ko'zoynak yo'q. */
  const part = (mesh) => mesh.material.name.split("_").pop();
  const recipes = {
    body: async () => ({ map: await map("body_color", true), normalMap: await map("body_normal"), roughness: .72 }),
    head: async () => ({ map: await map("head_color", true), normalMap: await map("head_normal"), roughness: .6 }),
    opacity: async () => ({ map: await map("opacity_color", true), alphaTest: .45, side: THREE.DoubleSide, roughness: .65 }),
    glasses: async () => ({ map: await map("glasses", true), transparent: true, depthWrite: false, roughness: .2 }),
  };
  const materials = Object.fromEntries(await Promise.all([...new Set(meshes.map(part))].map(
    async (name) => [name, new THREE.MeshStandardMaterial(await (recipes[name] || recipes.body)())])));
  for (const mesh of meshes) {
    mesh.material = materials[part(mesh)];
    mesh.frustumCulled = false;
    mesh.raycast = () => {};            // bosishni yengil silindr qabul qiladi
  }
  scene.updateMatrixWorld(true);
  const ratio = scene.getObjectByName("Bip01").getWorldPosition(new THREE.Vector3()).y / BASE_HIP;
  return {
    model: scene,
    clips: clips.map((clip) => {
      const own = clip.clone();
      for (const track of own.tracks) if (track.name.endsWith(".position")) track.values = track.values.map((v) => v * ratio);
      return own;
    }),
  };
}

/* Har bir odam tayyor bo'lishi bilan onReady(id, kind) chaqiriladi: hammasi kutib turilmaydi. */
export async function loadPeople(ids, onReady) {
  const gltf = new GLTFLoader(), textures = new THREE.TextureLoader();
  const clips = (await gltf.loadAsync(`${ASSETS}anims.glb`)).animations;
  for (const id of ids) {
    const load = () => loadKind(id, gltf, textures, clips);
    try { onReady(id, await load().catch(load)); }     // tarmoqdagi bir martalik uzilish uchun qayta urinish
    catch (error) { console.warn("Qahramon yuklanmadi:", id, error); }
  }
}

/* ---------- soya va qo'ldagi buyumlar ---------- */
let shadowMaterial = null;
function contactShadow() {
  if (!shadowMaterial) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    fade.addColorStop(0, "rgba(0,0,0,.5)"); fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
    shadowMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), shadowMaterial);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = .03;
  return mesh;
}

/* [eni, bo'yi, qalinligi] santimetrda */
const PROPS = {
  phone: { size: [7, 14, 1], color: 0x14161c, glow: 0x3d7cff },
  passport: { size: [9, 13, 1.5], color: 0x1f6b46 },
  sheet: { size: [21, 29, .6], color: 0xf6f4ee },
  holo: { size: [24, 17, .8], color: 0x20263a, glow: 0x43e8ff },
};

const UP = new THREE.Vector3(0, 1, 0);
const parentTurn = new THREE.Quaternion(), turn = new THREE.Quaternion(), side = new THREE.Vector3();

export class Person {
  constructor(kind, phase = 0) {
    this.real = true;
    this.phase = phase;
    this.root = new THREE.Group();
    this.model = clone(kind.model);
    this.model.scale.multiplyScalar(UNIT);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 2.6, 10), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.3;
    this.root.add(this.model, contactShadow(), hit);

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = Object.fromEntries(kind.clips.map((clip) => [clip.name, this.mixer.clipAction(clip)]));
    this.bones = {};
    for (const [key, name] of [["head", "Bip01_Head"], ["handR", "Bip01_R_Hand"], ["handL", "Bip01_L_Hand"]]) {
      this.bones[key] = this.model.getObjectByName(name);
    }
    this.props = {};
    this.twisted = [];
    this.lookAngle = 0;
    this.playing = null;
    this.play("idle", 0);
    this.mixer.update(phase % 5);        // hammasi bir xil nafas olmasin
  }

  play(name, fade = .35) {
    if (this.playing === name) return;
    const next = this.actions[name] || this.actions.idle;
    const previous = this.playing && this.actions[this.playing];
    next.reset().setEffectiveWeight(1).play();
    if (previous && previous !== next) { if (fade) previous.crossFadeTo(next, fade, false); else previous.stop(); }
    this.playing = name;
  }

  clipFor(pose, prop) {
    if (pose === "walk") return "walk";
    if (pose === "sitthink") return "sitthink";
    if (pose === "sitsleep") return "yawn";
    if (pose.startsWith("sit")) return "sit";
    if (prop && ["idle", "scan", "carry"].includes(pose)) return "phone";
    if (pose === "talk" || pose.startsWith("point")) return "talk";
    if (pose === "alert") return "excited";
    if (pose === "wave" || pose === "cheer") return pose;
    return "idle";
  }

  /* Animatsiya ustiga kichik qo'shimcha burilish (dunyo o'qi bo'yicha). Keyingi kadrda bekor qilinadi. */
  twist(bone, axis, angle) {
    this.twisted.push([bone, bone.quaternion.clone()]);
    bone.parent.getWorldQuaternion(parentTurn);
    turn.setFromAxisAngle(axis, angle).multiply(parentTurn);
    bone.quaternion.premultiply(parentTurn.invert().multiply(turn));
  }

  hold(name) {
    if (name && !this.props[name]) {
      const spec = PROPS[name] || PROPS.phone;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...spec.size),
        new THREE.MeshStandardMaterial({ color: spec.color, roughness: .5, emissive: spec.glow || 0, emissiveIntensity: spec.glow ? .6 : 0 }));
      mesh.position.set(9, -3, 0);        // kaftning o'rtasi
      mesh.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      this.bones.handR.add(mesh);
      this.props[name] = mesh;
    }
    for (const [key, mesh] of Object.entries(this.props)) mesh.visible = key === name;
  }

  animate(dt, t, pose, prop, look, speed = 0) {
    for (let i = this.twisted.length - 1; i >= 0; i--) this.twisted[i][0].quaternion.copy(this.twisted[i][1]);
    this.twisted.length = 0;
    const clip = this.clipFor(pose, prop);
    this.play(clip);
    if (clip === "walk") this.actions.walk.timeScale = THREE.MathUtils.clamp(speed / STRIDE, .8, 2.3);
    this.mixer.update(dt);
    this.hold(clip === "phone" ? prop : null);

    this.lookAngle += ((look ?? 0) - this.lookAngle) * Math.min(1, dt * 4);
    const nod = pose === "sittalk" ? Math.sin(t * 6 + this.phase) * .07
      : pose === "think" ? .22 : pose === "sleep" ? .5 : pose === "sittype" ? .12 : 0;
    const typing = pose === "sittype";
    if (!typing && !nod && Math.abs(this.lookAngle) < .01) return;
    this.root.updateWorldMatrix(true, true);
    this.root.getWorldQuaternion(turn);
    side.set(1, 0, 0).applyQuaternion(turn);      // qahramonning yon o'qi
    const axis = side.clone();
    if (Math.abs(this.lookAngle) >= .01) this.twist(this.bones.head, UP, this.lookAngle);
    if (nod) this.twist(this.bones.head, axis, nod);
    if (typing) {
      this.twist(this.bones.handR, axis, Math.sin(t * 13 + this.phase) * .16);
      this.twist(this.bones.handL, axis, Math.sin(t * 11 + this.phase + 2) * .16);
    }
  }
}
