/* Agentlar bilan suhbat. Javoblar faqat ulangan haqiqiy agentdan keladi. */
import { AGENTS, BY_KEY, MUHTASHAM } from "./roster.js";

const KEYS = AGENTS.map((a) => a.key);
const REPORT_CHIPS = [["Holat", "holat"], ["Faoliyat", "faoliyat"], ["E'tibor", "e'tibor"]];

const CHIPS = {
  ...Object.fromEntries(MUHTASHAM.map((key) => [key, [...REPORT_CHIPS, ["Xabarlar", "xabarlar"], ...(key === "ceo" ? [["Maqsad", "maqsad"]] : [])]])),
  ace: [["Holat", "holat"], ["Reyslar", "reyslar"], ["Hisobot", "hisobot"], ["Komissiya", "komissiya"],
    ["Arizalar", "arizalar"], ["Tekshir", "tekshir"]],
  hunter: [["Holat", "/status"], ["Hisobot", "/report"], ["Oxirgi postlar", "/last 10"], ["Manbalar", "/sources"],
    ["Pauza", "/pause"], ["Davom", "/resume"], ["Sinov rejimi", "/dryrun on"], ["Jonli rejim", "/dryrun off"]],
};

/* Buyruq berish yoqilgan bo'lsa agent ostida chiqadigan tayyor buyruqlar. */
const ORDERS = {
  ceo: [["▶ Kunlik hisobot", "kunlik hisobot ber"],
    ["🗓 Nashr rejasi", "bugun nechta nashr rejalashtirilgan, qaysi soatlarda va nima uchun?"],
    ["🎯 Reja real mi?", "reja real mi, maqsadga yetamizmi? Hozirgi holatni aytib ber."]],
  content_hunter: [["▶ Manbalarni tekshir", "manbalarni hozir tekshir"]],
  creative: [["▶ Video tayyorla", "bitta video tayyorla"]],
  publishing: [["▶ Tasdiqlarni yubor", "tasdiq kutayotgan videolarni yubor"]],
  engagement: [["▶ Javob variantlari", "javobsiz izohlarga javob variantlarini tayyorla"]],
  analytics: [["▶ Ko'rsatkichni yangila", "Instagram ko'rsatkichlarini yangila"]],
  strategy: [["▶ Strategiya tuz", "yangi haftalik strategiya tuz"]],
};

const ERRORS = {
  off: "Agent ofisga ulanmagan.", denied: "Maxfiy kalit mos kelmadi.", unreachable: "Agent javob bermayapti.",
  starting: "Agent hali ishga tushyapti.", insecure: "Agent manzili https emas.", error: "Agent noto'g'ri javob qaytardi.",
  bad_request: "So'rov qabul qilinmadi (500 belgidan oshmasin).",
  busy: "Juda ko'p buyruq berildi. Birozdan keyin urinib ko'ring.",
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function stored(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || []; } catch { return []; }
}

