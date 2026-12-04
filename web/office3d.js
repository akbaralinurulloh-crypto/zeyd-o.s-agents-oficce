/* 3D ofisni boshqaradi: qahramonlar yurishi va ishlari, kamera, pufakchalar. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Character } from "./characters3d.js";
import { buildOffice, createStage, route, STATIONS } from "./scene.js";
import { task, IDLE } from "./tasks.js";

const WORKING = ["online", "reader", "demo"];
const NAMES = { ace: "ACE", hunter: "AGENT HUNTER" };
const COLORS = { ace: 0x41b6ff, hunter: 0xb98cff };

class Agent {
  constructor(key, side, stage, onTask) {
    this.key = key;
    this.side = side;
    this.onTask = onTask;
    this.character = new Character(key);
    this.character.root.scale.setScalar(1.3);
    this.character.root.userData.agent = key;
    this.position = { ...STATIONS[key].sofa };
    this.rotation = STATIONS[key].sofa.face;
    this.character.root.position.set(this.position.x, 0, this.position.z);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.62, .74, 56), new THREE.MeshBasicMaterial({ color: COLORS[key], transparent: true, opacity: .95, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.bubble = document.createElement("div");
    this.bubble.className = `bubble ${key}`;
    this.bubble.append(document.createElement("b"), document.createElement("span"));
    this.bubble.firstChild.textContent = NAMES[key];
    stage.append(this.bubble);
    this.mode = "offline";
    this.alerts = 0;
    this.idleIndex = 0;
    this.pending = [];   // hozir ham davom etayotgan haqiqiy ishlar (bo'sh vaqtda ularga qaytadi)
    this.active = null;
    this.waving = 0;
    this.board = {};
    this.reset();
  }

  reset() { this.queue = []; this.current = null; this.path = []; this.left = 0; }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.idleIndex = 0;
    if (!this.current?.chat) this.reset();
  }

  push(tasks) {
    if (!tasks.length) return;
    if (this.current && this.current.idle) this.current = null;   // haqiqiy ish bo'sh vaqtdan ustun
    this.queue.push(...tasks);
    if (this.queue.length > 8) this.queue.splice(0, this.queue.length - 8);
  }

  /* Suhbat paytida agent ishini to'xtatib, tomoshabinga yaqin keladi. */
  talk(phase, text) {
    const item = phase === "ask"
      ? task("chat", "think", "Savolingizni o'qiyapman…", 120)
      : task("chat", "talk", text, Math.min(14, 4 + text.length / 40));
    this.current = { ...item, chat: true };
    this.fresh = true;
  }

  release() { if (this.current?.chat) this.current = null; }

  nextTask() {
    if (this.queue.length) return this.queue.shift();
    const list = !WORKING.includes(this.mode) ? IDLE[this.mode] : [...this.pending, ...IDLE[this.key]];
    return { ...list[this.idleIndex++ % list.length], idle: true };
  }

  begin() {
    this.left = this.current.seconds;
    this.path = route(this.position, STATIONS[this.key][this.current.station], this.side);
    this.bubble.lastChild.textContent = this.current.text;
    this.onTask(this.key, this.current.text);
    if (this.current.onStart) this.current.onStart();
    this.fresh = false;
  }

  update(dt, t, camera) {
    if (!this.current) { this.current = this.nextTask(); this.fresh = true; }
    if (this.fresh) this.begin();
    const station = STATIONS[this.key][this.current.station];
    let step = (this.current.chat ? 6 : this.mode === "offline" ? 2.1 : 3.8) * dt;
    let heading = null;
    while (this.path.length && step > 0) {
      const goal = this.path[0];
      const dx = goal.x - this.position.x, dz = goal.z - this.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > .001) heading = Math.atan2(dx, dz);
      if (distance <= step) { this.position.x = goal.x; this.position.z = goal.z; this.path.shift(); step -= distance; }
      else { this.position.x += dx / distance * step; this.position.z += dz / distance * step; step = 0; }
    }
    const walking = this.path.length > 0;
    const toCamera = Math.atan2(camera.position.x - this.position.x, camera.position.z - this.position.z);
    let facing = walking && heading !== null ? heading : station.face;
    if (!walking && this.current.chat) facing = toCamera;
    const turn = Math.atan2(Math.sin(facing - this.rotation), Math.cos(facing - this.rotation));
    this.rotation += turn * Math.min(1, dt * 9);

    let pose = walking ? "walk" : this.current.pose;
    if (pose === "point") pose = `point${station.arm}`;
    if (!walking && station.seat && (pose === "type" || pose === "idle")) pose = pose === "type" ? "sittype" : "sit";
    this.waving = Math.max(0, this.waving - dt);
    if (this.waving > 0 && !walking && !this.current.chat && !station.seat && pose !== "sleep") pose = "wave";
    /* Bo'sh turganda ba'zan tomoshabinga qarab qo'yadi. */
    const glance = (pose === "idle" || pose === "sit" || pose === "wave") && Math.sin(t * .45 + this.side) > .2;
    const look = glance ? THREE.MathUtils.clamp(Math.atan2(Math.sin(toCamera - this.rotation), Math.cos(toCamera - this.rotation)), -.65, .65) : null;

    this.active = walking ? null : this.current.station;
    this.seated = !walking && Boolean(station.seat);
    this.sleeping = !walking && pose === "sleep";
    this.character.root.position.set(this.position.x, 0, this.position.z);
    this.character.root.rotation.y = this.rotation;
    this.character.animate(dt, t, pose, this.current.prop, look);
    this.ring.position.set(this.position.x, .06, this.position.z);
    this.ring.scale.setScalar(1 + Math.sin(t * 3) * .06);
    if (!walking) {
      this.left -= dt;
      if (this.left <= 0) this.current = null;
    }
  }
}

