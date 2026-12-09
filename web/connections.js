/* «Ulanish» bo'limi: har bir agentning haqiqiy ulanish holati va ulash qadamlari. Maxfiy kalit ko'rsatilmaydi. */
import { element } from "./reports.js";

export const LINK_TEXT = {
  ok: "Ulangan", off: "Ulanmagan", denied: "Maxfiy kalit mos emas", starting: "Ulanyapti…",
  unreachable: "Javob bermayapti", insecure: "Manzil https emas", error: "Noto'g'ri javob",
};

const FOLDER = "python ulash.py";   // «Agent Office» papkasida ishga tushiriladi

function command(text) {
  const row = element("div", "command");
  const button = element("button", "", "Nusxalash");
  button.type = "button";
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); button.textContent = "Nusxalandi ✓"; }
    catch { button.textContent = "Belgilab oling"; }
    setTimeout(() => { button.textContent = "Nusxalash"; }, 1800);
  });
  row.append(element("code", "", text), button);
  return row;
}

function steps(items) {
  const list = element("ol", "steps");
  for (const [text, code] of items) {
    const li = element("li", "", text);
    if (code) li.append(command(code));
    list.append(li);
  }
  return list;
}

function guide(key, data) {
  const server = (name) => [
    ["Yangi kod agent deploy bo'ladigan GitHub main branch'ida bo'lsin."],
    ["Kalitni nusxalang va serverda OFFICE_TOKEN o'zgaruvchisiga o'zingiz joylang (PORT = 8080 ham kerak):", `${FOLDER} nusxa ${name}`],
    ["Serverda ochiq domen yarating (port 8080)."],
    ["Domenni ofisga bog'lang (manzilni o'zingiznikiga almashtiring):", `${FOLDER} manzil ${name} https://SIZNING-MANZIL`],
    ["Ulanishni tekshiring:", `${FOLDER} holat`],
  ];
  const nodes = [];
  if (data.link === "ok" && data.polling) {
    nodes.push(element("p", "", "Agent to'liq ulangan: harakatlar, hisobotlar va suhbat haqiqiy."));
  } else if (key === "ace") {
    if (data.link === "ok") nodes.push(element("p", "", "Google Sheets haqiqiy va faqat o'qiladi. Telegram botga kelayotgan arizalarni jonli ko'rish uchun serverdagi Ace ulanishi kerak:"));
    else nodes.push(element("p", "", "BOSHLASH.bat ishga tushirilsa, jadvalni o'qish o'zi boshlanadi. Serverdagi Ace'ni ulash:"));
    nodes.push(steps(server("ace")));
  } else {
    nodes.push(element("p", "", "Agent Hunter kanalga post joylaydi, shuning uchun bu kompyuterda ikkinchi nusxasi ishga tushirilmaydi. Serverdagisini ulash:"));
    const caution = element("p", "caution", "Deploy'dan oldin: serverda /app/data volume bo'lmasa, baza o'chadi va oldingi postlar qayta joylanishi mumkin. Volume ulang va DRY_RUN = true qiling.");
    nodes.push(caution, steps(server("hunter")));
  }
  return nodes;
}

const HOSTED_NOTE = "Dashboard serverda. Ulanish sozlamalari Railway'dagi Variables bo'limida (ACE_URL, ACE_TOKEN, HUNTER_URL, HUNTER_TOKEN, MUHTASHAM_URL, MUHTASHAM_TOKEN).";

function muhtashamCard(data, hosted) {
  const card = element("article", "panel connection");
  const head = element("h3", "", "Muhtasham · 9 agent");
  const ok = data.link === "ok";
  head.append(element("span", `pill ${ok ? (data.online ? "online" : "reader") : ""}`, LINK_TEXT[data.link] || data.link));
  const facts = element("dl", "facts");
  const fact = (name, value) => facts.append(element("dt", "", name), element("dd", "", value));
  fact("Fon xizmati", ok ? (data.online ? "Ishlayapti" : "Javob bermayapti") : "—");
  fact("Umumiy to'xtatish", ok ? (data.paused ? "Yoqilgan (hamma agent to'xtagan)" : "O'chiq") : "—");
  fact("Versiya", ok && data.version ? data.version : "—");
  fact("Suhbat", !ok ? "O'chiq" : data.commands ? "Hisobot va buyruq" : "Faqat hisobot (buyruq o'chirilgan)");
  const nodes = [];
  if (ok) nodes.push(element("p", "", "Ofis sonlar va holatlarni o'qiydi: mijoz ismi, telefoni va xabar matni olinmaydi."));
  else if (hosted) nodes.push(element("p", "", HOSTED_NOTE));
  else {
    nodes.push(element("p", "", "Serverdagi Muhtashamni ulash:"), steps([
      ["Muhtashamning yangi kodi GitHub orqali serverga chiqqan bo'lsin."],
      ["Kalit yarating va manzilni yozib qo'ying (manzil /api bilan tugaydi):", `${FOLDER} muhtasham https://SIZNING-MANZIL/api`],
      ["Kalitni nusxalang va Muhtasham backend xizmatining OFFICE_TOKEN o'zgaruvchisiga o'zingiz joylang:", `${FOLDER} nusxa muhtasham`],
      ["Ulanishni tekshiring:", `${FOLDER} holat`],
    ]));
  }
  return { card, parts: [head, facts, ...nodes] };
}

let drawn = "";
export function renderConnections(status, onCheck) {
  const root = document.getElementById("connections");
  const office = status?.muhtasham || { link: "off" };
  const signature = JSON.stringify([office.link, office.online, office.paused, office.version, ["ace", "hunter"].map((key) => {
    const d = status?.[key] || {};
    return [d.link, d.polling, d.remote, d.source, d.db, Math.floor((d.uptime || 0) / 60)];
  })]);
  if (signature === drawn) return;
  drawn = signature;
  const again = () => {
    const button = element("button", "", "Qayta tekshirish");
    button.type = "button";
    button.addEventListener("click", () => { drawn = ""; onCheck(); });
    return button;
  };
  const squad = muhtashamCard(office, status?.hosted);
  squad.card.append(...squad.parts, again());
  root.replaceChildren(squad.card, ...["ace", "hunter"].map((key) => {
    const data = status?.[key] || { link: "off" };
    const card = element("article", "panel connection");
    const head = element("h3", "", key === "ace" ? "Ace" : "Agent Hunter");
    const tone = data.link === "ok" ? (data.polling ? "online" : "reader") : "";
    head.append(element("span", `pill ${tone}`, LINK_TEXT[data.link] || data.link));
    const facts = element("dl", "facts");
    const fact = (name, value) => facts.append(element("dt", "", name), element("dd", "", value));
    fact("Qayerda", data.remote ? "Server (https)" : data.link === "off" ? "—" : "Shu kompyuter");
    fact("Ma'lumot manbai", data.source === "agent" ? "Agentning o'zi" : data.db === "ok" ? "Shu kompyuterdagi baza (eski bo'lishi mumkin)" : "Yo'q");
    fact("Telegram bot", data.link === "ok" && data.polling ? "Ishlayapti" : "Bu ulanishdan ko'rinmayapti");
    fact("Suhbat", data.link === "ok" ? "Yoqilgan" : "O'chiq");
    if (data.uptime != null && data.link === "ok") fact("Ulanish davomiyligi", `${Math.floor(data.uptime / 60)} daqiqa`);
    const advice = status?.hosted && data.link !== "ok" ? [element("p", "", HOSTED_NOTE)] : guide(key, data);
    card.append(head, facts, ...advice, again());
    return card;
  }));
}
