/* Ilova sifatida o'rnatish: Android va kompyuterda tugma bilan, iPhone/iPad'da qisqa yo'riqnoma bilan. */
const button = document.getElementById("install");
const help = document.getElementById("install-help");
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let prompt = null;

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { /* ilovasiz ham ishlayveradi */ });

if (!standalone && ios) button.hidden = false;

addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  prompt = event;
  if (!standalone) button.hidden = false;
});
addEventListener("appinstalled", () => { button.hidden = true; help.hidden = true; });

button.addEventListener("click", async () => {
  if (!prompt) { help.hidden = !help.hidden; return; }
  prompt.prompt();
  await prompt.userChoice;
  prompt = null;          // bitta taklif faqat bir marta ishlaydi
  button.hidden = true;
});
help.querySelector("button").addEventListener("click", () => { help.hidden = true; });
