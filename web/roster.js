/* Ofis ro'yxati: xonalar va 11 agent. Boshqa fayllar nom, rang, joy va ko'rinishni shu yerdan oladi. */

/* col: 0 chap, 1 o'rta, 2 o'ng; row: 0 orqa qator, 1 old qator. */
export const ROOMS = [
  { id: "content", name: "KONTENT BO'LIMI", short: "Kontent", col: 0, row: 0, color: "#ff9f5a" },
  { id: "studio", name: "IJOD VA NASHR", short: "Ijod", col: 1, row: 0, color: "#ff6fd0" },
  { id: "insight", name: "TAHLIL VA STRATEGIYA", short: "Tahlil", col: 2, row: 0, color: "#43e8ff" },
  { id: "sales", name: "SAVDO VA MIJOZLAR", short: "Savdo", col: 0, row: 1, color: "#58f0a6" },
  { id: "boss", name: "CEO", short: "CEO", col: 1, row: 1, color: "#ffd45e" },
  { id: "services", name: "TELEGRAM XIZMATLARI", short: "Telegram", col: 2, row: 1, color: "#8f9bff" },
];

const look = (top, topDark, pants, skin, hair, eye, style, wear, gear, extra = {}) =>
  ({ top, topDark, pants, shoe: 0x20263f, sole: 0xf6f3ff, accent: top, skin, hair, eye, style, wear, gear, ...extra });

/* side: xonaning qaysi yarmida o'tiradi (-1 chap, 1 o'ng). team: "muhtasham" — Instagram tizimining 9 agenti. */
export const AGENTS = [
  { key: "ceo", name: "CEO", role: "Barcha agentlarni muvofiqlashtiradi", room: "boss", side: -1, color: "#ffd45e", team: "muhtasham", icon: "👑",
    look: look(0x2b3358, 0x1b2140, 0x1a1f38, 0xe2a577, 0x2a1c16, 0x4a3527, "ace", "suit", "glasses", { tie: 0xffc844, model: "m1" }) },
  { key: "content_hunter", name: "Kontent ovchisi", role: "Manbalardan video va postlar yig'adi", room: "content", side: -1, color: "#ff9f5a", team: "muhtasham", icon: "🧲",
    look: look(0xe9803a, 0xb85e24, 0x3a4468, 0xc98b62, 0x1a1210, 0x3a2a1e, "short", "hoodie", "headset", { model: "m2" }) },
  { key: "video_analyst", name: "Video tahlilchi", role: "Videoni tahlil qilib ball beradi", room: "content", side: 1, color: "#ff7d92", team: "muhtasham", icon: "🎞",
    look: look(0xd95c78, 0xa93f58, 0x2c3152, 0xf0c2a0, 0x3a2418, 0x2d6a8a, "bun", "sweater", "glasses", { model: "f1" }) },
  { key: "creative", name: "Ijodkor", role: "Ssenariy, matn va video tayyorlaydi", room: "studio", side: -1, color: "#ff6fd0", team: "muhtasham", icon: "🎬",
    look: look(0xc64fb0, 0x93358a, 0x25294a, 0xeab08a, 0x7a2f4e, 0x6b3f8a, "bob", "hoodie", "none", { model: "f5" }) },
  { key: "publishing", name: "Nashr agenti", role: "Rasmiy API orqali Instagramga nashr qiladi", room: "studio", side: 1, color: "#8f9bff", team: "muhtasham", icon: "🚀",
    look: look(0x5566d8, 0x3b49a8, 0x222744, 0xd89a70, 0x1b1d2e, 0x274a8a, "short", "suit", "headset", { model: "m3" }) },
  { key: "engagement", name: "Muloqot agenti", role: "Izoh va xabarlarni o'qib saralaydi", room: "sales", side: -1, color: "#58f0a6", team: "muhtasham", icon: "💬",
    look: look(0x22a56c, 0x17784e, 0x243a4a, 0xf2c6a4, 0x4b2c1c, 0x2d7552, "bob", "sweater", "headset", { model: "f6" }) },
  { key: "sales", name: "Sotuv agenti", role: "Muloqotlarni lid va sotuvga aylantiradi", room: "sales", side: 1, color: "#b6e35a", team: "muhtasham", icon: "💼",
    look: look(0x3f5a2e, 0x2c421f, 0x1f2a1c, 0xc8875c, 0x17110d, 0x3a2a1e, "ace", "suit", "none", { tie: 0xb6e35a, model: "m8" }) },
  { key: "analytics", name: "Tahlil agenti", role: "Haqiqiy sonlardan hisobot tuzadi", room: "insight", side: -1, color: "#43e8ff", team: "muhtasham", icon: "📊",
    look: look(0x1f8fae, 0x146a83, 0x24304f, 0xe6ab80, 0x20242f, 0x1c58b0, "short", "sweater", "glasses", { model: "f4" }) },
  { key: "strategy", name: "Strategiya agenti", role: "Natijalarni solishtirib tajriba taklif qiladi", room: "insight", side: 1, color: "#4fd1c5", team: "muhtasham", icon: "♟",
    look: look(0x1f7d74, 0x155a54, 0x1d2b3a, 0xdd9d72, 0x8a8f9c, 0x2d7552, "ace", "suit", "none", { tie: 0x4fd1c5, model: "m5" }) },
  { key: "ace", name: "Ace", role: "Reysga ro'yxatga olish yordamchisi", room: "services", side: -1, color: "#41b6ff", team: "ace", icon: "✈",
    look: { top: 0x2f8fe6, topDark: 0x1f6cc0, pants: 0x1f2e57, shoe: 0xf4f8ff, sole: 0x41b6ff, accent: 0x41b6ff, skin: 0xefb487, hair: 0x15172a, eye: 0x1c58b0, style: "ace", wear: "hoodie", gear: "visor", pin: true, model: "m6" } },
  { key: "hunter", name: "Agent Hunter", role: "Kontent izlovchi, saralovchi va nashr qiluvchi", room: "services", side: 1, color: "#b98cff", team: "hunter", icon: "📡",
    look: { top: 0x7550d6, topDark: 0x573aa8, pants: 0x31517d, shoe: 0xff9a36, sole: 0xf6f3ff, accent: 0x43e8ff, skin: 0xdd9d72, hair: 0x66391f, eye: 0x2d7552, style: "hunter", wear: "suit", gear: "headset", watch: true, model: "m9" } },
];

export const BY_KEY = Object.fromEntries(AGENTS.map((a) => [a.key, a]));
export const ROOM_BY_ID = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
export const MUHTASHAM = AGENTS.filter((a) => a.team === "muhtasham").map((a) => a.key);
export const TEAMS = { ace: "Ace", hunter: "Agent Hunter", muhtasham: "Muhtasham" };
