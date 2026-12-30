"""Agentlar ofisi serveri: haqiqiy agentlarga ulanadi va dashboardni brauzerga beradi.

Ishga tushirish:  python server.py   ->  http://127.0.0.1:8765

Har bir agent ikki yo'ldan biri bilan ko'rinadi:
  1) ULANGAN: agentning ofis API'si (office.env dagi manzil va maxfiy kalit). Holat, hisobot va suhbat haqiqiy.
  2) Ulanmagan: shu kompyuterdagi baza FAQAT O'QILADI va jarayon tekshiriladi; suhbat o'chiq.

Maxfiy kalit brauzerga berilmaydi. Python uchun qo'shimcha kutubxona kerak emas.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import muhtasham
from auth import COOKIE, SESSION_SECONDS, Auth, login_page

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
LINKS_FILE = Path(os.environ.get("OFFICE_ENV") or ROOT / "office.env")
ACE_DB = Path(os.environ.get("ACE_DB") or ROOT.parent / "Ace" / "data" / "arizalar.db")
HUNTER_DB = Path(os.environ.get("HUNTER_DB") or ROOT.parent / "Agent Hunter" / "data" / "hunter.db")
PORT = int(os.environ.get("PORT") or 8765)
TASHKENT = timezone(timedelta(hours=5))
HEARTBEAT_FRESH = 120  # soniya: Agent Hunter har 30 soniyada "tirik" belgisi yozadi
AGENTS = ("ace", "hunter")   # har biri alohida bot, o'z ofis API'si bilan
LINKS = (*AGENTS, "muhtasham")   # muhtasham: bitta ulanish, ichida 9 agent (faqat o'qiladi)
POLL_SECONDS = 3.0
STALE_SECONDS = 20.0
COMMAND_WAIT = 75.0   # buyruq natijasini shuncha kutamiz
COMMAND_POLL = 2.0
SLOW_LINKS = {"muhtasham": (15.0, 60.0)}   # (so'rash oralig'i, eskirish muddati): bazadan ko'p son o'qiydi
MAX_BODY = 4096

PROCESS_PATTERNS = {
    "ace": re.compile(r"""(?:^|\s)-m\s+bot(?=\s|"|$)"""),
    "hunter": re.compile(r"""(?:^|\s)-m\s+app\.main(?=\s|"|$)"""),
}


# ---------- agentlarga ulanish ----------

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Qayta yo'naltirishga ergashilmaydi: aks holda maxfiy kalit begona manzilga ketishi mumkin."""

    def redirect_request(self, *args, **kwargs):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def is_local(url: str) -> bool:
    return urlsplit(url).hostname in ("127.0.0.1", "localhost", "::1")


def is_safe_url(url: str) -> bool:
    """Kalit ochiq tarmoqdan faqat https orqali yuboriladi."""
    scheme = urlsplit(url).scheme
    return scheme == "https" or (scheme == "http" and is_local(url))


