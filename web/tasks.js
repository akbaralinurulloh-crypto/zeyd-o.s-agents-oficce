/* Agent holatini qahramon ishlariga aylantirish. */
export const task = (station, pose, text, seconds, prop) => ({ station, pose, text, seconds, prop });

/* ---------- Ace: ariza bosqichi -> ish ---------- */
const PASSPORT_INPUTS = ["input:first_name", "input:last_name", "input:birth_date", "input:passport_no"];

export function aceTask(step, id) {
  const n = `#${id}`;
  if (step === "flight") return task("flights", "point", `${n}: mijoz reys tanlayapti`, 6);
  if (step === "passport_photo") return task("scanner", "scan", `${n}: pasport rasmi kutilyapti`, 6, "passport");
  if (step === "passport_review" || PASSPORT_INPUTS.includes(step)) return task("scanner", "scan", `${n}: pasport tekshirilyapti`, 7, "passport");
  if (step === "waiting_admin") return task("admin", "point", `${n}: admin narx kiritishi kutilyapti`, 7);
  if (step === "confirm") return task("desk", "idle", `${n}: mijoz tasdig'i kutilyapti`, 6, "phone");
  if (step === "writing") return task("sheets", "carry", `${n}: Google Sheets'ga yozilyapti`, 7, "sheet");
  if (step === "done") return task("sheets", "cheer", `${n}: ariza jadvalga yozildi ✅`, 6, "sheet");
  if (step === "cancelled") return task("desk", "idle", `${n}: ariza bekor qilindi`, 4);
  if (step === "failed") return task("admin", "alert", `${n}: jadvalga yozilmadi ⚠️`, 7);
  if (step === "duplicate_review") return task("admin", "alert", `${n}: takroriy ariza, admin ko'rsin ⚠️`, 7);
  return task("desk", "type", `${n}: mijoz ma'lumoti to'ldirilyapti`, 7);
}

/* ---------- Agent Hunter: post holati -> ishlar ketma-ketligi ---------- */
function reasonText(reason) {
  if (!reason) return "sabab ko'rsatilmagan";
  const known = { low_score: "past ball", duplicate: "dublikat", no_media: "rasm/video yo'q", llm_error: "AI javob bermadi" };
  if (known[reason]) return known[reason];
  if (/phone|number/.test(reason)) return "telefon raqami";
  if (/ad|brand|overlay/.test(reason)) return "reklama";
  return reason;
}

export function hunterTasks(e) {
  const n = `#${e.id}`;
  const from = e.channel ? ` (${e.channel})` : "";
  const score = e.score == null ? "" : ` — ball ${Number(e.score).toFixed(1)}`;
  const found = task("radar", "point", `${n}: yangi post topdim${from}`, 4);
  const judge = task("ai", "point", `${n}: AI postni baholayapti${score}`, 5, "holo");
  const clean = task("desk", "type", `${n}: reklama va raqamlarni tozalayapman`, 5);
  switch (e.state) {
    case "received": return [found];
    case "processing": return [judge];
    case "posted": return [judge, clean, task("publish", "cheer", `${n}: kanalga joyladim ✅`, 5, "phone")];
    case "dryrun": return [judge, clean, task("publish", "point", `${n}: sinov rejimi, adminga ko'rsatdim 🧪`, 5, "holo")];
    case "rejected": return [judge, task("trash", "carry", `${n}: rad etdim — ${reasonText(e.reason)}`, 5, "holo")];
    case "manual_review": return [task("desk", "alert", `${n}: qo'lda ko'rib chiqish kerak 🔎`, 6)];
    default: return [task("ai", "alert", `${n}: xatolik — ${reasonText(e.reason)} ⚠️`, 6)];
  }
}

/* ---------- Muhtasham: 9 agent ---------- */
const WORK = {
  ceo: ["point", "holo"], content_hunter: ["scan", "phone"], video_analyst: ["point", "holo"],
  creative: ["point", "holo"], publishing: ["point", "phone"], engagement: ["point", "phone"],
  sales: ["carry", "sheet"], analytics: ["point", "holo"], strategy: ["think", "holo"],
};

export function muhtashamEvent(key, e) {
  const [pose, prop] = WORK[key];
  return [task("desk", "type", e.text, 5), task("tool", pose, e.text, 5, prop)];
}

/* Agentlar daftaridagi haqiqiy xabar: yuboruvchi qabul qiluvchining stoliga borib aytadi. */
/* Egasining buyrug'i: aytilgan agent mas'ul hamkasbiga boradi, mas'ul agent stolida bajaradi. */
export function orderTasks(told, work, names) {
  return work.flatMap((item) => {
    const doing = task("desk", item.ok ? "type" : "alert", `Buyrug'ingiz: ${item.text}`, 12);
    const own = [[item.agent, doing]];
    return item.agent === told ? own
      : [[told, task(`visit_${item.agent}`, "talk", `${names[item.agent]}: egasidan topshiriq bor`, 6)], ...own];
  });
}

export function messageTask(key, message, toName) {
  if (message.from === "owner") return task("desk", "idle", `Sizdan: ${message.text}`, 7, "phone");
  if (message.to === "owner") return task("chat", "talk", `Sizga: ${message.text}`, 8);
  if (message.to === "all" || message.to === key || !toName) return task("board", "point", `Jamoaga: ${message.text}`, 7);
  return task(`visit_${message.to}`, "talk", `${toName}: ${message.text}`, 8);
}

