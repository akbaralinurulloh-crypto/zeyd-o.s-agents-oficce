/* Hisobotlar bo'limi. Faqat ulangan agentning haqiqiy ma'lumoti ko'rsatiladi. */
import { BY_KEY } from "./roster.js";

const WEEK = {
  ace: [{ key: "done", label: "Jadvalga yozilgan ariza", color: "#3987e5" }],
  hunter: [
    { key: "posted", label: "Joylangan (yoki sinovda ko'rsatilgan)", color: "#3987e5" },
    { key: "rejected", label: "Rad etilgan", color: "#199e70" },
    { key: "attention", label: "Qo'lda ko'rish / xato", color: "#c98500" },
  ],
};

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const dayLabel = (day) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;
export const amount = (value) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value);

const tooltip = element("div", "tooltip");
tooltip.hidden = true;
document.body.append(tooltip);

function hover(target, text) {
  const show = (x, y) => {
    tooltip.textContent = text;
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(x + 12, innerWidth - tooltip.offsetWidth - 8)}px`;
    tooltip.style.top = `${Math.max(y - tooltip.offsetHeight - 10, 8)}px`;
  };
  target.tabIndex = 0;
  target.setAttribute("aria-label", text);
  target.addEventListener("pointermove", (event) => show(event.clientX, event.clientY));
  target.addEventListener("pointerleave", () => { tooltip.hidden = true; });
  target.addEventListener("focus", () => { const r = target.getBoundingClientRect(); show(r.x, r.y); });
  target.addEventListener("blur", () => { tooltip.hidden = true; });
}

function table(head, rows) {
  const node = element("table");
  const top = element("tr");
  for (const cell of head) top.append(element("th", "", cell));
  node.append(top);
  for (const row of rows) {
    const line = element("tr");
    for (const cell of row) {
      const td = element("td");
      td.append(cell instanceof Node ? cell : String(cell));
      line.append(td);
    }
    node.append(line);
  }
  const wrap = element("div", "table");
  wrap.append(node);
  return wrap;
}

function week(agent, history) {
  const series = WEEK[agent];
  const total = (row) => series.reduce((sum, s) => sum + (row[s.key] || 0), 0);
  const max = Math.max(1, ...history.map(total));
  const nodes = [];
  if (series.length > 1) {
    const legend = element("div", "legend");
    for (const s of series) {
      const item = element("span");
      const mark = element("i");
      mark.style.background = s.color;
      item.append(mark, s.label);
      legend.append(item);
    }
    nodes.push(legend);
  }
  const plot = element("div", "plot");
  for (const row of history) {
    const column = element("div", "column");
    const stack = element("div", "stack");
    stack.append(element("b", "", String(total(row))));
    for (const s of [...series].reverse()) {
      if (!row[s.key]) continue;
      const bar = element("div", "bar");
      bar.style.background = s.color;
      bar.style.height = `${row[s.key] / max * 108}px`;
      stack.append(bar);
    }
    hover(column, `${dayLabel(row.day)} · ${series.map((s) => `${s.label}: ${row[s.key] || 0}`).join(" · ")}`);
    column.append(stack, element("span", "day", dayLabel(row.day)));
    plot.append(column);
  }
  const details = element("details");
  details.append(element("summary", "", "Jadval ko'rinishi"),
    table(["Kun", ...series.map((s) => s.label)], history.map((row) => [dayLabel(row.day), ...series.map((s) => row[s.key] || 0)])));
  nodes.push(plot, details);
  return nodes;
}

/* Bitta o'lchovli reyting: nom, chiziq, son. */
function ranking(items, unit) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return items.map((item) => {
    const row = element("div", "rank");
    const track = element("div", "track");
    const fill = element("i");
    fill.style.width = `${item.count / max * 100}%`;
    track.append(fill);
    row.append(element("span", "", item.name), track, element("b", "", amount(item.count)));
    hover(row, `${item.name}: ${amount(item.count)} ${unit}`);
    return row;
  });
}

function figures(items) {
  const box = element("div", "figures");
  for (const [name, value] of items) {
    const figure = element("div", "figure");
    figure.append(element("span", "", name), element("strong", "", value));
    box.append(figure);
  }
  return box;
}

const empty = (text) => element("p", "empty", text);
const drawn = {};

function put(id, data, build) {
  const signature = JSON.stringify(data ?? null);
  if (drawn[id] === signature) return;   // o'zgarmagan bo'lsa qayta chizilmaydi (ochilgan jadval yopilib qolmasin)
  drawn[id] = signature;
  const body = document.querySelector(`#${id} .body`);
  const open = body.querySelector("details")?.open;
  body.replaceChildren(...build());
  if (open) body.querySelector("details")?.setAttribute("open", "");
}

