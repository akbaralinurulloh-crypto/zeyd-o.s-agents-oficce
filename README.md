# Zeyd O.S — agentlar ofisi

Ace va Agent Hunter uchun dashboard: haqiqiy holat, 3D ofis, hisobotlar va agentlar bilan suhbat.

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
| Ofis | Ko'rsatkichlar, 3D ofis (kamera: umumiy, Ace, Agent Hunter, kuzatish, to'liq ekran), suhbat, agent kartalari |
| Hisobotlar | Jadval yig'indilari, 7 kunlik grafiklar, reyslar, manba turlari, rad sabablari, manba kanallar |
| Faoliyat | Ikkala agentning hodisalari vaqt bo'yicha |
| Ulanish | Har bir agentning ulanish holati va ulash qadamlari |

## Ulash
Har bir agentda `OFFICE_TOKEN` berilsa, kichik ofis API yoqiladi. Berilmasa, agent avvalgidek ishlaydi.
Serverdagi agentni ulash qadamlari dashboardning «Ulanish» bo'limida. Server manzili faqat `https://` bo'lishi mumkin.

**Agent Hunter'ni deploy qilishdan oldin:** serverda `/app/data` volume bo'lmasa, baza o'chadi va oldingi postlar
qayta joylanishi mumkin. Volume ulang va `DRY_RUN=true` qiling.

## Nima haqiqiy
| Dashboard qismi | Manba |
|---|---|
| Reyslar, mijozlar, summalar, manba turlari | Ace → Google Sheets (60 soniyada yangilanadi) |
| Ace harakatlari, 7 kunlik grafik | Ace'ning arizalar bazasi (u ishlayotgan joydagi) |
| Agent Hunter harakatlari, radar, grafik, rad sabablari | Agent Hunter bazasi va kuzatayotgan kanallari |
| Suhbat | Agent o'zi javob beradi |

Ulanmagan agent uchun «—» va «ulanmagan» yoziladi. **Demo rejim** o'ylab topilgan ishlarni o'ynatadi va `DEMO` deb belgilanadi.

## Suhbat
- **Ace** tayyor so'rovlarga javob beradi: holat, reyslar, hisobot, komissiya, arizalar, tekshir. Hech narsani o'zgartirmaydi.
- **Agent Hunter** Telegramdagi admin suhbati bilan bir xil. Jonli rejimni yoqish, postni joylash va jonli rejimda
  davom ettirish/qayta tekshirish **«Tasdiqlayman»** tugmasisiz bajarilmaydi.

## Xavfsizlik
- `office.env` va agentlarning `.env` fayllarida maxfiy kalit bor: hech kimga yubormang. Kalit brauzerga berilmaydi.
- Kalitni bilgan odam hisobotlarni (Ace: to'lov summalari ham) ko'radi va Agent Hunter'ni boshqara oladi.
- Ofisga mijoz ismi, pasporti, telefoni va Telegram ID raqami yuborilmaydi.

## Fayllar
| Fayl | Vazifasi |
|---|---|
| `server.py` | Agentlarga ulanadi, Ace o'qish jarayonini yuritadi, sahifani beradi |
| `ulash.py` | Kalit va manzillarni sozlaydi |
| `web/app.js` | Dashboard bo'limlari va jonli ma'lumot |
| `web/office3d.js`, `web/scene.js`, `web/characters3d.js` | 3D ofis, qahramonlar, kamera |
| `web/chat.js`, `web/reports.js`, `web/connections.js`, `web/tasks.js` | Suhbat, hisobotlar, ulanish, ish turlari |
| `../Ace/bot/office.py`, `../Agent Hunter/app/office.py` | Agentlar ichidagi ofis API |
