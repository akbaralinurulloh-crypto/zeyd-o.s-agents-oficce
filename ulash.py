"""Ofisni agentlarga ulash. Maxfiy kalitlar ekranga chiqarilmaydi.

    python ulash.py                          # kalit yaratadi: office.env va agentlarning .env fayliga yozadi
    python ulash.py manzil ace https://...   # agent serverda bo'lsa, uning manzili
    python ulash.py nusxa ace                # kalitni nusxalash xotirasiga soladi (server o'zgaruvchisi uchun)
    python ulash.py muhtasham https://.../api  # 9 agentli Muhtasham: kalit yaratadi, manzilni saqlaydi
    python ulash.py holat                    # ulanishni tekshiradi
    python ulash.py railway                  # dashboard serveri uchun o'zgaruvchilarni nusxalaydi
"""
from __future__ import annotations

import secrets
import subprocess
import sys
from pathlib import Path

from server import AGENTS, LINKS, LINKS_FILE, call_agent, is_safe_url, read_links

ROOT = Path(__file__).resolve().parent.parent
AGENT_ENV = {"ace": ROOT / "Ace" / ".env", "hunter": ROOT / "Agent Hunter" / ".env"}
TITLES = {"ace": "Ace", "hunter": "Agent Hunter", "muhtasham": "Muhtasham"}
LOCAL_URL = {"ace": "http://127.0.0.1:8771", "hunter": "http://127.0.0.1:8772"}


def read_env(path: Path) -> dict[str, str]:
    try:
        lines = path.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return {}
    pairs = (line.partition("=") for line in lines if not line.lstrip().startswith("#"))
    return {key.strip(): value.strip() for key, found, value in pairs if found}


def set_value(path: Path, key: str, value: str) -> None:
    """Faqat bitta qatorni o'zgartiradi yoki oxiriga qo'shadi; qolgan qatorlarga tegmaydi."""
    text = path.read_bytes().decode("utf-8") if path.exists() else ""
    lines = text.splitlines(keepends=True)
    for index, line in enumerate(lines):
        if line.lstrip("﻿").split("=", 1)[0].strip() == key and "=" in line:
            ending = line[len(line.rstrip("\r\n")):]
            lines[index] = f"{key}={value}{ending}"
            break
    else:
        newline = "\r\n" if "\r\n" in text else "\n"
        if lines and not lines[-1].endswith(("\n", "\r")):
            lines[-1] += newline
        lines.append(f"{key}={value}{newline}")
    path.write_bytes("".join(lines).encode("utf-8"))


def setup() -> None:
    for name in AGENTS:
        prefix = name.upper()
        office, env = read_env(LINKS_FILE), AGENT_ENV[name]
        token = read_env(env).get("OFFICE_TOKEN") or office.get(f"{prefix}_TOKEN") or secrets.token_urlsafe(32)
        set_value(LINKS_FILE, f"{prefix}_TOKEN", token)
        if not office.get(f"{prefix}_URL"):
            set_value(LINKS_FILE, f"{prefix}_URL", LOCAL_URL[name])
        if env.exists():
            if read_env(env).get("OFFICE_TOKEN") != token:
                set_value(env, "OFFICE_TOKEN", token)
            print(f"✅ {TITLES[name]}: kalit tayyor, {env.parent.name}/.env ga yozilgan.")
        else:
            print(f"ℹ️ {TITLES[name]}: bu kompyuterda .env yo'q. Serverda ishlasa: python ulash.py nusxa {name}")


def set_url(name: str, url: str) -> None:
    if not is_safe_url(url):
        sys.exit("Serverdagi manzil https:// bilan boshlanishi shart.")
    setup()
    set_value(LINKS_FILE, f"{name.upper()}_URL", url.rstrip("/"))
    print(f"✅ {TITLES[name]} manzili saqlandi.")


def setup_muhtasham(url: str) -> None:
    """Muhtasham serverda ishlaydi: kalit shu yerda yaratiladi, uni backend'ga OFFICE_TOKEN qilib o'zingiz qo'yasiz."""
    if not is_safe_url(url):
        sys.exit("Serverdagi manzil https:// bilan boshlanishi shart.")
    token = read_env(LINKS_FILE).get("MUHTASHAM_TOKEN") or secrets.token_urlsafe(32)
    set_value(LINKS_FILE, "MUHTASHAM_TOKEN", token)
    set_value(LINKS_FILE, "MUHTASHAM_URL", url.rstrip("/"))
    print("✅ Muhtasham: kalit va manzil office.env ga saqlandi.")


def copy_token(name: str) -> None:
    if name != "muhtasham":
        setup()
    token = read_env(LINKS_FILE).get(f"{name.upper()}_TOKEN")
    if not token:
        sys.exit("Avval manzilni sozlang: python ulash.py muhtasham https://.../api")
    command = ["clip"] if sys.platform == "win32" else ["pbcopy"]
    subprocess.run(command, input=token.encode("ascii"), check=True)
    where = f"agent serverida OFFICE_TOKEN, ofis (dashboard) serverida {name.upper()}_TOKEN"
    print(f"✅ {TITLES[name]} kaliti nusxalandi. Ctrl+V qiling: {where}.")


def copy_railway() -> None:
    """Dashboard serveri uchun o'zgaruvchilar: Railway → Variables → Raw Editor ga bitta Ctrl+V."""
    links = read_links(LINKS_FILE)
    remote = {name: link for name, link in links.items() if link[0].startswith("https://")}
    if not set(AGENTS) <= set(remote):
        sys.exit("Avval ikkala agentning https manzili sozlansin: python ulash.py manzil <ace|hunter> https://...")
    lines = [f"{name.upper()}_{part}={value}" for name, (url, token) in remote.items()
             for part, value in (("URL", url), ("TOKEN", token))]
    lines += ["PORT=8080", "DASHBOARD_PASSWORD="]
    command = ["clip"] if sys.platform == "win32" else ["pbcopy"]
    subprocess.run(command, input="\n".join(lines).encode("ascii"), check=True)
    print("✅ O'zgaruvchilar nusxalandi (maxfiy kalitlar bor). Railway'da Raw Editor'ga Ctrl+V qiling,")
    print("   DASHBOARD_PASSWORD= dan keyin parolingizni (kamida 12 belgi) o'zingiz yozing.")


def check() -> None:
    links = read_links(LINKS_FILE)
    words = {"ok": "ulandi ✅", "denied": "kalit mos emas ❌", "unreachable": "javob bermayapti ❌",
             "starting": "ishga tushyapti …", "insecure": "manzil https emas ❌", "error": "noto'g'ri javob ❌"}
    for name in LINKS:
        if name not in links:
            print(f"{TITLES[name]}: sozlanmagan")
            continue
        state, _ = call_agent(*links[name], "/office/v1/status")
        print(f"{TITLES[name]}: {words[state]}  ({links[name][0]})")


def main(args: list[str]) -> None:
    if not args:
        setup()
    elif args[0] == "holat" and len(args) == 1:
        check()
    elif args[0] == "railway" and len(args) == 1:
        copy_railway()
    elif args[0] == "manzil" and len(args) == 3 and args[1] in AGENTS:
        set_url(args[1], args[2])
    elif args[0] == "muhtasham" and len(args) == 2:
        setup_muhtasham(args[1])
    elif args[0] == "nusxa" and len(args) == 2 and args[1] in LINKS:
        copy_token(args[1])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main(sys.argv[1:])
