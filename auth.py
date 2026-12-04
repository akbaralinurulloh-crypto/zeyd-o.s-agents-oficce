"""Serverga qo'yilgan dashboard uchun parol himoyasi: imzolangan cookie va urinishlar chegarasi."""
from __future__ import annotations

import hashlib
import hmac
import threading
import time
from collections import deque
from collections.abc import Callable

MIN_PASSWORD = 12
COOKIE = "zeyd_session"
SESSION_SECONDS = 7 * 24 * 3600
WINDOW_SECONDS = 600
PER_CLIENT = 5      # bitta manzildan 10 daqiqada shuncha xato urinish
IN_TOTAL = 40       # hamma manzillardan jami (parol terishga qarshi)


class Auth:
    def __init__(self, password: str, clock: Callable[[], float] = time.time):
        if len(password) < MIN_PASSWORD:
            raise ValueError(f"DASHBOARD_PASSWORD kamida {MIN_PASSWORD} belgi bo'lsin")
        self.clock = clock
        self._password = password.encode("utf-8")
        # Imzo kaliti paroldan olinadi: parol almashsa, eski kirishlar bekor bo'ladi.
        self._key = hashlib.pbkdf2_hmac("sha256", self._password, b"zeyd-os-session", 200_000)
        self._failures: dict[str, deque[float]] = {}
        self._all: deque[float] = deque()
        self._lock = threading.Lock()

    def _recent(self, items: deque[float]) -> int:
        limit = self.clock() - WINDOW_SECONDS
        while items and items[0] < limit:
            items.popleft()
        return len(items)

    def login(self, password: str, client: str) -> str:
        """'ok' | 'wrong' | 'locked'."""
        with self._lock:
            mine = self._failures.setdefault(client, deque())
            if self._recent(mine) >= PER_CLIENT or self._recent(self._all) >= IN_TOTAL:
                return "locked"
            if hmac.compare_digest(password.encode("utf-8"), self._password):
                self._failures.pop(client, None)
                return "ok"
            mine.append(self.clock())
            self._all.append(self.clock())
            if len(self._failures) > 1000:  # xotira cheksiz o'smasin
                self._failures = {k: v for k, v in self._failures.items() if self._recent(v)}
            return "wrong"

    def _sign(self, expires: str) -> str:
        return hmac.new(self._key, expires.encode("ascii"), hashlib.sha256).hexdigest()

    def issue(self) -> str:
        expires = str(int(self.clock()) + SESSION_SECONDS)
        return f"{expires}.{self._sign(expires)}"

    def valid(self, cookie_header: str | None) -> bool:
        for part in (cookie_header or "").split(";"):
            name, found, value = part.strip().partition("=")
            if not found or name != COOKIE:
                continue
            expires, _, signature = value.partition(".")
            if (expires.isascii() and expires.isdigit() and signature.isascii()
                    and hmac.compare_digest(signature, self._sign(expires)) and int(expires) > self.clock()):
                return True
        return False


def login_page(message: str = "") -> bytes:
    note = f'<p class="note" role="alert">{message}</p>' if message else ""
    return f"""<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Zeyd O.S · Kirish</title><link rel="icon" type="image/png" href="/icons/favicon-64.png">
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="theme-color" content="#0a0f1f"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Zeyd O.S">
<style>
*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;
background:radial-gradient(900px 500px at 50% -10%,#1c2b5e,#060915) fixed;color:#e8eeff;font:15px/1.45 "Segoe UI",system-ui,sans-serif}}
form{{width:min(360px,100%);background:#0f1628;border:1px solid #222d4a;border-radius:18px;padding:28px}}
.logo{{display:grid;place-items:center;width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#41b6ff,#b98cff);color:#071022;font-weight:800;font-size:26px}}
h1{{margin:16px 0 2px;font-size:22px}}.sub{{margin:0 0 20px;color:#8e9bc0}}
label{{display:block;margin-bottom:6px;color:#8e9bc0;font-size:13px}}
input{{width:100%;background:#0a1122;color:#e8eeff;border:1px solid #222d4a;border-radius:10px;padding:12px 14px;font:inherit}}
input:focus{{outline:2px solid #41b6ff;border-color:transparent}}
button{{width:100%;margin-top:14px;border:0;border-radius:10px;padding:12px;background:#41b6ff;color:#071022;font-weight:800;font-size:15px;cursor:pointer}}
.note{{margin:0 0 14px;padding:9px 12px;border-radius:10px;background:#3a2c0b;color:#ffd36b;font-size:13px}}
</style></head><body>
<form method="post" action="/login">
<div class="logo">Z</div><h1>Zeyd O.S</h1><p class="sub">Agentlar ofisi</p>
{note}<label for="password">Parol</label>
<input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Kirish</button>
</form></body></html>""".encode("utf-8")