def call_agent(url: str, token: str, path: str, body: dict | None = None, timeout: float = 8) -> tuple[str, dict]:
    """(holat, javob): ok | denied | starting | unreachable | insecure | error."""
    if not is_safe_url(url):
        return "insecure", {}
    request = urllib.request.Request(
        url.rstrip("/") + path,
        data=None if body is None else json.dumps(body).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with _OPENER.open(request, timeout=timeout) as response:
            data = json.load(response)
    except urllib.error.HTTPError as error:
        return {401: "denied", 403: "denied", 429: "busy", 503: "starting"}.get(error.code, "error"), {}
    except (urllib.error.URLError, OSError):
        return "unreachable", {}
    except ValueError:
        return "error", {}
    return ("ok", data) if isinstance(data, dict) else ("error", {})


def read_links(path: Path, env: dict | None = None) -> dict[str, tuple[str, str]]:
    """ACE_URL, ACE_TOKEN, HUNTER_URL, HUNTER_TOKEN, MUHTASHAM_URL, MUHTASHAM_TOKEN: serverda muhit o'zgaruvchilaridan, kompyuterda office.env dan."""
    values = {key: value.strip() for key, value in (env or {}).items()}
    try:
        lines = path.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        lines = []
    for line in lines:
        key, found, value = line.partition("=")
        if found and not key.lstrip().startswith("#"):
            values[key.strip()] = value.strip()
    return {
        name: (values[f"{name.upper()}_URL"], values[f"{name.upper()}_TOKEN"])
        for name in LINKS
        if values.get(f"{name.upper()}_URL") and values.get(f"{name.upper()}_TOKEN")
    }


class AgentLinks:
    """Har bir ulangan agentdan holatni fon oqimida so'rab turadi."""

    def __init__(self, path: Path = LINKS_FILE, env: dict | None = None):
        self.path, self.env = path, env
        self.results: dict[str, tuple[str, dict, float]] = {}

    def configured(self) -> dict[str, tuple[str, str]]:
        return read_links(self.path, self.env)  # fayl o'zgarsa, qayta ishga tushirish shart emas

    def refresh(self, name: str) -> None:
        link = self.configured().get(name)
        if link is None:
            self.results.pop(name, None)
            return
        state, data = call_agent(*link, "/office/v1/status")
        self.results[name] = (state, data, time.monotonic())

    def run_forever(self, name: str) -> None:
        while True:
            try:
                self.refresh(name)
            except Exception as error:  # bitta noto'g'ri javob so'rov oqimini o'ldirmasin
                print(f"{name}: {type(error).__name__}", flush=True)
            time.sleep(SLOW_LINKS.get(name, (POLL_SECONDS,))[0])

    def snapshot(self, name: str) -> tuple[str, dict]:
        if name not in self.configured():
            return "off", {}
        state, data, at = self.results.get(name, ("starting", {}, time.monotonic()))
        if time.monotonic() - at > SLOW_LINKS.get(name, (0, STALE_SECONDS))[1]:
            return "unreachable", {}
        return state, data

    def chat(self, name: str, text: str, confirm: bool) -> tuple[int, dict]:
        link = self.configured().get(name)
        if link is None:
            return 409, {"error": "off"}
        state, data = call_agent(*link, "/office/v1/chat", {"text": text, "confirm": confirm}, timeout=90)
        if state != "ok" or not isinstance(data.get("reply"), str):
            return 502, {"error": state if state != "ok" else "error"}
        return 200, {"reply": data["reply"], "needs_confirm": data.get("needs_confirm") is True}

    def report(self, key: str, text: str) -> tuple[int, dict]:
        """Muhtasham agentlari: tayyor savolga oxirgi holatdan javob, qolgan matn buyruq sifatida yuboriladi."""
        state, data = self.snapshot("muhtasham")
        if state != "ok":
            return (409 if state == "off" else 502), {"error": state}
        if muhtasham.is_report(text) or data.get("commands") is not True:
            return 200, {"reply": muhtasham.reply(data, key, text), "needs_confirm": False}
        return self.command(key, text)

    def command(self, key: str, text: str) -> tuple[int, dict]:
        link = self.configured().get("muhtasham")
        if link is None:
            return 409, {"error": "off"}
        state, data = call_agent(*link, "/office/v1/command", {"agent": key, "text": text}, timeout=20)
        try:
            command_id = uuid.UUID(data["id"])
        except (KeyError, TypeError, ValueError, AttributeError):
            return 502, {"error": state if state != "ok" else "error"}
        deadline = time.monotonic() + COMMAND_WAIT
        while time.monotonic() < deadline:
            time.sleep(COMMAND_POLL)
            state, data = call_agent(*link, f"/office/v1/command/{command_id}")
            if state == "ok" and data.get("state") == "done" and isinstance(data.get("reply"), str):
                work = muhtasham.work_items(data.get("work"))
                reply = data["reply"] if work else f"{data['reply']}\n\n{muhtasham.NO_ACTION}"
                return 200, {"reply": reply, "needs_confirm": False, "work": work}
        return 200, {"reply": muhtasham.WAITING, "needs_confirm": False}


# ---------- shu kompyuterdagi jarayon va bazalar (ulanmagan holat uchun) ----------

class ProcessWatcher:
    """Shu kompyuterda bot jarayoni ishlayaptimi (har 10 soniyada tekshiradi)."""

    def __init__(self) -> None:
        self.running: dict[str, bool | None] = {name: None for name in PROCESS_PATTERNS}

    def _command_lines(self) -> str:
        if os.name == "nt":
            command = [
                "powershell", "-NoProfile", "-NonInteractive", "-Command",
                "Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | ForEach-Object { $_.CommandLine }",
            ]
        else:
            command = ["ps", "-eo", "args"]
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        return subprocess.run(command, capture_output=True, text=True, errors="replace",
                              timeout=15, check=True, creationflags=flags).stdout

    def refresh(self) -> None:
        try:
            lines = self._command_lines().splitlines()
        except (OSError, subprocess.SubprocessError):
            self.running = {name: None for name in PROCESS_PATTERNS}
            return
        self.running = {name: any(p.search(line) for line in lines) for name, p in PROCESS_PATTERNS.items()}

    def run_forever(self) -> None:
        while True:
            self.refresh()
            time.sleep(10)


def _open_readonly(path: Path) -> sqlite3.Connection:
    return sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=1)


