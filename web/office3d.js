/* 3D ofisni boshqaradi: qahramonlar yurishi va ishlari, kamera, ism yorliqlari va pufakchalar. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Character } from "./characters3d.js";
import { Person, loadPeople } from "./people.js";
import { buildOffice, createStage, route, roomCenter, FLOOR, SIGNS, STATIONS } from "./scene.js";
import { task, IDLE } from "./tasks.js";
import { AGENTS, BY_KEY, ROOM_BY_ID } from "./roster.js";

const WORKING = ["online", "reader"];
const HOME = "boss";   // ochilganda CEO bo'limi ko'rinadi

class Agent {
  constructor(spec, index, stage, onTask) {
    this.key = spec.key;
    this.spec = spec;
    this.index = index;
    this.onTask = onTask;
    this.character = new Character(spec.look, index * .7);
    this.character.root.scale.setScalar(1.3);
    this.character.root.userData.agent = spec.key;
    this.position = { ...STATIONS[spec.key].desk };
    this.rotation = 0;
    this.character.root.position.set(this.position.x, 0, this.position.z);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.62, .76, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.bubble = document.createElement("button");
    this.bubble.type = "button";
    this.bubble.className = "bubble mini";
    this.bubble.style.setProperty("--accent", spec.color);
    this.bubble.append(document.createElement("b"), document.createElement("span"));
    this.bubble.firstChild.textContent = spec.name;
    stage.append(this.bubble);
    this.mode = "offline";
    this.alerts = 0;
    this.idleIndex = index;   // hammasi bir vaqtda bir xil ishni qilmasin
    this.pending = [];        // hozir ham davom etayotgan haqiqiy ishlar (bo'sh vaqtda ularga qaytadi)
    this.active = "desk";
    this.waving = 0;
    this.board = {};
    this.reset();
  }

  reset() { this.queue = []; this.current = null; this.path = []; this.left = 0; }

  /* Realistik model yuklangach, oddiy qahramon o'rnini egallaydi. */
  upgrade(kind, scene) {
    const person = new Person(kind, this.index * .7);
    person.root.userData.agent = this.key;
    person.root.position.copy(this.character.root.position);
    person.root.rotation.y = this.rotation;
    scene.remove(this.character.root);
    scene.add(person.root);
    this.character = person;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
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
      ? task("chat", "think", "Xabaringizni o'qiyapman…", 120)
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
    this.path = route(this.position, STATIONS[this.key][this.current.station]);
    this.bubble.lastChild.textContent = this.current.text;
    this.onTask(this.key, this.current.text);
    this.fresh = false;
  }

  update(dt, t, camera) {
    if (!this.current) { this.current = this.nextTask(); this.fresh = true; }
    if (this.fresh) this.begin();
    const station = STATIONS[this.key][this.current.station];
    const real = this.character.real;
    const speed = this.current.chat ? (real ? 6.5 : 11) : (real ? 3.6 : 6);
    let step = speed * dt;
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
    if (!walking && station.seat) {
      const seated = { type: "sittype", think: "sitthink", talk: "sittalk", sleep: "sitsleep" }[pose] || "sit";
      if (real || pose === "type" || pose === "idle") pose = seated;
    }
    this.waving = Math.max(0, this.waving - dt);
    if (this.waving > 0 && !walking && !this.current.chat && !station.seat && pose !== "sleep") pose = "wave";
    /* Bo'sh turganda ba'zan tomoshabinga qarab qo'yadi. */
    const glance = (pose === "idle" || pose === "sit" || pose === "wave") && Math.sin(t * .45 + this.index) > .2;
    const look = glance ? THREE.MathUtils.clamp(Math.atan2(Math.sin(toCamera - this.rotation), Math.cos(toCamera - this.rotation)), -.65, .65) : null;

    this.active = walking ? null : this.current.station;
    this.seated = !walking && Boolean(station.seat);
    this.character.root.position.set(this.position.x, 0, this.position.z);
    this.character.root.rotation.y = this.rotation;
    this.character.animate(dt, t, pose, this.current.prop, look, speed);
    this.ring.position.set(this.position.x, .07, this.position.z);
    this.ring.scale.setScalar(1 + Math.sin(t * 3) * .06);
    if (!walking) {
      this.left -= dt;
      if (this.left <= 0) this.current = null;
    }
  }
}

