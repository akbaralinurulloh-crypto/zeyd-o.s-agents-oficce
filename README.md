# Zeyd O.S — agentlar ofisi

11 agent uchun dashboard: haqiqiy holat, katta 3D ofis, hisobotlar va agentlar bilan suhbat.

Ofis open space uslubida: devorsiz bitta zal, har juft agentga alohida keng bo'lim va ishiga mos jihozlar.

| Bo'lim | Agentlar |
|---|---|
| CEO | CEO |
| Kontent bo'limi | Kontent ovchisi, Video tahlilchi |
| Ijod va nashr | Ijodkor, Nashr agenti |
| Savdo va mijozlar | Muloqot agenti, Sotuv agenti |
| Tahlil va strategiya | Tahlil agenti, Strategiya agenti |
| Telegram xizmatlari | Ace, Agent Hunter |

Birinchi 9 tasi — Muhtasham AI Growth Agent (Instagram).

## Ishga tushirish
`BOSHLASH.bat` ni ikki marta bosing. U ulanish kalitlarini tayyorlaydi va dashboardni ochadi:
http://127.0.0.1:8765 (faqat shu kompyuterdan). Oyna yopilsa, hammasi to'xtaydi.

Ace shu kompyuterga ulangan bo'lsa, server uning **faqat o'qiydigan** jarayonini o'zi ishga tushiradi: haqiqiy
Google Sheets o'qiladi, Telegram bot ishga tushmaydi. Agent Hunter hech qachon avtomatik ishga tushirilmaydi
(u kanalga post joylaydi). O'chirish uchun `OFFICE_NO_AUTOSTART=1`.

3D kutubxona (three.js 0.170.0) sahifa ochilganda jsdelivr'dan yuklanadi, shuning uchun internet kerak.

## Serverda (Railway)
Shu papka alohida xizmat sifatida deploy qilinadi (`Dockerfile`, tashqi kutubxonasiz). Serverda dashboard
**faqat parol bilan** ochiladi. O'zgaruvchilar:

| Nomi | Qiymati |
|---|---|
| `DASHBOARD_PASSWORD` | o'zingiz o'ylagan parol, kamida 12 belgi |
| `ACE_URL`, `ACE_TOKEN`, `HUNTER_URL`, `HUNTER_TOKEN` | `python ulash.py railway` nusxalaydi |
| `MUHTASHAM_URL`, `MUHTASHAM_TOKEN` | `office.env` dan (`python ulash.py muhtasham …` yaratadi) |
| `PORT` | `8080` |

Parol 5 marta xato terilsa, o'sha manzil 10 daqiqaga bloklanadi. Kirish 7 kun saqlanadi; parol almashsa, bekor bo'ladi.
Testlar: `python -m unittest discover -s tests`.

## Ilova sifatida o'rnatish
Server manzilini oching va:
- **Android (Chrome):** tepadagi «O'rnatish» tugmasi yoki menyu → «Ilovani o'rnatish».
- **iPhone / iPad (Safari):** Ulashish → «Bosh ekranga» → Qo'shish. Ilova ichida parol bir marta qayta so'raladi.
- **Kompyuter (Chrome / Edge):** tepadagi «O'rnatish» tugmasi yoki manzil qatoridagi o'rnatish belgisi.

Ilova ma'lumotni qurilmada saqlamaydi; internet kerak.

## Bo'limlar
| Bo'lim | Nima ko'rsatadi |
|---|---|
| Ofis | Ko'rsatkichlar, 3D ofis (ochilganda CEO bo'limi; kamera: umumiy, 6 bo'lim, kuzatish, to'liq ekran), suhbat, bo'limlar bo'yicha agent kartalari |
| Hisobotlar | Muhtasham 9 agentining ko'rsatkichlari, jadval yig'indilari, 7 kunlik grafiklar, reyslar, manba turlari, rad sabablari, manba kanallar |
| Faoliyat | Hamma agentlarning hodisalari vaqt bo'yicha |
| Ulanish | Har bir agentning ulanish holati va ulash qadamlari |

## Ulash
Har bir agentda `OFFICE_TOKEN` berilsa, kichik ofis API yoqiladi. Berilmasa, agent avvalgidek ishlaydi.
Serverdagi agentni ulash qadamlari dashboardning «Ulanish» bo'limida. Server manzili faqat `https://` bo'lishi mumkin.

**Muhtasham:** `python ulash.py muhtasham https://MANZIL/api` kalit yaratadi; `python ulash.py nusxa muhtasham` bilan
nusxalab, Muhtasham backend xizmatining `OFFICE_TOKEN` o'zgaruvchisiga joylanadi. Kalit 24 belgidan qisqa bo'lsa,
Muhtashamda ofis API o'chiq turadi.

