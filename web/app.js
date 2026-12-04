/* Dashboard: serverdan haqiqiy holatni oladi va bo'limlarga tarqatadi; 3D ofis va suhbatni bog'laydi. */
import { createOffice } from "./office3d.js";
import { aceTask, hunterTasks } from "./tasks.js";
import { createChat } from "./chat.js";
import { renderReports, element } from "./reports.js";
import { renderConnections, LINK_TEXT } from "./connections.js";

const $ = (selector) => document.querySelector(selector);
const zoned = (options) => new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", ...options });
const clockFormat = zoned({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayFormat = zoned({ day: "2-digit", month: "2-digit" });
const dateFormat = zoned({ day: "2-digit", month: "2-digit", year: "numeric" });
const shortFormat = zoned({ hour: "2-digit", minute: "2-digit" });

function formatTime(seconds) {
  const date = new Date(seconds * 1000);
  const today = dayFormat.format(date) === dayFormat.format(new Date());
  return today ? shortFormat.format(date) : `${dayFormat.format(date)} ${shortFormat.format(date)}`;
}

/* ---------- 3D ofis va suhbat ---------- */
let chat;
const office = createOffice($("#stage"), {
  onSelect: (key) => { chat.select(key); },
  onTask: (key, text) => { $(`.agent[data-agent="${key}"] .now span`).textContent = text; },
});

chat = createChat({
  onAsk: (key) => office.talk(key, "ask"),
  onReply: (key, reply) => {
    if (!reply) { office.release(key); return; }
    const first = reply.split("\n").find((line) => line.trim()) || reply;
    office.talk(key, "reply", first.length > 90 ? `${first.slice(0, 88)}…` : first);
    poll();
  },
  onSelect: (key) => office.select(key),
});

for (const button of document.querySelectorAll("[data-camera]")) {
  button.addEventListener("click", () => office.camera(button.dataset.camera));
}
office.onCamera((name, followed) => {
  for (const button of document.querySelectorAll("[data-camera]")) button.setAttribute("aria-pressed", String(button.dataset.camera === name));
  $('[data-camera="follow"]').textContent = name === "follow" ? `Kuzatish: ${followed === "ace" ? "Ace" : "Agent Hunter"} ⇄` : "Kuzatish";
});
$("#fullscreen").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else $("#stage").requestFullscreen?.();
});

/* ---------- bo'limlar ---------- */
const VIEWS = { ofis: "Ofis", hisobot: "Hisobotlar", faoliyat: "Faoliyat", ulanish: "Ulanish" };
function showView() {
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "ofis";
  for (const section of document.querySelectorAll("[data-view]")) section.hidden = section.dataset.view !== name;
  for (const link of document.querySelectorAll("[data-link]")) {
    if (link.dataset.link === name) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  $("#title").textContent = VIEWS[name];
  office.setVisible(name === "ofis");
}
addEventListener("hashchange", showView);
showView();

/* ---------- umumiy ko'rinishlar ---------- */
const KPIS = [
  ["ace", "Ochiq reyslar"], ["ace", "Reyslardagi mijozlar"], ["ace", "Bugun jadvalga yozildi"],
  ["hunter", "Bugun joylandi"], ["hunter", "Navbatdagi postlar"], ["all", "E'tibor talab qiladi"],
];
function renderKpis(values) {
  $("#kpis").replaceChildren(...KPIS.map(([agent, name], i) => {
    const [value, note] = values[i];
    const tile = element("div", `kpi${agent === "all" && value > 0 ? " alert" : ""}`);
    tile.dataset.agent = agent;
    tile.append(element("span", "", name), element("strong", "", value == null ? "—" : String(value)), element("small", "", note));
    return tile;
  }));
}

const PILLS = {
  online: ["● ONLAYN", "online"], reader: ["◐ MA'LUMOT ULANGAN", "reader"], offline: ["○ OFLAYN", ""],
  paused: ["⏸ PAUZA", "paused"], demo: ["DEMO", "demo"],
};

function renderAgent(key, mode, pillText, summary, feed, emptyText) {
  const card = $(`.agent[data-agent="${key}"]`);
  const pill = card.querySelector(".pill");
  pill.textContent = pillText || PILLS[mode][0];
  pill.className = `pill ${PILLS[mode][1]}`;
  const team = $(`[data-team="${key}"]`);
  team.querySelector("i").className = PILLS[mode][1];
  team.querySelector("small").textContent = summary;
  team.title = summary;
  const rows = feed.slice(0, 8).map(({ at, text }) => {
    const li = element("li");
    li.append(element("time", "", formatTime(at)), element("span", "", text));
    return li;
  });
  card.querySelector(".feed").replaceChildren(...(rows.length ? rows : [element("li", "empty", emptyText)]));
}

/* ---------- faoliyat ---------- */
let timeline = [];
let filter = "all";
let timelineDrawn = "";
function renderTimeline() {
  const items = timeline.filter((e) => filter === "all" || e.agent === filter);
  const signature = JSON.stringify([filter, items]);
  if (signature === timelineDrawn) return;
  timelineDrawn = signature;
  const rows = items.map((e) => {
    const li = element("li");
    li.append(element("time", "", formatTime(e.at)), element("span", `tag ${e.agent}`, e.agent === "ace" ? "ACE" : "AGENT HUNTER"), element("span", "", e.text));
    return li;
  });
  $("#timeline").replaceChildren(...(rows.length ? rows : [element("li", "empty", "Hali hodisa yo'q.")]));
}
for (const button of document.querySelectorAll("[data-filter]")) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    for (const other of document.querySelectorAll("[data-filter]")) other.setAttribute("aria-pressed", String(other === button));
    renderTimeline();
  });
}