def _today_start() -> datetime:
    return datetime.now(TASHKENT).replace(hour=0, minute=0, second=0, microsecond=0)


def _timestamp(value: str | None) -> float | None:
    """SQLAlchemy SQLite'ga vaqtni UTC da, zonasiz yozadi."""
    if not value:
        return None
    moment = datetime.fromisoformat(value)
    return (moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)).timestamp()


def read_ace(path: Path = ACE_DB) -> dict:
    if not path.exists():
        return {"db": "missing"}
    try:
        db = _open_readonly(path)
        try:
            counts = dict(db.execute("SELECT step, COUNT(*) FROM applications GROUP BY step").fetchall())
            done_today = db.execute(
                "SELECT COUNT(*) FROM applications WHERE step = 'done' AND updated_at >= ?",
                (_today_start().timestamp(),),
            ).fetchone()[0]
            rows = db.execute(
                "SELECT id, step, updated_at FROM applications ORDER BY updated_at DESC LIMIT 20"
            ).fetchall()
        finally:
            db.close()
    except (sqlite3.Error, ValueError):
        return {"db": "error"}
    return {
        "db": "ok",
        "counts": counts,
        "done_today": done_today,
        "events": [{"id": i, "step": step, "at": at} for i, step, at in rows],
    }


def read_hunter(path: Path = HUNTER_DB) -> dict:
    if not path.exists():
        return {"db": "missing"}
    since = _today_start().astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    try:
        db = _open_readonly(path)
        try:
            today = dict(db.execute(
                "SELECT state, COUNT(*) FROM source_units WHERE COALESCE(decided_at, created_at) >= ? GROUP BY state",
                (since,),
            ).fetchall())
            pending = db.execute(
                "SELECT COUNT(*) FROM source_units WHERE state IN ('received', 'processing') AND deleted_at IS NULL"
            ).fetchone()[0]
            rows = db.execute(
                "SELECT id, state, decision_reason, score, channel_title, COALESCE(decided_at, created_at) AS at "
                "FROM source_units ORDER BY at DESC LIMIT 20"
            ).fetchall()
            kv = dict(db.execute(
                "SELECT key, value FROM kv WHERE key IN ('last_seen', 'paused', 'dry_run')"
            ).fetchall())
        finally:
            db.close()
        seen = _timestamp(kv.get("last_seen"))
        events = [
            {"id": i, "state": state, "reason": reason, "score": score, "channel": channel, "at": _timestamp(at)}
            for i, state, reason, score, channel, at in rows
        ]
    except (sqlite3.Error, ValueError):
        return {"db": "error"}
    return {
        "db": "ok",
        "today": today,
        "pending": pending,
        "events": events,
        "heartbeat_age": None if seen is None else max(0.0, time.time() - seen),
        "paused": kv.get("paused") == "1",
        "dry_run": kv.get("dry_run", "1") == "1",
    }