**Agent Hunter'ni deploy qilishdan oldin:** serverda `/app/data` volume bo'lmasa, baza o'chadi va oldingi postlar
qayta joylanishi mumkin. Volume ulang va `DRY_RUN=true` qiling.

## Nima haqiqiy
| Dashboard qismi | Manba |
|---|---|
| Reyslar, mijozlar, summalar, manba turlari | Ace → Google Sheets (60 soniyada yangilanadi) |
| Ace harakatlari, 7 kunlik grafik | Ace'ning arizalar bazasi (u ishlayotgan joydagi) |
| Agent Hunter harakatlari, radar, grafik, rad sabablari | Agent Hunter bazasi va kuzatayotgan kanallari |
| Muhtasham agentlari: ko'rsatkichlar, hodisalar, e'tibor | Muhtasham → `/api/office/v1/status` (15 soniyada) |
| Suhbat | Agent o'zi javob beradi (Muhtasham: olingan holatdan tuzilgan hisobot) |

Ulanmagan agent uchun «—» va «ulanmagan» yoziladi. O'ylab topilgan ma'lumot ko'rsatilmaydi.

Muhtashamdan yana: obunachi maqsadi (ofis ustidagi panel va CEO taxtasi) va agentlarning o'zaro xabarlari —
yuboruvchi agent qabul qiluvchining stoliga borib aytadi. Mijoz ismi, raqami va xabar matni ofisga kelmaydi.

## Suhbat
- **Ace** tayyor so'rovlarga javob beradi: holat, reyslar, hisobot, komissiya, arizalar, tekshir. Hech narsani o'zgartirmaydi.
- **Agent Hunter** Telegramdagi admin suhbati bilan bir xil. Jonli rejimni yoqish, postni joylash va jonli rejimda
  davom ettirish/qayta tekshirish **«Tasdiqlayman»** tugmasisiz bajarilmaydi.

- **Muhtasham agentlari**: «holat», «faoliyat», «xabarlar», «maqsad», «e'tibor» — tezkor hisobot. Boshqa har qanday
  matn buyruq: uni CEO agent bajaradi (manbalarni tekshirish, video tayyorlash, javob variantlari, hisobot,
  strategiya, kunlik sonlar), mas'ul agent ofisda ishga kirishadi. Nashrni tasdiqlash, mijozga yozish va narx aytish
  ofisdan qilinmaydi. O'chirish: Muhtasham dashboard → Sozlamalar → «Zeyd O.S ofisidan buyruq berish».
- **Yozish joyi**: Enter — yuborish, Shift+Enter — yangi qator, ↑/↓ — oldingi yozganlaringiz; har agent uchun qoralama
  saqlanadi. Suhbat oynasini sarlavhasidan ushlab surish, ▲ tepaga, ▼ pastga, — yig'ish (faqat yozish qatori qoladi),
  ↩ joyiga qaytarish. Joyi brauzerda eslab qolinadi. Muhtasham v0.14.0: «Bugun nashr» CEO belgilagan kunlik songa
  nisbatan, CEO kartasida «reja real emas» ogohlantirishi, agentlar xabarlari turlicha (tahlilchi qarori, sifat, manba
  xatosi, haftalik xulosalar).

## Xavfsizlik
- `office.env` va agentlarning `.env` fayllarida maxfiy kalit bor: hech kimga yubormang. Kalit brauzerga berilmaydi.
- Kalitni bilgan odam hisobotlarni (Ace: to'lov summalari ham) ko'radi va Agent Hunter'ni boshqara oladi.
- Ofisga mijoz ismi, pasporti, telefoni va Telegram ID raqami yuborilmaydi.
- Muhtashamdan faqat sonlar, holatlar va loyiha sarlavhalari olinadi: izoh/xabar matni va lid ma'lumoti emas.

## Fayllar
| Fayl | Vazifasi |
|---|---|
| `server.py` | Agentlarga ulanadi, Ace o'qish jarayonini yuritadi, sahifani beradi |
| `muhtasham.py` | Muhtasham agentlarining suhbat javoblari |
| `web/roster.js` | Xonalar va agentlar ro'yxati (nom, rang, joy, ko'rinish) |
| `ulash.py` | Kalit va manzillarni sozlaydi |
| `web/app.js` | Dashboard bo'limlari va jonli ma'lumot |
| `web/office3d.js`, `web/scene.js`, `web/characters3d.js` | 3D ofis, qahramonlar, kamera |
| `web/chat.js`, `web/reports.js`, `web/connections.js`, `web/tasks.js` | Suhbat, hisobotlar, ulanish, ish turlari |
| `../Ace/bot/office.py`, `../Agent Hunter/app/office.py`, `../Muhtasham Growth Agent/backend/app/api/routes/office.py` | Agentlar ichidagi ofis API |
