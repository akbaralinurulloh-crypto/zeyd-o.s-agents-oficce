/* Dashboard: serverdan haqiqiy holatni oladi va bo'limlarga tarqatadi; 3D ofis va suhbatni bog'laydi. */
import { createOffice } from "./office3d.js";
import { portraits } from "./characters3d.js";
import { aceTask, hunterTasks, muhtashamEvent, muhtashamPending, messageTask, orderTasks } from "./tasks.js";
import { createChat } from "./chat.js";
import { makeMovable } from "./dock.js";
import { renderReports, element } from "./reports.js";
import { renderConnections, LINK_TEXT } from "./connections.js";
import { AGENTS, BY_KEY, MUHTASHAM, ROOMS, TEAMS } from "./roster.js";

const $ = (selector) => document.querySelector(selector);
const KEYS = AGENTS.map((a) => a.key);
const zoned = (options) => new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", ...options });
const clockFormat = zoned({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayFormat = zoned({ day: "2-digit", month: "2-digit" });
const dateFormat = zoned({ day: "2-digit", month: "2-digit", year: "numeric" });
const shortFormat = zoned({ hour: "2-digit", minute: "2-digit" });

function formatTime(seconds) {
  if (!seconds) return "—";
  const date = new Date(seconds * 1000);
  const today = dayFormat.format(date) === dayFormat.format(new Date());
  return today ? shortFormat.format(date) : `${dayFormat.format(date)} ${shortFormat.format(date)}`;
}

/* Ace va Agent Hunter rasmi tayyor; qolganlarning surati 3D modelidan olinadi. */
const faces = portraits(AGENTS.filter((a) => !a.image));
function avatar(key) {
  const spec = BY_KEY[key];
  const source = spec.image || faces[key];
  if (!source) return element("span", "avatar emoji", spec.icon);
  const image = element("img", "avatar");
  image.src = source;
  image.alt = "";
  return image;
}

/* ---------- bo'limlarni ro'yxatdan chizish ---------- */
const cards = {};
const teamLinks = {};

function pick(key) {
  location.hash = "ofis";
  chat.select(key);
  office.focus(key);
}

function buildRoster() {
  const groups = [["Muhtasham · Instagram", MUHTASHAM], ["Telegram xizmatlari", KEYS.filter((k) => !MUHTASHAM.includes(k))]];
  $(".team").replaceChildren(...groups.flatMap(([name, keys]) => [element("p", "", name), ...keys.map((key) => {
    const button = element("button");
    button.type = "button";
    button.dataset.team = key;
    button.append(avatar(key), element("b", "", BY_KEY[key].name), element("i"));
    button.addEventListener("click", () => pick(key));
    teamLinks[key] = button;
    return button;
  })]));

  $(".crew").replaceChildren(...ROOMS.map((room) => {
    const section = element("section", "dept");
    section.style.setProperty("--accent", room.color);
    section.append(element("h2", "", room.name), ...AGENTS.filter((a) => a.room === room.id).map((agent) => {
      const card = element("article", "agent");
      card.style.setProperty("--accent", agent.color);
      const head = element("button", "card");
      head.type = "button";
      head.title = `${agent.name} bilan suhbat`;
      const who = element("div", "who");
      who.append(element("h3", "", agent.name), element("p", "", agent.role));
      head.append(avatar(agent.key), who, element("span", "pill", "…"));
      head.addEventListener("click", () => { pick(agent.key); $("#stage").scrollIntoView({ behavior: "smooth", block: "nearest" }); });
      const now = element("div", "now");
      now.append(element("b", "", "Hozir"), element("span", "", "…"));
      card.append(head, now, element("div", "stats"), element("ul", "feed"));
      cards[agent.key] = card;
      return card;
    }));
    return section;
  }));

  const cameras = [["all", "Umumiy"], ...[...ROOMS].sort((a, b) => (b.id === "boss") - (a.id === "boss")).map((r) => [r.id, r.short]), ["follow", "Kuzatish"]];
  $(".cameras").prepend(...cameras.map(([name, label]) => {
    const button = element("button", "", label);
    button.type = "button";
    button.dataset.camera = name;
    button.setAttribute("aria-pressed", String(name === "boss"));
    button.addEventListener("click", () => office.camera(name));
    return button;
  }));
}

/* ---------- 3D ofis va suhbat ---------- */
let chat;
let dock;
const office = createOffice($("#stage"), {
  onSelect: (key) => { chat.select(key); dock?.reveal(); },
  onTask: (key, text) => { if (cards[key]) cards[key].querySelector(".now span").textContent = text; },
});

chat = createChat({
  avatar,
  onAsk: (key) => office.talk(key, "ask"),
  onReply: (key, reply, work = []) => {
    dock?.reveal();
    if (!reply) { office.release(key); return; }
    const names = Object.fromEntries(AGENTS.map((a) => [a.key, a.name]));
    for (const [agent, job] of orderTasks(key, work, names)) office.assign(agent, [job]);
    const first = reply.split("\n").find((line) => line.trim()) || reply;
    office.talk(key, "reply", first.length > 90 ? `${first.slice(0, 88)}…` : first);
    poll();
  },
  onSelect: (key) => office.select(key),
});
buildRoster();
dock = makeMovable($("#chat"), $(".workspace"));

office.onCamera((name, followed) => {
  for (const button of document.querySelectorAll("[data-camera]")) button.setAttribute("aria-pressed", String(button.dataset.camera === name));
  $('[data-camera="follow"]').textContent = name === "follow" ? `Kuzatish: ${BY_KEY[followed].name} ⇄` : "Kuzatish";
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
  ["ace", "Ochiq reyslar"], ["ace", "Reyslardagi mijozlar"], ["ace", "Bugun jadvalga yozildi"], ["hunter", "Telegramga bugun joylandi"],
  ["publishing", "Nashr tasdig'i kutyapti"], ["engagement", "Javobsiz izohlar"], ["sales", "Ochiq lidlar"], ["all", "E'tibor talab qiladi"],
];
function renderKpis(values) {
  $("#kpis").replaceChildren(...KPIS.map(([key, name], i) => {
    const [value, note] = values[i];
    const tile = element("div", `kpi${key === "all" && value > 0 ? " alert" : ""}`);
    if (BY_KEY[key]) tile.style.setProperty("--accent", BY_KEY[key].color);
    tile.append(element("span", "", name), element("strong", "", value == null ? "—" : String(value)), element("small", "", note));
    return tile;
  }));
}

const PILLS = {
  online: ["● ONLAYN", "online"], reader: ["◐ MA'LUMOT ULANGAN", "reader"], offline: ["○ ULANMAGAN", ""],
  paused: ["⏸ TO'XTATILGAN", "paused"],
};

function renderAgent(key, mode, pillText, summary, feed, emptyText, stats = []) {
  const card = cards[key];
  const pill = card.querySelector(".pill");
  pill.textContent = pillText || PILLS[mode][0];
  pill.className = `pill ${PILLS[mode][1]}`;
  const team = teamLinks[key];
  team.querySelector("i").className = PILLS[mode][1];
  team.title = `${BY_KEY[key].name}: ${summary}`;
  card.querySelector(".stats").replaceChildren(...stats.map(([name, value]) => {
    const item = element("span");
    item.append(element("b", "", value == null ? "—" : String(value)), ` ${name}`);
    return item;
  }));
  const rows = feed.slice(0, 5).map(({ at, text }) => {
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
  const items = timeline.filter((e) => filter === "all" || BY_KEY[e.agent].team === filter).slice(0, 60);
  const signature = JSON.stringify([filter, items]);
  if (signature === timelineDrawn) return;
  timelineDrawn = signature;
  const rows = items.map((e) => {
    const li = element("li");
    const tag = element("span", "tag", BY_KEY[e.agent].name.toUpperCase());
    tag.style.color = BY_KEY[e.agent].color;
    li.append(element("time", "", formatTime(e.at)), tag, element("span", "", e.text));
    return li;
  });
  $("#timeline").replaceChildren(...(rows.length ? rows : [element("li", "empty", "Hali hodisa yo'q.")]));
}
$(".filters").replaceChildren(...[["all", "Hammasi"], ...Object.entries(TEAMS)].map(([value, label]) => {
  const button = element("button", "", label);
  button.type = "button";
  button.setAttribute("aria-pressed", String(value === filter));
  button.addEventListener("click", () => {
    filter = value;
    for (const other of document.querySelectorAll(".filters button")) other.setAttribute("aria-pressed", String(other === button));
    renderTimeline();
  });
  return button;
}));

/* ---------- jonli ma'lumot ---------- */
const seen = {};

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

function chatAccess(key, link) {
  const why = link === "ok" ? "" : `${LINK_TEXT[link] || link}. Ulash qadamlari «Ulanish» bo'limida.`;
  chat.setAccess(key, link === "ok", why);
}

function applyAce(data, now) {
  const events = data.events || [];
  const counts = data.counts || {};
  const ok = data.db === "ok";
  const problems = (counts.failed || 0) + (counts.duplicate_review || 0) + (counts.waiting_admin || 0);
  const mode = modeOf(data);
  const needsAdmin = ["waiting_admin", "failed", "duplicate_review"];
  const flights = data.flights || null;
  const clients = flights ? flights.reduce((a, f) => a + f.count, 0) : null;
  const done = ok ? data.done_today : null;
  office.update("ace", {
    mode, alerts: problems,
    pending: events.filter((e) => needsAdmin.includes(e.step) || (!["done", "cancelled"].includes(e.step) && now - e.at < DRAFT_FRESH))
      .slice(0, 3).map((e) => aceTask(e.step, e.id)),
    fresh: freshEvents("ace", events, (e) => `${e.id}:${e.step}:${e.at}`).map((e) => aceTask(e.step, e.id)),
    board: { flights },
  });
  const feed = events.map((e) => ({ agent: "ace", at: e.at, text: aceTask(e.step, e.id).text }));
  renderAgent("ace", mode, null, summaryOf(data), feed, DB_NOTE[data.db],
    [["ochiq reys", flights ? flights.length : null], ["bugun ariza", done], ["e'tibor", ok ? problems : null]]);
  chatAccess("ace", data.link);
  return { flights, clients, done, problems: ok ? problems : null, feed };
}

function applyHunter(data) {
  const events = data.events || [];
  const today = data.today || {};
  const ok = data.db === "ok";
  let mode = modeOf(data);
  if (mode === "online" && data.paused) mode = "paused";
  const problems = (today.error || 0) + (today.manual_review || 0);
  const posted = ok ? (today.posted || 0) + (today.dryrun || 0) : null;
  const pending = ok ? data.pending : null;
  office.update("hunter", {
    mode, alerts: problems,
    pending: events.filter((e) => e.state === "processing" || e.state === "received").slice(0, 2).flatMap(hunterTasks),
    fresh: freshEvents("hunter", events, (e) => `${e.id}:${e.state}`).flatMap(hunterTasks),
    board: { sources: data.sources || null, posted, pending, rejected: ok ? today.rejected || 0 : null },
  });
  const feed = events.map((e) => ({ agent: "hunter", at: e.at, text: hunterTasks(e).at(-1).text }));
  const pill = mode === "online" && ok ? `● ONLAYN · ${data.dry_run ? "SINOV" : "JONLI"}` : null;
  renderAgent("hunter", mode, pill, summaryOf(data), feed, DB_NOTE[data.db],
    [["bugun joylandi", posted], ["navbatda", pending], ["e'tibor", ok ? problems : null]]);
  chatAccess("hunter", data.link);
  return { posted, problems: ok ? problems : null, feed };
}

const figureOf = (agent, label) => agent?.figures?.find(([name]) => name === label)?.[1] ?? null;

const DAY = 24 * 3600;
const receiver = (m) => (m.from === "owner" ? "Sizdan" : m.to === "owner" ? "Sizga" : BY_KEY[m.to] ? `${BY_KEY[m.to].name} uchun` : "Jamoaga");
/* Xabarni kim "o'ynaydi": yuboruvchi agent, egasidan kelsa qabul qiluvchi. */
const speaker = (m) => (MUHTASHAM.includes(m.from) ? m.from : MUHTASHAM.includes(m.to) ? m.to : "ceo");

const amount = (value) => (value == null ? "—" : Number(value).toLocaleString("ru-RU"));
let goalDrawn = "";
function renderGoal(goal) {
  const signature = JSON.stringify(goal || null);
  if (signature === goalDrawn) return;
  goalDrawn = signature;
  const box = $("#goal");
  const f = goal?.followers;
  box.hidden = !f || f.current == null;
  if (box.hidden) return;
  const share = Math.min(100, f.current / f.target * 100);
  const head = element("div", "goal-head");
  head.append(element("span", "", `🎯 Maqsad: ${f.deadline} gacha ${amount(f.target)} obunachi`),
    element("strong", "", `${amount(f.current)} · ${share.toFixed(0)}%`));
  const bar = element("div", "goal-bar");
  const fill = element("i");
  fill.style.width = `${share}%`;
  bar.append(fill);
  const facts = [`kerak: kuniga +${amount(f.needed_per_day)}`,
    f.growth_per_day == null ? "hozirgi sur'at: ma'lumot yetarli emas" : `hozirgi sur'at: kuniga ${f.growth_per_day > 0 ? "+" : ""}${f.growth_per_day}`,
    f.today_gain == null ? null : `bugun: ${f.today_gain > 0 ? "+" : ""}${f.today_gain}`,
    `${f.days_left} kun qoldi`,
    goal.views ? `ko'rishlar: ${amount(goal.views.total)} / ${amount(goal.views.target)}` : null];
  box.replaceChildren(head, bar, element("small", "", facts.filter(Boolean).join(" · ")));
}

function applyMuhtasham(block, now) {
  const linked = block.link === "ok";
  const messages = linked ? block.messages || [] : [];
  const news = freshEvents("messages", messages, (m) => m.id);
  const byKey = Object.fromEntries((linked ? block.agents : []).map((a) => [a.key, a]));
  const feed = [];
  for (const key of MUHTASHAM) {
    const data = byKey[key];
    const events = data?.events || [];
    let mode = "offline";
    if (data) mode = !data.enabled ? "paused" : block.online ? "online" : "reader";
    const mine = messages.filter((m) => speaker(m) === key);
    const own = [...events.map((e) => ({ agent: key, at: e.at, text: e.text })),
      ...mine.map((m) => ({ agent: key, at: m.at, text: `${receiver(m)}: ${m.text}` }))].sort((x, y) => (y.at || 0) - (x.at || 0));
    const talk = (m) => messageTask(key, m, BY_KEY[m.to]?.name);
    office.update(key, {
      mode, alerts: data?.alerts || 0,
      pending: data ? [...muhtashamPending(key, data), ...mine.filter((m) => m.open && now - m.at < DAY).slice(0, 2).map(talk)] : [],
      fresh: data ? [...news.filter((m) => speaker(m) === key).map(talk),
        ...freshEvents(key, events, (e) => e.id).flatMap((e) => muhtashamEvent(key, e))] : [],
      board: data ? { figures: data.figures, line: data.notes?.[0] || events[0]?.text, goal: key === "ceo" ? block.goal : undefined } : {},
    });
    const summary = !data ? LINK_TEXT[block.link] || block.link : data.enabled ? "Yoqilgan" : data.reason || "To'xtatilgan";
    const pill = mode === "reader" ? "◐ FON XIZMATI JIM" : null;
    renderAgent(key, mode, pill, summary, own, data ? "Hali ish yozuvi yo'q" : "Muhtasham ulanmagan", data?.figures || []);
    chatAccess(key, block.link);
    feed.push(...own);
  }
  const others = MUHTASHAM.filter((k) => k !== "ceo").reduce((sum, k) => sum + (byKey[k]?.alerts || 0), 0);
  return {
    linked,
    approvals: figureOf(byKey.publishing, "Tasdiq kutyapti"),
    unanswered: figureOf(byKey.engagement, "Javobsiz"),
    leads: figureOf(byKey.sales, "Ochiq lidlar"),
    problems: linked ? Math.max(byKey.ceo?.alerts || 0, others) : null,
    feed,
  };
}

const banner = $("#banner");
function showBanner(message) { banner.hidden = !message; banner.textContent = message || ""; }

let request = 0;
/* Server yangilansa, ochiq turgan ilova ham yangilanadi (o'rnatilgan ilova oynasi kunlab qayta yuklanmay turishi mumkin). */
let firstBuild = null;
function updateApp(build) {
  if (firstBuild === null) { firstBuild = build; return; }
  if (build === firstBuild || $("#update")) return;
  const bar = document.createElement("div");
  bar.id = "update";
  bar.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = "Yangi versiya chiqdi.";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Yangilash";
  button.addEventListener("click", () => location.reload());
  bar.append(text, button);
  document.body.append(bar);
  if (!$("#chat textarea").value) setTimeout(() => location.reload(), 2500);  // yozilayotgan matn yo'q bo'lsa o'zi yangilanadi
}

async function poll() {
  const mine = ++request;
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (response.status === 401) { location.assign("/login"); return; }
    if (!response.ok) throw new Error(response.status);
    const data = await response.json();
    if (mine !== request) return;
    if (data.build) updateApp(data.build);
    $("#logout").hidden = !data.hosted;
    const block = data.muhtasham || { link: "off", agents: [] };   // eski server javobi
    const a = applyAce(data.ace, data.now);
    const h = applyHunter(data.hunter);
    const m = applyMuhtasham(block, data.now);
    renderGoal(m.linked ? block.goal : null);
    chat.setOrders(m.linked && block.commands === true);
    const known = [a.problems, h.problems, m.problems].filter((x) => x != null);
    const from = (value, empty = "ulanmagan", filled = "Muhtasham") => [value, value == null ? empty : filled];
    renderKpis([
      from(a.flights ? a.flights.length : null, "ulanmagan", "Google Sheets"),
      from(a.clients, "ulanmagan", "ochiq reyslarda"),
      from(a.done, "ulanmagan", data.ace.link === "ok" ? "ariza" : "mahalliy baza"),
      from(h.posted, "Agent Hunter ulanmagan", "post"),
      from(m.approvals), from(m.unanswered), from(m.leads),
      from(known.length ? known.reduce((x, y) => x + y, 0) : null, "ulanmagan", "tasdiq / admin / xato"),
    ]);
    renderReports(data.ace.link === "ok" ? data.ace : null, data.hunter.link === "ok" ? data.hunter : null, m.linked ? block : null);
    renderConnections(data, poll);
    timeline = [...a.feed, ...h.feed, ...m.feed].sort((x, y) => (y.at || 0) - (x.at || 0));
    renderTimeline();
    const linked = [data.ace, data.hunter].filter((x) => x.link === "ok").length + (m.linked ? MUHTASHAM.length : 0);
    $("#subtitle").textContent = `Jonli rejim · ${linked}/${AGENTS.length} agent haqiqiy ma'lumotga ulangan`;
    showBanner("");
  } catch {
    if (mine === request) {
      for (const key of KEYS) {
        office.update(key, { mode: "offline", alerts: 0, pending: [], fresh: [], board: {} });
        chat.setAccess(key, false, "Ofis serveri bilan aloqa yo'q.");
      }
      showBanner("Ofis serveri bilan aloqa yo'q. BOSHLASH.bat ishlayotganini tekshiring.");
    }
  }
}

renderKpis(KPIS.map(() => [null, "yuklanyapti"]));
poll();
setInterval(poll, 3000);

function tick() {
  $("#clock").textContent = clockFormat.format(new Date());
  $("#date").textContent = `Toshkent · ${dateFormat.format(new Date())}`;
}
tick();
setInterval(tick, 1000);
window.officeReady = true;