export function createOffice(container, { onSelect, onTask }) {
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, .5, 700);
  const scene = new THREE.Scene();
  const view = createStage(container, scene, camera);
  const world = buildOffice(scene, () => { view.renderer.shadowMap.needsUpdate = true; });
  const agents = Object.fromEntries(AGENTS.map((spec, i) => [spec.key, new Agent(spec, i, container, onTask)]));
  const everyone = Object.values(agents);
  for (const agent of everyone) scene.add(agent.character.root, agent.ring);
  loadPeople(everyone.map((a) => a.spec.look.model), (id, kind) => {
    for (const agent of everyone) if (agent.spec.look.model === id) agent.upgrade(kind, scene);
  }).catch((error) => console.warn("Realistik qahramonlar yuklanmadi:", error));

  const controls = new OrbitControls(camera, view.canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = false;     // o'ng tugma (telefonda ikki barmoq) bilan ofis bo'ylab siljish
  controls.minAzimuthAngle = -.75; controls.maxAzimuthAngle = .75;
  controls.minPolarAngle = .95; controls.maxPolarAngle = 1.47;   // tepadan qaralmaydi
  controls.minDistance = 8; controls.maxDistance = 260;

  /* ---------- kamera ---------- */
  let selected = "ceo";
  let preset = HOME;
  let goal = null;
  let followTime = 0;               // kuzatishda joriy agent qancha ko'rsatildi
  const FOLLOW_SECONDS = 8;
  let cameraListener = () => {};
  /* Kamera pastroqdan, xuddi ofis ichiga kirib qaragandek: gorizontdan taxminan 24 daraja. */
  const direction = (height = .45) => new THREE.Vector3(0, height, 1).normalize();
  const fit = (halfWidth, least) => Math.max(least, halfWidth / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));

  function shot(name) {
    if (name === "follow") {
      const p = agents[selected].position;
      const target = new THREE.Vector3(p.x, 1.9, p.z);
      return { target, position: target.clone().addScaledVector(direction(.4), fit(5.5, 17)) };
    }
    if (ROOM_BY_ID[name]) {
      const center = roomCenter(name);
      const target = new THREE.Vector3(center.x, 1.6, center.z - .8);
      return { target, position: target.clone().addScaledVector(direction(), fit(12.6, 30)) };
    }
    /* umumiy: butun zal kengligi bo'yicha sig'adi */
    const target = new THREE.Vector3(0, 0, FLOOR.centerZ + 2);
    return { target, position: target.clone().addScaledVector(direction(.5), fit(FLOOR.halfWidth + 3, 60)) };
  }
  function setCamera(name, instant) {
    preset = name;
    goal = shot(name);
    container.classList.toggle("near", name !== "all");
    if (instant) { camera.position.copy(goal.position); controls.target.copy(goal.target); controls.update(); goal = null; }
    cameraListener(name, selected);
  }
  /* «Kuzatish» agentlarni navbatma-navbat ko'rsatadi; tugma qayta bosilsa, darrov keyingisiga o'tadi. */
  function followNext() {
    select(AGENTS[(agents[selected].index + 1) % AGENTS.length].key, false);
  }
  function chooseCamera(name) {
    if (name === "follow") {
      if (preset === "follow") followNext();
      followTime = 0;
    }
    setCamera(name);
  }
  controls.addEventListener("start", () => { goal = null; preset = "free"; container.classList.add("near"); cameraListener("free", selected); });
  view.canvas.addEventListener("dblclick", () => setCamera("all"));

  let size = "";
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || size === `${w}x${h}`) return;
    size = `${w}x${h}`;
    view.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    setCamera(preset === "free" ? HOME : preset, true);
  }
  new ResizeObserver(resize).observe(container);

  function select(key, wave = true) {
    selected = key;
    followTime = 0;
    for (const agent of everyone) agent.ring.visible = agent.key === key;
    if (wave) agents[key].waving = 1.8;
    if (preset === "follow") cameraListener("follow", key);
  }
  select("ceo", false);

  /* Qahramon yoki uning yorlig'i bosilsa, o'sha agent tanlanadi. */
  const ray = new THREE.Raycaster();
  let pressed = null;
  view.canvas.addEventListener("pointerdown", (event) => { pressed = [event.clientX, event.clientY]; });
  view.canvas.addEventListener("pointerup", (event) => {
    if (!pressed || event.button !== 0 || Math.hypot(event.clientX - pressed[0], event.clientY - pressed[1]) > 5) return;
    const box = view.canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX - box.x) / box.width * 2 - 1, -(event.clientY - box.y) / box.height * 2 + 1), camera);
    let hit = ray.intersectObjects(everyone.map((a) => a.character.root), true)[0]?.object;
    while (hit && !hit.userData.agent) hit = hit.parent;
    if (hit) onSelect(hit.userData.agent);
  });
  for (const agent of everyone) agent.bubble.addEventListener("click", () => onSelect(agent.key));

  /* Bo'lim nomlari: sahifa ustidagi oddiy matn, shuning uchun har qanday masofada tiniq. */
  const signs = SIGNS.map((spec) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "sign";
    el.textContent = spec.name;
    el.style.setProperty("--accent", spec.color);
    el.addEventListener("click", () => setCamera(spec.id));
    container.append(el);
    return { ...spec, el };
  });
  function placeSigns() {
    const w = container.clientWidth, h = container.clientHeight;
    for (const sign of signs) {
      point.set(sign.x, sign.y, sign.z).project(camera);
      sign.el.hidden = point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > .98;
      if (sign.el.hidden) continue;
      const x = Math.min(Math.max((point.x + 1) / 2 * w - sign.el.offsetWidth / 2, 4), w - sign.el.offsetWidth - 4);
      const y = Math.min(Math.max((1 - point.y) / 2 * h - sign.el.offsetHeight / 2, 4), h - sign.el.offsetHeight - 4);
      sign.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  /* Tartib uchun to'liq pufak faqat tanlangan yoki suhbatdagi agentda; qolganlarida ism yorlig'i. */
  const point = new THREE.Vector3();
  function placeBubbles() {
    const w = container.clientWidth, h = container.clientHeight;
    const placed = [{ x: 0, y: 0, width: Math.min(w, 560), height: 50 }];   // kamera tugmalari
    const order = [...everyone].sort((a, b) => (b.key === selected) - (a.key === selected) || a.position.z - b.position.z);
    for (const agent of order) {
      const tall = agent.character.real ? (agent.seated ? 2.55 : 3.05) : (agent.seated ? 3.2 : 3.7);
      point.set(agent.position.x, tall, agent.position.z).project(camera);
      const el = agent.bubble;
      el.hidden = point.z > 1 || Math.abs(point.x) > 1.05 || Math.abs(point.y) > 1.15;
      if (el.hidden) continue;
      el.classList.toggle("mini", !(agent.current?.chat || (agent.key === selected && preset !== "all")));
      el.classList.toggle("alert", agent.alerts > 0);
      const width = el.offsetWidth, height = el.offsetHeight;
      const anchor = (point.x + 1) / 2 * w;
      const x = Math.min(Math.max(anchor - width / 2, 4), w - width - 4);
      let y = Math.min(Math.max((1 - point.y) / 2 * h - height - 8, 4), h - height - 4);
      for (const o of placed) {
        if (x < o.x + o.width && x + width > o.x && y < o.y + o.height && y + height > o.y) y = o.y + o.height + 4;
      }
      placed.push({ x, y, width, height });
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      el.style.setProperty("--tail", `${Math.min(Math.max(anchor - x, 14), width - 14)}px`);
    }
  }

  /* ---------- asosiy sikl ---------- */
  let visible = true;
  const clock = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  let previous = performance.now();
  view.renderer.setAnimationLoop((time) => {
    const dt = Math.min(Math.max(time - previous, 0) / 1000, .1);
    previous = time;
    const t = time / 1000;
    resize();
    for (const agent of everyone) agent.update(dt, t, camera);
    if (!visible) return;
    const state = {};
    for (const a of everyone) state[a.key] = { ...a.board, active: a.active, online: WORKING.includes(a.mode), mode: a.mode, alerts: a.alerts };
    /* Orqa qatorga yaqindan qaralsa, old qatorning baland ekranlari yashiriladi. */
    const cutaway = preset !== "all" && controls.target.z < -3 && camera.position.distanceTo(controls.target) < 70;
    world.update(t, { agents: state, clock: clock.format(new Date()), cutaway });
    if (preset === "follow") {
      followTime += dt;
      if (followTime >= FOLLOW_SECONDS && !agents[selected].current?.chat) followNext();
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
    placeSigns();
    placeBubbles();
  });

  return {
    update(key, { mode, alerts, pending, fresh, board }) {
      const agent = agents[key];
      agent.setMode(mode);
      Object.assign(agent, { alerts, pending, board });
      agent.push(fresh);
    },
    talk: (key, phase, text) => { select(key, false); agents[key].talk(phase, text); },
    release: (key) => agents[key].release(),
    assign: (key, tasks) => agents[key].push(tasks),
    select,
    /* ro'yxatdan tanlanganda kamera agent xonasiga boradi */
    focus: (key) => { select(key); setCamera(BY_KEY[key].room); },
    camera: (name) => chooseCamera(name),
    onCamera: (listener) => { cameraListener = listener; },
    setVisible(value) {
      visible = value;
      for (const agent of everyone) agent.bubble.style.display = value ? "" : "none";
      for (const sign of signs) sign.el.style.display = value ? "" : "none";
    },
  };
}