/* Muhtashamning har bir agenti: holati, ko'rsatkichlari va sizdan kutilayotgan narsalar. */
function squad(agents) {
  const grid = element("div", "squad");
  for (const agent of agents) {
    const spec = BY_KEY[agent.key];
    const card = element("div", "member");
    card.style.setProperty("--accent", spec.color);
    const head = element("h4", "", `${spec.icon} ${spec.name}`);
    head.append(element("span", `pill ${agent.enabled ? "online" : "paused"}`, agent.enabled ? "Yoqilgan" : "To'xtatilgan"));
    const numbers = element("dl", "facts");
    for (const [name, value] of agent.figures || []) numbers.append(element("dt", "", name), element("dd", "", value == null ? "—" : Number.isInteger(value) ? amount(value) : String(value)));
    card.append(head, numbers);
    if (!agent.enabled && agent.reason) card.append(element("p", "", agent.reason));
    for (const note of agent.notes || []) card.append(element("p", "caution", note));
    grid.append(card);
  }
  return grid;
}

export function renderReports(ace, hunter, muhtasham) {
  put("r-muhtasham", muhtasham?.agents, () => muhtasham?.agents?.length
    ? [squad(muhtasham.agents)]
    : [empty("Muhtasham ulanganda shu yerda 9 agentning haqiqiy ko'rsatkichlari chiqadi.")]);

  const needAce = "Ace ulanganda shu yerda Google Sheets'dagi haqiqiy ma'lumot chiqadi.";
  const needHunter = "Agent Hunter ulanganda shu yerda uning haqiqiy ma'lumoti chiqadi.";

  put("r-money", [ace?.stats, ace?.flights_error], () => {
    if (ace?.flights_error) return [empty(`⚠️ ${ace.flights_error}`)];
    const s = ace?.stats;
    if (!s) return [empty(ace ? "Jadval o'qilyapti yoki sarlavhalarida muammo bor (Suhbatda «tekshir» deb yozing)." : needAce)];
    return [figures([["Jami mijozlar", amount(s.clients)], [`To'langan (${s.currency})`, amount(s.paid)],
      [`Qolgan qarz (${s.currency})`, amount(s.debt)], ["Ochiq reyslar", amount(ace.flights?.length || 0)]])];
  });
  put("r-ace-week", ace?.history, () => ace?.history ? week("ace", ace.history) : [empty(needAce)]);
  put("r-kinds", ace?.stats?.sources, () => ace?.stats?.sources?.length ? ranking(ace.stats.sources, "mijoz") : [empty(ace ? "Ma'lumot yo'q." : needAce)]);
  put("r-flights", ace?.flights, () => {
    if (!ace?.flights) return [empty(needAce)];
    if (!ace.flights.length) return [empty("Hozir ochiq reys yo'q.")];
    const max = Math.max(1, ...ace.flights.map((f) => f.count));
    return [table(["Sana", "Yo'nalish", "Aviakompaniya", "Yozilgan mijozlar"], ace.flights.map((f) => {
      const cell = element("span");
      const track = element("span", "track");
      const fill = element("i");
      fill.style.width = `${f.count / max * 100}%`;
      track.append(fill);
      cell.append(track, f.full ? `${f.count} · joy qolmagan` : String(f.count));
      return [f.date, f.route, f.airline || "—", cell];
    }))];
  });

  const today = hunter?.today;
  put("r-today", today ? [today, hunter.pending, hunter.dry_run, hunter.paused] : null, () => {
    if (!today) return [empty(needHunter)];
    return [figures([["Joylandi", amount((today.posted || 0) + (today.dryrun || 0))], ["Rad etildi", amount(today.rejected || 0)],
      ["Qo'lda ko'rish / xato", amount((today.manual_review || 0) + (today.error || 0))], ["Navbatda", amount(hunter.pending || 0)],
      ["Rejim", hunter.paused ? "Pauza" : hunter.dry_run ? "Sinov" : "Jonli"]])];
  });
  put("r-hunter-week", hunter?.history, () => hunter?.history ? week("hunter", hunter.history) : [empty(needHunter)]);
  put("r-reasons", hunter?.reasons, () => hunter?.reasons?.length ? ranking(hunter.reasons, "post") : [empty(hunter ? "Oxirgi 7 kunda rad etilgan post yo'q." : needHunter)]);
  put("r-sources", [hunter?.sources, hunter?.target], () => {
    if (!hunter?.sources) return [empty(needHunter)];
    const list = element("ul", "sources");
    for (const source of hunter.sources) list.append(element("li", "", source));
    return [element("p", "", `Maqsad kanal: ${hunter.target}`), list];
  });
}