/* ---------- jonli ma'lumot ---------- */
const seen = { ace: null, hunter: null };

/* Oldingi so'rovdan beri o'zgargan yozuvlar (birinchi so'rovda eskilari qayta o'ynalmaydi). */
function freshEvents(key, events, signature) {
  const keys = events.map(signature);
  const fresh = seen[key] ? events.filter((e) => !seen[key].has(signature(e))) : [];
  seen[key] = new Set([...(seen[key] || []), ...keys]);
  return fresh.reverse();
}

const DB_NOTE = { missing: "Baza bu kompyuterda topilmadi", error: "Bazani o'qib bo'lmadi", unreachable: "Agent javob bermayapti", ok: "Hali hodisa yo'q" };
const DRAFT_FRESH = 30 * 60;

function modeOf(data) {
  if (data.link === "ok" && !data.online) return "reader";
  return data.online ? "online" : "offline";
}

function summaryOf(data) {
  if (data.link === "ok") return data.polling ? "To'liq ulangan" : "Jadval ulangan (o'qish)";
  return LINK_TEXT[data.link] || data.link;
}

function chatAccess(key, data) {
  const why = data.link === "ok" ? "" : `${LINK_TEXT[data.link] || data.link}. Ulash qadamlari «Ulanish» bo'limida.`;
  chat.setAccess(key, data.link === "ok", why);
}

const eventText = {
  ace: (e) => aceTask(e.step, e.id).text,
  hunter: (e) => hunterTasks(e).at(-1).text,
};

function applyAce(data, now) {
  const events = data.events || [];
  const counts = data.counts || {};
  const ok = data.db === "ok";
  const problems = (counts.failed || 0) + (counts.duplicate_review || 0) + (counts.waiting_admin || 0);
  const mode = modeOf(data);
  const needsAdmin = ["waiting_admin", "failed", "duplicate_review"];
  const flights = data.flights || null;
  const clients = flights ? flights.reduce((a, f) => a + f.count, 0) : null;
  office.update("ace", {
    mode, alerts: problems,
    pending: events.filter((e) => needsAdmin.includes(e.step) || (!["done", "cancelled"].includes(e.step) && now - e.at < DRAFT_FRESH))
      .slice(0, 3).map((e) => aceTask(e.step, e.id)),
    fresh: freshEvents("ace", events, (e) => `${e.id}:${e.step}:${e.at}`).map((e) => aceTask(e.step, e.id)),
    board: { flights, clients, done: ok ? data.done_today : null, waiting: ok ? problems : null, history: data.history || null },
  });
  const feed = events.map((e) => ({ agent: "ace", at: e.at, text: eventText.ace(e) }));
  renderAgent("ace", mode, null, summaryOf(data), feed, DB_NOTE[data.db]);
  chatAccess("ace", data);
  return { flights, clients, done: ok ? data.done_today : null, problems: ok ? problems : null, feed };
}

function applyHunter(data) {
  const events = data.events || [];
  const today = data.today || {};
  const ok = data.db === "ok";
  let mode = modeOf(data);
  if (mode === "online" && data.paused) mode = "paused";
  const problems = (today.error || 0) + (today.manual_review || 0);
  const posted = ok ? (today.posted || 0) + (today.dryrun || 0) : null;
  office.update("hunter", {
    mode, alerts: problems,
    pending: events.filter((e) => e.state === "processing" || e.state === "received").slice(0, 2).flatMap(hunterTasks),
    fresh: freshEvents("hunter", events, (e) => `${e.id}:${e.state}`).flatMap(hunterTasks),
    board: { sources: data.sources || null, posted, pending: ok ? data.pending : null, rejected: ok ? today.rejected || 0 : null, waiting: ok ? problems : null, history: data.history || null },
  });
  const feed = events.map((e) => ({ agent: "hunter", at: e.at, text: eventText.hunter(e) }));
  const pill = mode === "online" && ok ? `● ONLAYN · ${data.dry_run ? "SINOV" : "JONLI"}` : null;
  renderAgent("hunter", mode, pill, summaryOf(data), feed, DB_NOTE[data.db]);
  chatAccess("hunter", data);
  return { posted, pending: ok ? data.pending : null, problems: ok ? problems : null, feed };
}

const banner = $("#banner");
function showBanner(message) { banner.hidden = !message; banner.textContent = message || ""; }

