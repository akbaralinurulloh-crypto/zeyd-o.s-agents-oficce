"""Muhtasham AI Growth Agent'ning 9 agenti: ofisdagi suhbat javoblari.

Tayyor savollarga (holat, faoliyat, xabarlar, maqsad, e'tibor) javob ofis serveri olgan holatdan tuziladi.
Qolgan har qanday matn buyruq: server uni Muhtashamga yuboradi (u yerda ruxsat etilgan bo'lsa).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

KEYS = (
    "ceo", "content_hunter", "video_analyst", "creative", "publishing",
    "engagement", "sales", "analytics", "strategy",
)
TASHKENT = timezone(timedelta(hours=5))
REPORT_WORDS = (
    "holat", "status", "hisobot", "report", "faoliyat", "xabar", "xabarlar", "maqsad",
    "e'tibor", "etibor", "e‘tibor", "yordam",
)
NO_ACTION = "ℹ️ Hech qanday amal bajarilmadi, bu faqat javob."
WAITING = "⏳ Buyruq qabul qilindi, server hali bajaryapti. Natija agentlar faoliyatida ko'rinadi."
COMMAND_HELP = (
    "Buyruq yoki savolni oddiy so'z bilan yozing. Masalan:\n"
    "• manbalarni hozir tekshir\n"
    "• bitta video tayyorla\n"
    "• javobsiz izohlarga javob variantlarini tayyorla\n"
    "• kunlik hisobot ber\n"
    "• bugun nechta nashr va qaysi soatlarda?\n"
    "• reja real mi, maqsadga yetamizmi?\n"
    "• kuniga 3 ta storis qil\n"
    "Tez ma'lumot: holat, faoliyat, xabarlar, maqsad, e'tibor.\n"
    "Nashrni tasdiqlash, mijozga yozish va narx aytish o'zingizda qoladi."
)
HELP = (
    "Men hozircha faqat hisobot beraman. So'rashingiz mumkin:\n"
    "• holat — ishlayapmanmi va asosiy sonlar\n"
    "• faoliyat — oxirgi ishlarim\n"
    "• xabarlar — agentlar bilan yozishmalarim\n"
    "• maqsad — obunachi va ko'rish rejasi\n"
    "• e'tibor — sizdan nima kerak\n"
    "Nashr, javob yozish va sozlamalar Muhtasham dashboardida qilinadi."
)


def _lines(agent: dict) -> list[str]:
    return [f"• {name}: {'—' if value is None else value}" for name, value in agent.get("figures") or []]


def _state(status: dict, agent: dict) -> str:
    if not status.get("polling"):
        return "⚠️ Fon xizmati javob bermayapti: ishlar bajarilmayotgan bo'lishi mumkin."
    if not agent.get("enabled"):
        return f"⏸ To'xtatilganman: {agent.get('reason') or 'sababi ko‘rsatilmagan'}."
    return "✅ Yoqilganman va ishlayapman."


def _events(agent: dict) -> str:
    rows = []
    for event in agent.get("events") or []:
        at = event.get("at")
        when = datetime.fromtimestamp(at, TASHKENT).strftime("%d.%m %H:%M") if at else "—"
        rows.append(f"{when}  {event.get('text', '')}")
    return "\n".join(rows) if rows else "Hali ish yozuvi yo'q."


def _attention(status: dict, agent: dict) -> str:
    notes = [f"• {note}" for note in agent.get("notes") or []]
    if agent.get("key") == "ceo":
        for other in status.get("agents") or []:
            if other.get("key") != "ceo":
                notes += [f"• {note}" for note in other.get("notes") or []]
    if notes:
        return "\n".join(notes)
    count = agent.get("alerts") or 0
    return f"{count} ta narsa e'tibor kutmoqda (dashboardda ko'ring)." if count else "Hozir sizdan hech narsa kerak emas."


def _goal(status: dict) -> str:
    goal = status.get("goal") if isinstance(status.get("goal"), dict) else {}
    followers, views = goal.get("followers"), goal.get("views")
    lines = []
    if followers and followers.get("current") is not None:
        lines.append(f"🎯 {followers['deadline']} gacha {followers['target']} obunachi")
        lines.append(f"• Hozir: {followers['current']} ({followers['days_left']} kun qoldi)")
        lines.append(f"• Kerak: kuniga +{followers['needed_per_day']}")
        if followers.get("growth_per_day") is not None:
            lines.append(f"• Hozirgi sur'at: kuniga {followers['growth_per_day']:+g}")
        if followers.get("today_gain") is not None:
            lines.append(f"• Bugun: {followers['today_gain']:+d}")
    if views:
        total = "—" if views.get("total") is None else views["total"]
        lines.append(f"👁 Ko'rishlar: {total} / {views.get('target')}")
    return "\n".join(lines) if lines else "Maqsad bo'yicha ma'lumot yo'q."


def _messages(status: dict, key: str) -> str:
    names = {a.get("key"): a.get("name") for a in status.get("agents") or []}
    names.update(owner="Siz", all="Jamoa")
    rows = []
    for message in [m for m in status.get("messages") or [] if isinstance(m, dict)]:
        if key != "ceo" and key not in (message.get("from"), message.get("to")):
            continue
        at = message.get("at")
        when = datetime.fromtimestamp(at, TASHKENT).strftime("%d.%m %H:%M") if at else "—"
        sender = names.get(message.get("from"), message.get("from"))
        receiver = names.get(message.get("to"), message.get("to"))
        rows.append(f"{when}  {sender} → {receiver}: {message.get('text', '')}")
    return "\n".join(rows) if rows else "Hali xabar yo'q."


def is_report(text: str) -> bool:
    """Faqat bitta tayyor so'z hisobot so'rovi; «video tayyorlash ishini boshla» kabi gap buyruq."""
    return text.strip().lower().lstrip("/") in REPORT_WORDS


def work_items(raw: object) -> list[dict]:
    if not isinstance(raw, list):
        return []
    return [
        {"agent": item["agent"], "text": item["text"][:120], "ok": item.get("ok") is True}
        for item in raw
        if isinstance(item, dict) and item.get("agent") in KEYS and isinstance(item.get("text"), str)
    ]


def reply(status: dict, key: str, text: str) -> str:
    agent = next((a for a in status.get("agents") or [] if a.get("key") == key), None)
    if agent is None:
        return "Bu agent haqida ma'lumot kelmadi."
    word = text.strip().lower().lstrip("/")
    if word.startswith(("holat", "status", "hisobot", "report")):
        parts = [_state(status, agent), *_lines(agent)]
        if key == "ceo":
            parts.append("")
            parts += [
                f"{'✅' if a.get('enabled') else '⏸'} {a.get('name')}" for a in status.get("agents") or []
                if a.get("key") != "ceo"
            ]
        return "\n".join(parts)
    if word.startswith(("maqsad", "reja", "obunachi")):
        return _goal(status)
    if word.startswith("xabar"):
        return _messages(status, key)
    if word.startswith(("faoliyat", "oxirgi", "nima qil")):
        return _events(agent)
    if word.startswith(("e'tibor", "etibor", "e‘tibor", "vazifa")):
        return _attention(status, agent)
    return COMMAND_HELP if status.get("commands") is True else HELP