export function createOffice(container, { onSelect, onTask }) {
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, .5, 200);
  const scene = new THREE.Scene();
  const view = createStage(container, scene, camera);
  const world = buildOffice(scene);
  const agents = { ace: new Agent("ace", -1, container, onTask), hunter: new Agent("hunter", 1, container, onTask) };
  for (const agent of Object.values(agents)) scene.add(agent.character.root, agent.ring);

  const controls = new OrbitControls(camera, view.canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minAzimuthAngle = -.75; controls.maxAzimuthAngle = .75;
  controls.minPolarAngle = .42; controls.maxPolarAngle = 1.36;
  controls.minDistance = 6; controls.maxDistance = 90;

  /* ---------- kamera ---------- */
  let selected = "ace";
  let preset = "all";
  let goal = null;
  let followTime = 0;               // kuzatishda joriy agent qancha ko'rsatildi
  const FOLLOW_SECONDS = 9;
  let cameraListener = () => {};
  /* Baland (tor) oynada kamera tepadan qaraydi: pol ko'proq ko'rinib, kadr to'ladi. */
  const direction = () => new THREE.Vector3(0, .52 + THREE.MathUtils.clamp(1.75 - camera.aspect, 0, .8) * .55, .85).normalize();
  const fit = (halfWidth, least, extra) => Math.max(least, halfWidth / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) + extra);

  function shot(name) {
    if (name === "follow") {
      const p = agents[selected].position;
      const target = new THREE.Vector3(p.x, 1.6, p.z);
      return { target, position: target.clone().addScaledVector(direction(), fit(3.2, 9.5, 3)) };
    }
    if (name === "ace" || name === "hunter") {
      const target = new THREE.Vector3(name === "ace" ? -6.2 : 6.2, 2.45, -1.8);
      return { target, position: target.clone().addScaledVector(direction(), fit(6.8, 18, 3)) };
    }
    const target = new THREE.Vector3(0, 1.65, -.4);
    return { target, position: target.clone().addScaledVector(direction(), fit(12.3, 23, 2.5)) };
  }
  function setCamera(name, instant) {
    preset = name;
    goal = shot(name);
    if (instant) { camera.position.copy(goal.position); controls.target.copy(goal.target); controls.update(); goal = null; }
    cameraListener(name, selected);
  }
  /* «Kuzatish» ikkala agentni navbatma-navbat ko'rsatadi; tugma qayta bosilsa, darrov ikkinchisiga o'tadi. */
  function followOther() {
    select(selected === "ace" ? "hunter" : "ace", false);
  }
  function chooseCamera(name) {
    if (name === "follow") {
      if (preset === "follow") followOther();
      followTime = 0;
    }
    setCamera(name);
  }
  controls.addEventListener("start", () => { goal = null; preset = "free"; cameraListener("free", selected); });
  view.canvas.addEventListener("dblclick", () => setCamera("all"));

  let size = "";
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || size === `${w}x${h}`) return;
    const first = !size;
    size = `${w}x${h}`;
    view.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    setCamera(preset === "free" ? "all" : preset, first || true);
  }
  new ResizeObserver(resize).observe(container);

  function select(key, wave = true) {
    selected = key;
    followTime = 0;
    for (const agent of Object.values(agents)) agent.ring.visible = agent.key === key;
    if (wave) agents[key].waving = 1.8;
    if (preset === "follow") cameraListener("follow", key);
  }
  select("ace", false);

  /* Qahramon yoki uning pufagi bosilsa, o'sha agent tanlanadi. */
  const ray = new THREE.Raycaster();
  let pressed = null;
  view.canvas.addEventListener("pointerdown", (event) => { pressed = [event.clientX, event.clientY]; });
  view.canvas.addEventListener("pointerup", (event) => {
    if (!pressed || Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > 5) return;
    const box = view.canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX - box.x) / box.width * 2 - 1, -(event.clientY - box.y) / box.height * 2 + 1), camera);
    let hit = ray.intersectObjects(Object.values(agents).map((a) => a.character.root), true)[0]?.object;
    while (hit && !hit.userData.agent) hit = hit.parent;
    if (hit) onSelect(hit.userData.agent);
  });
  for (const agent of Object.values(agents)) agent.bubble.addEventListener("click", () => onSelect(agent.key));

  const point = new THREE.Vector3();
  function placeBubbles() {
    const w = container.clientWidth, h = container.clientHeight;
    const placed = [{ x: 0, y: 0, width: Math.min(w, 400), height: 48 }];   // kamera tugmalari
    for (const agent of Object.values(agents)) {
      point.set(agent.position.x, agent.sleeping || agent.seated ? 3.35 : 3.8, agent.position.z).project(camera);
      const el = agent.bubble;
      el.hidden = point.z > 1 || Math.abs(point.x) > 1.15;
      if (el.hidden) continue;
      const width = el.offsetWidth, height = el.offsetHeight;
      const anchor = (point.x + 1) / 2 * w;
      const x = Math.min(Math.max(anchor - width / 2, 6), w - width - 6);
      let y = Math.min(Math.max((1 - point.y) / 2 * h - height - 12, 6), h - height - 12);
      for (const o of placed) {
        if (x < o.x + o.width && x + width > o.x && y < o.y + o.height && y + height > o.y) y = o.y + o.height + 8;
      }
      placed.push({ x, y, width, height });
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.setProperty("--tail", `${Math.min(Math.max(anchor - x, 18), width - 18)}px`);
    }
  }

  /* ---------- asosiy sikl ---------- */
  let visible = true;
  let demo = false;
  const clock = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  let previous = performance.now();
  view.renderer.setAnimationLoop((time) => {
    const dt = Math.min(Math.max(time - previous, 0) / 1000, .1);
    previous = time;
    const t = time / 1000;
    resize();
    for (const agent of Object.values(agents)) agent.update(dt, t, camera);
    if (!visible) return;
    const state = (a) => ({ ...a.board, active: a.active, online: WORKING.includes(a.mode), mode: a.mode, alerts: a.alerts });
    world.update(t, { ace: state(agents.ace), hunter: state(agents.hunter), clock: clock.format(new Date()), demo });
    if (preset === "follow") {
      followTime += dt;
      if (followTime >= FOLLOW_SECONDS && !agents[selected].current?.chat) followOther();
      goal = shot("follow");
    }
    if (goal) {
      const k = 1 - Math.exp(-dt * 4);
      camera.position.lerp(goal.position, k);
      controls.target.lerp(goal.target, k);
      if (preset !== "follow" && camera.position.distanceTo(goal.position) < .02) goal = null;
    }
    controls.update();
    view.render();
    placeBubbles();
  });

  return {
    update(key, { mode, alerts, pending, fresh, board, restart }) {
      const agent = agents[key];
      agent.setMode(mode);
      if (restart) agent.reset();
      Object.assign(agent, { alerts, pending, board });
      agent.push(fresh);
    },
    push: (key, tasks) => agents[key].push(tasks),
    talk: (key, phase, text) => { select(key, false); agents[key].talk(phase, text); },
    release: (key) => agents[key].release(),
    select,
    camera: (name) => chooseCamera(name),
    onCamera: (listener) => { cameraListener = listener; },
    setVisible(value) {
      visible = value;
      for (const agent of Object.values(agents)) agent.bubble.style.display = value ? "" : "none";
    },
    setDemo: (value) => { demo = value; },
  };
}
