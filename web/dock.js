/* Suhbat oynasini sichqoncha yoki barmoq bilan surish. Surilgach u ekranda erkin turadi (sahifa aylansa ham joyida),
   joyi eslab qolinadi. «Joyiga» tugmasi yoki Home bossangiz, oldingi o'rniga qaytadi. Strelkalar ham suradi. */
const KEY = "chat-place";
const MARGIN = 8;
const STEP = 24;

function stored() {
  try {
    const place = JSON.parse(localStorage.getItem(KEY));
    return Number.isFinite(place?.x) && Number.isFinite(place?.y) ? place : null;
  } catch { return null; }
}

export function makeMovable(panel, workspace) {
  const grip = panel.querySelector(".grip");
  const back = grip.querySelector("button");
  let place = null;

  const fit = ({ x, y }) => {
    const { offsetWidth: w, offsetHeight: h } = panel;
    return {
      x: Math.round(Math.min(Math.max(MARGIN, x), Math.max(MARGIN, innerWidth - w - MARGIN))),
      y: Math.round(Math.min(Math.max(MARGIN, y), Math.max(MARGIN, innerHeight - h - MARGIN))),
    };
  };

  function put(next, save = true) {
    panel.classList.add("float");  // o'lcham suzib turgan holatda o'lchanadi
    workspace.classList.add("chat-floating");
    place = fit(next);
    panel.style.left = `${place.x}px`;
    panel.style.top = `${place.y}px`;
    if (save) try { localStorage.setItem(KEY, JSON.stringify(place)); } catch { /* xotira yopiq bo'lishi mumkin */ }
  }

  function dock() {
    place = null;
    panel.classList.remove("float");
    workspace.classList.remove("chat-floating");
    panel.style.left = panel.style.top = "";
    try { localStorage.removeItem(KEY); } catch { /* xotira yopiq bo'lishi mumkin */ }
  }

  let drag = null;
  grip.addEventListener("pointerdown", (event) => {
    if (event.button > 0 || event.target.closest("button")) return;
    event.preventDefault();  // surish paytida matn belgilanib qolmasin
    grip.focus({ preventScroll: true });
    const rect = panel.getBoundingClientRect();
    drag ={ dx: event.clientX - rect.left, dy: event.clientY - rect.top, from: rect, moved: false };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.from.left - drag.dx, event.clientY - drag.from.top - drag.dy) < 4) return;
    if (!drag.moved) { drag.moved = true; put({ x: drag.from.left, y: drag.from.top }, false); }
    put({ x: event.clientX - drag.dx, y: event.clientY - drag.dy }, false);
  });
  const release = () => {
    if (drag?.moved && place) put(place);
    drag = null;
  };
  grip.addEventListener("pointerup", release);
  grip.addEventListener("pointercancel", release);

  grip.addEventListener("keydown", (event) => {
    const move = { ArrowUp: [0, -STEP], ArrowDown: [0, STEP], ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0] }[event.key];
    if (move) {
      event.preventDefault();
      const rect = place || panel.getBoundingClientRect();
      put({ x: (place ? place.x : rect.left) + move[0], y: (place ? place.y : rect.top) + move[1] });
    } else if (event.key === "Home") { event.preventDefault(); dock(); }
  });
  grip.addEventListener("dblclick", (event) => { if (!event.target.closest("button")) dock(); });
  back.addEventListener("click", dock);
  addEventListener("resize", () => { if (place) put(place, false); });

  const saved = stored();
  if (saved) put(saved, false);
}
