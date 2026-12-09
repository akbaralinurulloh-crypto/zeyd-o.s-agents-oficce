/* Suhbat oynasini joylash: sarlavhadan ushlab surish, ▲ tepaga / ▼ pastga tugmalari, yig'ish (faqat yozish qatori qoladi).
   Surilgan oyna ekranda erkin turadi (sahifa aylansa ham), joyi eslab qolinadi. «Joyiga» uni oldingi o'rniga qaytaradi.
   Tugmalar sichqoncha surishidan mustaqil: surish ishlamaydigan qurilmada ham joyini o'zgartirish mumkin. */
const KEY = "chat-place";
const MARGIN = 8;
const STEP = 24;
const DRAG_FROM = ".grip, .chat-title";

function stored() {
  try {
    const place = JSON.parse(localStorage.getItem(KEY));
    return Number.isFinite(place?.x) && Number.isFinite(place?.y) ? place : null;
  } catch { return null; }
}

export function makeMovable(panel, workspace) {
  const grip = panel.querySelector(".grip");
  const buttons = Object.fromEntries([...panel.querySelectorAll("[data-dock]")].map((b) => [b.dataset.dock, b]));
  let place = null;
  let minimized = false;

  const fit = ({ x, y }) => {
    const { offsetWidth: w, offsetHeight: h } = panel;
    return {
      x: Math.round(Math.min(Math.max(MARGIN, x), Math.max(MARGIN, innerWidth - w - MARGIN))),
      y: Math.round(Math.min(Math.max(MARGIN, y), Math.max(MARGIN, innerHeight - h - MARGIN))),
    };
  };

  function paint() {
    const folded = Boolean(place) && minimized;
    panel.classList.toggle("min", folded);
    buttons.back.hidden = !place;
    buttons.min.textContent = folded ? "▢" : "—";
    buttons.min.title = folded ? "Suhbatni ochish" : "Suhbatni yig'ish (faqat yozish qatori qoladi)";
    buttons.min.setAttribute("aria-label", buttons.min.title);
  }

  function put(next, save = true) {
    panel.classList.add("float");  // o'lcham suzib turgan holatda o'lchanadi
    workspace.classList.add("chat-floating");
    panel.classList.toggle("min", minimized);
    place = fit(next);
    panel.style.left = `${place.x}px`;
    panel.style.top = `${place.y}px`;
    paint();
    if (save) try { localStorage.setItem(KEY, JSON.stringify({ ...place, min: minimized })); } catch { /* xotira yopiq bo'lishi mumkin */ }
  }

  function dock() {
    place = null;
    minimized = false;
    panel.classList.remove("float", "min");
    workspace.classList.remove("chat-floating");
    panel.style.left = panel.style.top = "";
    paint();
    try { localStorage.removeItem(KEY); } catch { /* xotira yopiq bo'lishi mumkin */ }
  }

  /* Hozirgi joyini bilmasa, o'ng chetda ushlab turadi; faqat tik joyini tanlaydi. */
  function toEdge(where) {
    const x = place ? place.x : innerWidth;
    put({ x, y: where === "up" ? 0 : innerHeight });
  }

  function toggleMin() {
    if (!place) { minimized = true; put({ x: innerWidth, y: innerHeight }); return; }
    const atBottom = place.y + panel.offsetHeight >= innerHeight - MARGIN - 4;  // pastda turgan bo'lsa, pastda qoladi
    minimized = !minimized;
    put({ x: place.x, y: atBottom ? innerHeight : place.y });
  }

  /* Javob kelganda yoki agent tanlanganda yig'ilgan oyna ochiladi. */
  function reveal() {
    if (place && minimized) { minimized = false; put(place); }
  }

  let drag = null;
  panel.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest(DRAG_FROM);
    if (event.button > 0 || !handle || event.target.closest("button")) return;
    event.preventDefault();  // surish paytida matn belgilanib qolmasin
    handle.setPointerCapture(event.pointerId);
    const rect = panel.getBoundingClientRect();
    drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top, from: rect, moved: false };
  });
  panel.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.from.left - drag.dx, event.clientY - drag.from.top - drag.dy) < 4) return;
    if (!drag.moved) { drag.moved = true; put({ x: drag.from.left, y: drag.from.top }, false); }
    put({ x: event.clientX - drag.dx, y: event.clientY - drag.dy }, false);
  });
  const release = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved && place) put(place);
    drag = null;
  };
  panel.addEventListener("pointerup", release);
  panel.addEventListener("pointercancel", release);

  grip.addEventListener("keydown", (event) => {
    if (event.target.closest("button")) return;
    const move = { ArrowUp: [0, -STEP], ArrowDown: [0, STEP], ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0] }[event.key];
    if (move) {
      event.preventDefault();
      const rect = panel.getBoundingClientRect();
      put({ x: (place ? place.x : rect.left) + move[0], y: (place ? place.y : rect.top) + move[1] });
    } else if (event.key === "Home") { event.preventDefault(); dock(); }
  });
  panel.addEventListener("dblclick", (event) => {
    if (event.target.closest(DRAG_FROM) && !event.target.closest("button")) dock();
  });
  buttons.up.addEventListener("click", () => toEdge("up"));
  buttons.down.addEventListener("click", () => toEdge("down"));
  buttons.min.addEventListener("click", toggleMin);
  buttons.back.addEventListener("click", dock);
  addEventListener("resize", () => { if (place) put(place, false); });

  const saved = stored();
  if (saved) { minimized = saved.min === true; put(saved, false); } else paint();
  return { reveal };
}