export function createChat({ avatar, onAsk, onReply, onSelect }) {
  const panel = document.getElementById("chat");
  const tabs = AGENTS.map((agent) => {
    const tab = element("button");
    tab.type = "button";
    tab.dataset.tab = agent.key;
    tab.title = agent.name;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-label", agent.name);
    tab.append(avatar(agent.key));
    return tab;
  });
  panel.querySelector(".tabs").replaceChildren(...tabs);
  const title = panel.querySelector(".chat-title");
  const log = panel.querySelector(".messages");
  const chips = panel.querySelector(".chips");
  const note = panel.querySelector(".note");
  const form = panel.querySelector("form");
  const input = form.querySelector("textarea");
  const send = form.querySelector("button");
  const hint = panel.querySelector(".compose-hint");
  const drafts = {};
  let recall = null;
  const history = Object.fromEntries(KEYS.map((key) => [key, stored(`chat2-${key}`)]));
  const busy = Object.fromEntries(KEYS.map((key) => [key, false]));
  const access = Object.fromEntries(KEYS.map((key) => [key, { ok: false, why: "Tekshirilyapti…" }]));
  let current = "ceo";
  let orders = false;

  function save(agent) {
    history[agent] = history[agent].slice(-40);
    try { sessionStorage.setItem(`chat2-${agent}`, JSON.stringify(history[agent])); } catch { /* xotira yopiq bo'lishi mumkin */ }
  }

  function render() {
    panel.dataset.agent = current;
    panel.style.setProperty("--accent", BY_KEY[current].color);
    title.replaceChildren(element("b", "", BY_KEY[current].name), element("span", "", BY_KEY[current].role));
    for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.dataset.tab === current));
    const rows = history[current].map((message, index) => {
      const row = element("div", `message ${message.from}`);
      row.append(element("div", "text", message.text));
      if (message.confirm && index === history[current].length - 1) {
        const actions = element("div", "confirm");
        const yes = element("button", "danger", "Tasdiqlayman");
        const no = element("button", "", "Bekor");
        yes.type = no.type = "button";
        yes.disabled = busy[current] || !access[current].ok;
        yes.addEventListener("click", () => { delete message.confirm; ask(current, message.question, true); });
        no.addEventListener("click", () => { delete message.confirm; push(current, "system", "Bekor qilindi, hech narsa o'zgarmadi."); });
        actions.append(yes, no);
        row.append(actions);
      }
      return row;
    });
    if (!rows.length) rows.push(element("div", "empty", `${BY_KEY[current].name} bilan suhbat. Pastdagi tugmalardan birini bosing yoki yozing.`));
    if (busy[current]) rows.push(element("div", "message agent typing", "yozyapti…"));
    log.replaceChildren(...rows);
    log.scrollTop = log.scrollHeight;
    renderControls();
  }

  function renderControls() {
    const { ok, why } = access[current];
    const locked = !ok || busy[current];
    note.hidden = ok;
    note.textContent = why;
    input.disabled = !ok;  // javob kutilayotganda keyingi xabarni yozib turish mumkin
    send.disabled = locked;
    const commandable = orders && MUHTASHAM.includes(current);
    input.placeholder = !ok ? "Suhbat uchun agent ulangan bo'lishi kerak"
      : commandable ? `${BY_KEY[current].name}ga buyruq yoki savol…` : `${BY_KEY[current].name}ga yozing…`;
    const list = commandable ? [...(ORDERS[current] || []), ...CHIPS[current]] : CHIPS[current];
    chips.replaceChildren(...list.map(([label, text]) => {
      const button = element("button", "", label);
      button.type = "button";
      button.disabled = locked;
      button.addEventListener("click", () => ask(current, text));
      return button;
    }));
  }

  function push(agent, from, text, extra) {
    history[agent].push({ from, text, ...extra });
    save(agent);
    if (agent === current) render();
  }

  async function ask(agent, text, confirmed = false) {
    if (busy[agent] || !access[agent].ok) return;
    busy[agent] = true;
    push(agent, "user", confirmed ? `✔ Tasdiqlandi: ${text}` : text);
    onAsk(agent);
    let reply = "";
    let work = [];
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent, text, confirm: confirmed }),
      });
      if (response.status === 401) { location.assign("/login"); return; }
      const data = await response.json();
      if (!response.ok) throw new Error(ERRORS[data.error] || "Xatolik yuz berdi.");
      reply = data.reply;
      work = data.work || [];
      busy[agent] = false;
      push(agent, "agent", reply, data.needs_confirm ? { confirm: true, question: text } : undefined);
    } catch (error) {
      busy[agent] = false;
      push(agent, "system", `⚠️ ${error instanceof TypeError ? "Ofis serveri javob bermadi." : error.message}`);
    }
    onReply(agent, reply, work);
    if (agent === current && !input.disabled && matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
  }

  function autosize() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 132)}px`;
    const length = input.value.length;
    hint.textContent = length > 400 ? `${length} / 500` : "Enter — yuborish · Shift+Enter — yangi qator";
    hint.classList.toggle("warn", length > 450);
  }

  function setText(value) {
    input.value = value;
    autosize();
  }

  /* ↑ oldingi yozganlaringizni qaytaradi, ↓ keyingisiga o'tadi. */
  function sent() {
    return history[current].filter((m) => m.from === "user").map((m) => m.text.replace(/^✔ Tasdiqlandi: /, ""));
  }

  function select(agent) {
    drafts[current] = input.value;
    current = agent;
    recall = null;
    render();
    setText(drafts[agent] || "");
    if (matchMedia("(pointer: fine)").matches && !input.disabled) input.focus({ preventScroll: true });
    onSelect(agent);
  }

  for (const tab of tabs) tab.addEventListener("click", () => select(tab.dataset.tab));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || busy[current] || !access[current].ok) return;
    recall = null;
    drafts[current] = "";
    setText("");
    ask(current, text);
  });
  input.addEventListener("input", () => { recall = null; drafts[current] = input.value; autosize(); });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); return; }
    const past = sent();
    if (event.key === "ArrowUp" && past.length && (!input.value || recall !== null)) {
      event.preventDefault();
      recall = recall === null ? past.length - 1 : Math.max(0, recall - 1);
      setText(past[recall]);
    } else if (event.key === "ArrowDown" && recall !== null) {
      event.preventDefault();
      recall = recall + 1 < past.length ? recall + 1 : null;
      setText(recall === null ? drafts[current] || "" : past[recall]);
    }
  });
  render();
  autosize();

  return {
    select,
    setOrders(enabled) {
      if (orders === enabled) return;
      orders = enabled;
      render();
    },
    setAccess(agent, ok, why = "") {
      if (access[agent].ok === ok && access[agent].why === why) return;
      access[agent] = { ok, why };
      if (agent === current) render();
    },
  };
}