let request = 0;
async function poll() {
  if (demo.on) return;
  const mine = ++request;
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (response.status === 401) { location.assign("/login"); return; }
    if (!response.ok) throw new Error(response.status);
    const data = await response.json();
    if (demo.on || mine !== request) return;
    $("#logout").hidden = !data.hosted;
    const a = applyAce(data.ace, data.now);
    const h = applyHunter(data.hunter);
    const problems = a.problems == null && h.problems == null ? null : (a.problems || 0) + (h.problems || 0);
    renderKpis([
      [a.flights ? a.flights.length : null, a.flights ? "Google Sheets" : "ulanmagan"],
      [a.clients, a.flights ? "ochiq reyslarda" : "ulanmagan"],
      [a.done, a.done == null ? "ulanmagan" : data.ace.link === "ok" ? "ariza" : "mahalliy baza"],
      [h.posted, h.posted == null ? "Agent Hunter ulanmagan" : "post"],
      [h.pending, h.pending == null ? "Agent Hunter ulanmagan" : "post"],
      [problems, "admin kutayotgan / xato"],
    ]);
    renderReports(data.ace.link === "ok" ? data.ace : null, data.hunter.link === "ok" ? data.hunter : null);
    renderConnections(data, poll);
    timeline = [...a.feed, ...h.feed].sort((x, y) => y.at - x.at).slice(0, 40);
    renderTimeline();
    const linked = [data.ace, data.hunter].filter((x) => x.link === "ok").length;
    $("#subtitle").textContent = `Jonli rejim · ${linked}/2 agent haqiqiy ma'lumotga ulangan`;
    showBanner("");
  } catch {
    if (!demo.on && mine === request) {
      for (const key of ["ace", "hunter"]) { office.update(key, { mode: "offline", alerts: 0, pending: [], fresh: [], board: {} }); chat.setAccess(key, false, "Ofis serveri bilan aloqa yo'q."); }
      showBanner("Ofis serveri bilan aloqa yo'q. BOSHLASH.bat ishlayotganini tekshiring.");
    }
  }
}

/* ---------- demo: o'ylab topilgan ishlar, har joyda DEMO deb belgilanadi ---------- */
const demo = {
  on: false, timers: [], nextId: 101, feed: [],

  start() {
    this.on = true; this.nextId = 101; this.feed = [];
    for (const key of ["ace", "hunter"]) {
      office.update(key, { mode: "demo", alerts: 0, pending: [], fresh: [], board: {}, restart: true });
      chat.setAccess(key, false, "Demo rejimda suhbat o'chiq: javoblar faqat haqiqiy agentdan keladi.");
    }
    renderReports(null, null);
    renderKpis(KPIS.map(() => [null, "demo"]));
    this.render();
    this.aceRound(); this.hunterRound();
    this.timers = [setInterval(() => this.aceRound(), 55000), setInterval(() => this.hunterRound(), 34000)];
  },

  stop() {
    this.on = false;
    this.timers.forEach(clearInterval);
    seen.ace = seen.hunter = null;
    for (const key of ["ace", "hunter"]) office.update(key, { mode: "offline", alerts: 0, pending: [], fresh: [], board: {}, restart: true });
  },

  log(agent, text) {
    this.feed.unshift({ agent, at: Date.now() / 1000, text: `DEMO ${text}` });
    this.feed.length = Math.min(this.feed.length, 30);
    this.render();
  },

  queue(agent, tasks) {
    office.push(agent, tasks.map((item) => ({ ...item, onStart: () => this.on && this.log(agent, item.text) })));
  },

  aceRound() {
    const id = this.nextId++;
    this.queue("ace", ["flight", "passport_review", "input:phone", "waiting_admin", "writing", "done"].map((step) => aceTask(step, id)));
  },

  hunterRound() {
    const id = this.nextId++;
    const state = ["posted", "rejected", "posted", "manual_review"][id % 4];
    const event = { id, state, reason: "low_score", score: state === "rejected" ? 4.8 : 8.4, channel: "namuna kanal" };
    this.queue("hunter", [...hunterTasks({ ...event, state: "received" }), ...hunterTasks(event)]);
  },

  render() {
    for (const key of ["ace", "hunter"]) {
      renderAgent(key, "demo", null, "Namoyish rejimi", this.feed.filter((e) => e.agent === key), "Demo boshlanyapti…");
    }
    timeline = this.feed;
    renderTimeline();
  },
};

function setDemo(on) {
  $("#demo").setAttribute("aria-pressed", String(on));
  $("#badge").hidden = !on;
  office.setDemo(on);
  if (on) { $("#subtitle").textContent = "DEMO rejim — ko'rsatilayotgan ishlar haqiqiy emas"; showBanner(""); demo.start(); }
  else if (demo.on) { demo.stop(); poll(); }
}

$("#demo").addEventListener("click", () => setDemo(!demo.on));
renderKpis(KPIS.map(() => [null, "yuklanyapti"]));
if (new URLSearchParams(location.search).has("demo")) setDemo(true); else poll();
setInterval(poll, 3000);

function tick() {
  $("#clock").textContent = clockFormat.format(new Date());
  $("#date").textContent = `Toshkent · ${dateFormat.format(new Date())}`;
}
tick();
setInterval(tick, 1000);
window.officeReady = true;