/* Hozir ham davom etayotgan ish va sizdan kutilayotgan narsa. */
export function muhtashamPending(key, data) {
  const [pose, prop] = WORK[key];
  const list = [];
  if (data.busy) list.push(task("tool", pose, data.busy, 8, prop));
  if (data.alerts > 0) list.push(task("board", "alert", data.notes?.[0] || `${data.alerts} ta narsa e'tibor kutyapti`, 7));
  return list;
}

/* ---------- bo'sh vaqtdagi harakatlar ---------- */
const coffee = () => task("coffee", "idle", "Bir piyola choy ☕", 4, "phone");
const routine = (key, board, desk, tool, mate) => [
  task("desk", "type", desk, 6),
  task("board", "point", board, 5),
  task("tool", WORK[key][0], tool, 5, WORK[key][1]),
  task("mate", "talk", mate, 5),
  task("desk", "type", desk, 5),
  coffee(),
];

export const IDLE = {
  ace: [
    task("desk", "type", "Yangi mijozni kutyapman", 6),
    task("flights", "point", "Reyslar ro'yxatini kuzatyapman", 5),
    task("scanner", "scan", "Pasport skaneri tayyor", 4, "passport"),
    task("mate", "talk", "Hamkasbim bilan gaplashyapman", 4),
    coffee(),
    task("sheets", "carry", "Jadval tomonda navbatchiman", 4, "sheet"),
    task("middle", "cheer", "Xizmatga tayyorman 👋", 3),
  ],
  hunter: [
    task("radar", "point", "Manba kanallarni kuzatyapman", 6),
    task("ai", "point", "AI tahlil tayyor turibdi", 4, "holo"),
    task("desk", "type", "Navbatni tekshiryapman", 6),
    task("mate", "talk", "Hamkasbim bilan gaplashyapman", 4),
    coffee(),
    task("publish", "point", "Nashr antennasini kuzatyapman", 4, "holo"),
    task("middle", "cheer", "Izlanish davom etyapti 🎯", 3),
  ],
  ceo: [
    task("desk", "type", "Jamoa ishini kuzatyapman", 6),
    task("tour_content", "idle", "Kontent bo'limiga qarab o'tyapman", 4, "phone"),
    task("tour_studio", "idle", "Ijod bo'limidan xabar olyapman", 4, "phone"),
    task("board", "point", "Umumiy holatni ko'ryapman", 5),
    task("meet", "idle", "Yig'ilish stolida kutyapman", 5),
    task("tour_sales", "idle", "Savdo bo'limiga qarab o'tyapman", 4, "phone"),
    task("tour_insight", "idle", "Tahlil bo'limidan xabar olyapman", 4, "phone"),
    coffee(),
  ],
  content_hunter: routine("content_hunter", "Manbalar ro'yxatiga qarayapman", "Yangi kontentni kutyapman", "Lenta javonini tartiblayapman", "Tahlilchi bilan gaplashyapman"),
  video_analyst: routine("video_analyst", "Tahlil ko'rsatkichlariga qarayapman", "Yangi videoni kutyapman", "Tahlil serveri tayyor", "Kontent ovchisi bilan gaplashyapman"),
  creative: routine("creative", "Loyihalar taxtasiga qarayapman", "Yangi g'oya ustida o'ylayapman", "Kamera va yorug'likni sozlayapman", "Nashr agenti bilan gaplashyapman"),
  publishing: routine("publishing", "Nashr navbatiga qarayapman", "Tasdiqlangan postni kutyapman", "Uchirish maydonchasi tayyor", "Ijodkor bilan gaplashyapman"),
  engagement: routine("engagement", "Izohlar taxtasiga qarayapman", "Yangi izohni kutyapman", "Xabarlar burchagida navbatchiman", "Sotuv agenti bilan gaplashyapman"),
  sales: routine("sales", "Lidlar taxtasiga qarayapman", "Yangi mijozni kutyapman", "Sotuv voronkasiga qarayapman", "Muloqot agenti bilan gaplashyapman"),
  analytics: routine("analytics", "Sonlar taxtasiga qarayapman", "Hisobot vaqtini kutyapman", "Diagrammani ko'zdan kechiryapman", "Strategiya agenti bilan gaplashyapman"),
  strategy: routine("strategy", "Tajribalar taxtasiga qarayapman", "Natijalar to'planishini kutyapman", "Keyingi yurishni o'ylayapman", "Tahlil agenti bilan gaplashyapman"),
  /* Ulanmagan va to'xtatilgan agent ham yuradi, lekin yozuvi holatini ochiq aytadi va ishlamaydi. */
  offline: [
    task("rest", "idle", "Hali ulanmaganman", 4),
    task("coffee", "idle", "Ulanguncha choy ichyapman ☕", 4, "phone"),
    task("board", "idle", "Ekranim ulanishni kutyapti", 4),
    task("mate", "talk", "Hali ulanmaganmiz", 4),
    task("desk", "idle", "Hali ulanmaganman", 5, "phone"),
  ],
  paused: [
    task("coffee", "idle", "To'xtatilganman ⏸", 5, "phone"),
    task("rest", "idle", "To'xtatilganman ⏸ — yoqishlarini kutyapman", 4),
    task("mate", "talk", "Hozircha tanaffusdaman ⏸", 4),
    task("desk", "idle", "To'xtatilganman ⏸", 5, "phone"),
  ],
};