def agent_status(name: str, watcher: ProcessWatcher, links: AgentLinks) -> dict:
    state, remote = links.snapshot(name)
    running = bool(watcher.running[name])
    link = links.configured().get(name)
    if state == "ok":
        data = {**remote, "online": bool(remote.get("polling")) or running, "source": "agent"}
    elif link and not is_local(link[0]):
        # Agent serverda: bu kompyuterdagi eski bazani uning o'rniga ko'rsatish chalg'itadi.
        data = {"db": "unreachable", "online": False, "source": "none"}
    else:
        data = {**(read_ace() if name == "ace" else read_hunter()), "source": "local"}
        age = data.get("heartbeat_age")
        data["online"] = running or (age is not None and age < HEARTBEAT_FRESH)
    data["link"] = state
    data["remote"] = bool(link) and not is_local(link[0])
    return data


def muhtasham_status(links: AgentLinks) -> dict:
    state, remote = links.snapshot("muhtasham")
    agents = remote.get("agents")
    goal, messages = remote.get("goal"), remote.get("messages")
    return {
        "link": state,
        "online": state == "ok" and bool(remote.get("polling")),
        "paused": bool(remote.get("paused")),
        "commands": remote.get("commands") is True,
        "version": remote.get("version"),
        "agents": [a for a in agents if isinstance(a, dict) and a.get("key") in muhtasham.KEYS]
        if isinstance(agents, list) else [],
        "goal": goal if isinstance(goal, dict) else {},
        "messages": [m for m in messages if isinstance(m, dict) and isinstance(m.get("text"), str)]
        if isinstance(messages, list) else [],
    }


def web_build() -> str:
    """Sahifa fayllarining qisqa belgisi: server yangilansa o'zgaradi. Ochiq turgan ilova shundan yangilanganini biladi."""
    parts = [f"{p.name}:{p.stat().st_size}:{p.stat().st_mtime_ns}" for p in sorted(WEB.glob("*")) if p.suffix in (".js", ".css", ".html")]
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:12]


def build_status(watcher: ProcessWatcher, links: AgentLinks) -> dict:
    return {
        "now": time.time(),
        "build": web_build(),
        **{name: agent_status(name, watcher, links) for name in AGENTS},
        "muhtasham": muhtasham_status(links),
    }


# ---------- Ace o'qish jarayoni ----------

ACE_ROOT = ROOT.parent / "Ace"
ACE_READER_PORT = 8771
RESTART_SECONDS = 30.0


