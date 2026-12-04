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

/* ---------- bo'sh vaqtdagi harakatlar ---------- */
export const IDLE = {
  ace: [
    task("desk", "type", "Yangi mijozni kutyapman", 8),
    task("flights", "point", "Reyslar ro'yxatini kuzatyapman", 5),
    task("scanner", "idle", "Pasport skaneri tayyor", 4),
    task("coffee", "idle", "Bir piyola choy ☕", 5, "phone"),
    task("sheets", "idle", "Jadval tomonda navbatchiman", 4),
    task("middle", "cheer", "Xizmatga tayyorman 👋", 3),
  ],
  hunter: [
    task("radar", "point", "Manba kanallarni kuzatyapman", 7),
    task("ai", "idle", "AI tahlil tayyor turibdi", 4, "holo"),
    task("desk", "type", "Navbatni tekshiryapman", 8),
    task("coffee", "idle", "Bir piyola choy ☕", 5, "phone"),
    task("publish", "idle", "Nashr antennasini kuzatyapman", 4, "holo"),
    task("middle", "cheer", "Izlanish davom etyapti 🎯", 3),
  ],
  offline: [
    task("sofa", "sleep", "Oflayn — dam olyapman", 12),
    task("coffee", "idle", "Oflayn — choy ichyapman", 5),
    task("sofa", "sleep", "Oflayn — dam olyapman", 12),
    task("desk", "idle", "Oflayn — ishga tushirishlarini kutyapman", 6),
  ],
  paused: [
    task("sofa", "sleep", "Pauzadaman ⏸", 12),
    task("middle", "idle", "Pauzadaman — davom ettirishni kutyapman", 4),
  ],
};