class AceReader:
    """Ace shu kompyuterga ulangan, lekin javob bermayotgan bo'lsa, uning FAQAT O'QIYDIGAN ofis jarayonini
    (`python -m bot.office`) ishga tushiradi. Telegram bot ishga tushmaydi. Agent Hunter hech qachon
    avtomatik ishga tushirilmaydi: u kanalga post joylaydi."""

    def __init__(self, links: AgentLinks, root: Path = ACE_ROOT, spawn=subprocess.Popen,
                 clock=time.monotonic):
        self.links, self.root, self.spawn, self.clock = links, root, spawn, clock
        self.process = None
        self.started_at: float | None = None

    def python(self) -> Path:
        return self.root / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")

    def tick(self) -> None:
        link = self.links.configured().get("ace")
        if link is None or not is_local(link[0]) or urlsplit(link[0]).port != ACE_READER_PORT:
            self.stop()  # Ace endi boshqa joyga (masalan serverga) ulangan: mahalliy o'qish kerak emas
            return
        if self.process is not None and self.process.poll() is None:
            return
        if self.links.snapshot("ace")[0] != "unreachable":
            return
        if self.started_at is not None and self.clock() - self.started_at < RESTART_SECONDS:
            return
        if not self.python().exists() or not (self.root / ".env").exists():
            return
        self.started_at = self.clock()
        self.process = self.spawn([str(self.python()), "-B", "-m", "bot.office"], cwd=str(self.root),
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def run_forever(self) -> None:
        while True:
            time.sleep(POLL_SECONDS)
            try:
                self.tick()
            except OSError as error:
                print(f"Ace o'qish jarayoni: {type(error).__name__}", flush=True)

    def stop(self) -> None:
        if self.process is not None and self.process.poll() is None:
            self.process.terminate()


# ---------- HTTP ----------

# Ilovani o'rnatish uchun brauzer kirishdan OLDIN so'raydigan fayllar. Faqat shular parolsiz beriladi
# (aniq nomlar ro'yxati): ularda belgi va nomdan boshqa ma'lumot yo'q.
PUBLIC_FILES = frozenset({
    "/manifest.webmanifest", "/sw.js", "/offline.html", "/icons/favicon-64.png", "/icons/icon-192.png",
    "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png",
})


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webp": "image/webp",
                      ".webmanifest": "application/manifest+json", ".glb": "model/gltf-binary",
                      ".gltf": "model/gltf+json", ".bin": "application/octet-stream"}
    server_version = "ZeydOS"
    status = 0
    sys_version = ""
    timeout = 30  # sekin yoki tashlab ketilgan ulanishlar oqimlarni band qilib turmasin

    def __init__(self, *args, watcher: ProcessWatcher, links: AgentLinks, auth: Auth | None = None, **kwargs):
        self.watcher, self.links, self.auth = watcher, links, auth
        super().__init__(*args, **kwargs)

    def _allowed_source(self) -> bool:
        """Begona sayt brauzer orqali bu serverdan o'qiy yoki agentga buyruq bera olmasin."""
        host = self.headers.get("Host") or ""
        origin = self.headers.get("Origin")
        if self.auth is None:  # shu kompyuter rejimi: faqat mahalliy manzil
            if host.rsplit(":", 1)[0] not in ("127.0.0.1", "localhost"):
                return False
            return origin is None or origin == f"http://{host}"
        return origin is None or origin in (f"https://{host}", f"http://{host}")

    def _send(self, code: int, content_type: str, body: bytes, headers: dict[str, str] | None = None) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, code: int, data: dict) -> None:
        self._send(code, "application/json; charset=utf-8", json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def _redirect(self, location: str, headers: dict[str, str] | None = None) -> None:
        self._send(303, "text/plain; charset=utf-8", b"", {"Location": location, **(headers or {})})

    def _cookie(self, value: str, age: int) -> dict[str, str]:
        return {"Set-Cookie": f"{COOKIE}={value}; Path=/; Max-Age={age}; HttpOnly; Secure; SameSite=Strict"}

    def _client(self) -> str:
        """Proksi orqasida haqiqiy manzil X-Forwarded-For ning OXIRGI qiymati (oldingilarini mijoz soxtalashtira oladi)."""
        forwarded = self.headers.get("X-Forwarded-For")
        return forwarded.split(",")[-1].strip() if forwarded else self.client_address[0]

    def _gate(self, path: str) -> bool:
        """Parol rejimida kirmagan foydalanuvchini to'sadi. True — so'rovni davom ettirish mumkin."""
        if self.auth is None or self.auth.valid(self.headers.get("Cookie")):
            return True
        if path.startswith("/api/"):
            self._json(401, {"error": "login"})
        else:
            self._redirect("/login")
        return False

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/health":
            self._send(200, "text/plain; charset=utf-8", b"ok")
        elif not self._allowed_source():
            self.send_error(403)
        elif self.auth is not None and path == "/login":
            self._send(200, "text/html; charset=utf-8", login_page("Parol noto'g'ri." if "xato" in self.path else ""))
        elif path in PUBLIC_FILES:
            super().do_GET()
        elif not self._gate(path):
            return
        elif path == "/api/status":
            self._json(200, {**build_status(self.watcher, self.links), "hosted": self.auth is not None})
        else:
            super().do_GET()

    def do_HEAD(self) -> None:
        if self._allowed_source() and self._gate(self.path.split("?", 1)[0]):
            super().do_HEAD()

    def list_directory(self, path):  # papka ro'yxati ko'rsatilmaydi
        self.send_error(404)
        return None

    def _read_body(self) -> bytes:
        """So'rov matni rad etishdan OLDIN o'qiladi: o'qilmay qolsa, ulanish uzilib, javob yetib bormasligi mumkin.
        Juda katta yoki noto'g'ri uzunlik — bo'sh qaytadi."""
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return b""
        return self.rfile.read(length) if 0 < length <= MAX_BODY else b""

    def _login(self, body: bytes) -> None:
        try:
            if not 0 < len(body) <= 1024:
                raise ValueError
            password = parse_qs(body.decode("utf-8"))["password"][0]
        except (ValueError, KeyError, UnicodeDecodeError):
            self._redirect("/login?xato=1")
            return
        result = self.auth.login(password, self._client())
        if result == "ok":
            self._redirect("/", self._cookie(self.auth.issue(), SESSION_SECONDS))
        elif result == "locked":
            self._send(429, "text/html; charset=utf-8", login_page("Juda ko'p urinish. 10 daqiqadan keyin qayta urinib ko'ring."))
        else:
            time.sleep(.5)
            self._redirect("/login?xato=1")

    def do_POST(self) -> None:
        raw = self._read_body()
        if not self._allowed_source():
            self.send_error(403)
            return
        if self.auth is not None and self.path == "/login":
            self._login(raw)
            return
        if self.auth is not None and self.path == "/logout":
            self._redirect("/login", self._cookie("", 0))
            return
        if not self._gate(self.path):
            return
        # JSON turi talab qilinadi: boshqa sayt formasi bunday so'rov yubora olmaydi.
        if self.path != "/api/chat" or self.headers.get_content_type() != "application/json":
            self.send_error(404)
            return
        try:
            body = json.loads(raw)  # bo'sh yoki juda katta so'rov ham shu yerda rad etiladi
            name, text, confirm = body["agent"], body["text"].strip(), body.get("confirm") is True
            if name not in (*AGENTS, *muhtasham.KEYS) or not 0 < len(text) <= 500:
                raise ValueError
        except (ValueError, KeyError, TypeError, AttributeError):
            self._json(400, {"error": "bad_request"})
            return
        self._json(*(self.links.report(name, text) if name in muhtasham.KEYS else self.links.chat(name, text, confirm)))

    def send_response(self, code, message=None) -> None:
        self.status = code
        super().send_response(code, message)

    def end_headers(self) -> None:
        # Modellar og'ir va o'zgarmaydi (yangisi yangi papkaga qo'yiladi): faqat muvaffaqiyatli javob keshlanadi.
        keep = self.status == 200 and self.path.startswith("/assets/") and ".." not in self.path
        self.send_header("Cache-Control", "private, max-age=31536000, immutable" if keep else "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "same-origin")
        if self.auth is not None:
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        super().end_headers()

    def log_message(self, *args) -> None:  # har 3 soniyadagi so'rovlar konsolni to'ldirmasin
        pass


def make_server(port: int, watcher: ProcessWatcher, links: AgentLinks, auth: Auth | None = None,
                host: str = "127.0.0.1") -> ThreadingHTTPServer:
    return ThreadingHTTPServer((host, port), partial(Handler, watcher=watcher, links=links, auth=auth, directory=str(WEB)))


def hosted_environment(env) -> bool:
    return any(env.get(name) for name in ("RAILWAY_ENVIRONMENT_ID", "RAILWAY_ENVIRONMENT", "RENDER", "OFFICE_HOSTED"))


def main() -> None:
    hosted = hosted_environment(os.environ)
    watcher = ProcessWatcher()
    auth = None
    if hosted:  # internetdan ochiladi: parolsiz hech qachon ishga tushmaydi
        try:
            auth = Auth(os.environ.get("DASHBOARD_PASSWORD", ""))
        except ValueError as error:
            raise SystemExit(f"Zeyd O.S ishga tushmadi: {error}") from None
    links = AgentLinks(env=dict(os.environ) if hosted else None)
    if not hosted:
        threading.Thread(target=watcher.run_forever, daemon=True).start()
    for name in LINKS:
        threading.Thread(target=links.run_forever, args=(name,), daemon=True).start()
    # port band bo'lsa, hech narsa ishga tushirilmay to'xtaydi
    server = make_server(PORT, watcher, links, auth, os.environ.get("OFFICE_BIND") or ("0.0.0.0" if hosted else "127.0.0.1"))
    reader = AceReader(links)
    if not hosted and not os.environ.get("OFFICE_NO_AUTOSTART"):
        threading.Thread(target=reader.run_forever, daemon=True).start()
    print(f"Zeyd O.S: port {PORT}, {'parol bilan (server)' if hosted else 'faqat shu kompyuter: http://127.0.0.1:' + str(PORT)}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        reader.stop()
        server.server_close()


if __name__ == "__main__":
    main()
