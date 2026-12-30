"""Dashboard serveri: parol himoyasi va mahalliy rejim.  python -m unittest discover -s tests"""
import http.client
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import server  # noqa: E402
from auth import COOKIE, PER_CLIENT, SESSION_SECONDS, WINDOW_SECONDS, Auth  # noqa: E402

PASSWORD = "sinov-paroli-uzun-123"
HOST = "zeyd.example.app"


class Running:
    def __init__(self, auth):
        empty = Path(tempfile.mkdtemp()) / "office.env"
        self.http = server.make_server(0, server.ProcessWatcher(), server.AgentLinks(empty), auth)
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def request(self, method, path, body=None, host=HOST, **headers):
        connection = http.client.HTTPConnection("127.0.0.1", self.http.server_address[1], timeout=10)
        connection.request(method, path, body, {"Host": host, **headers})
        response = connection.getresponse()
        data = response.read()
        connection.close()
        return response, data

    def login(self, password, **headers):
        return self.request("POST", "/login", urlencode({"password": password}),
                            **{"Content-Type": "application/x-www-form-urlencoded", **headers})

    def close(self):
        self.http.shutdown()
        self.http.server_close()


class PasswordMode(unittest.TestCase):
    def setUp(self):
        self.now = [1_000_000.0]
        self.auth = Auth(PASSWORD, clock=lambda: self.now[0])
        self.app = Running(self.auth)
        self.addCleanup(self.app.close)

    def cookie(self):
        response, _ = self.app.login(PASSWORD)
        header = response.getheader("Set-Cookie")
        self.assertIn("HttpOnly", header)
        self.assertIn("Secure", header)
        self.assertIn("SameSite=Strict", header)
        return header.split(";")[0]

    def test_nothing_is_readable_without_login(self):
        for path in ("/", "/app.js", "/index.html", "/img/ace.webp", "/%2e%2e/server.py"):
            response, _ = self.app.request("GET", path)
            self.assertEqual((response.status, response.getheader("Location")), (303, "/login"), path)
        self.assertEqual(self.app.request("GET", "/api/status")[0].status, 401)
        response, _ = self.app.request("POST", "/api/chat", "{}", **{"Content-Type": "application/json"})
        self.assertEqual(response.status, 401)
        self.assertEqual(self.app.request("HEAD", "/index.html")[0].status, 303)
        self.assertEqual(self.app.request("GET", "/health")[0].status, 200)
        self.assertEqual(self.app.request("GET", "/login")[0].status, 200)

    def test_only_the_install_files_are_public(self):
        for path in server.PUBLIC_FILES:
            self.assertEqual(self.app.request("GET", path)[0].status, 200, path)
        response, body = self.app.request("GET", "/manifest.webmanifest")
        self.assertEqual(response.getheader("Content-Type"), "application/manifest+json")
        manifest = json.loads(body)
        self.assertEqual((manifest["name"], manifest["display"]), ("Zeyd O.S", "standalone"))
        for icon in manifest["icons"]:
            self.assertIn(icon["src"], server.PUBLIC_FILES)
        for path in ("/icons/", "/icons/../app.js", "/sw.js/../index.html", "/pwa.js", "/img/hunter.webp"):
            self.assertEqual(self.app.request("GET", path)[0].status, 303, path)

    def test_models_need_login_and_only_they_are_cached(self):
        path = "/assets/v1/people/anims.glb"
        response, _ = self.app.request("GET", path)
        self.assertEqual((response.status, response.getheader("Cache-Control")), (303, "no-store"))
        cookie = self.cookie()
        response, _ = self.app.request("GET", path, Cookie=cookie)
        self.assertEqual(response.status, 200)
        self.assertIn("max-age=31536000", response.getheader("Cache-Control"))
        self.assertTrue(response.getheader("Cache-Control").startswith("private"))
        self.assertEqual(response.getheader("Content-Type"), "model/gltf-binary")
        for other in ("/app.js", "/assets/v1/people/yoq.glb"):
            self.assertEqual(self.app.request("GET", other, Cookie=cookie)[0].getheader("Cache-Control"), "no-store", other)

    def test_login_opens_dashboard_and_session_expires(self):
        cookie = self.cookie()
        response, body = self.app.request("GET", "/api/status", Cookie=cookie)
        self.assertEqual(response.status, 200)
        self.assertTrue(json.loads(body)["hosted"])
        self.assertEqual(self.app.request("GET", "/", Cookie=cookie)[0].status, 200)
        self.assertEqual(self.app.request("GET", "/img/", Cookie=cookie)[0].status, 404)
        self.assertEqual(self.app.request("GET", "/../server.py", Cookie=cookie)[0].status, 404)
        forged = f"{COOKIE}={int(self.now[0]) + 999999}.{'0' * 64}"
        self.assertEqual(self.app.request("GET", "/api/status", Cookie=forged)[0].status, 401)
        self.now[0] += SESSION_SECONDS + 1
        self.assertEqual(self.app.request("GET", "/api/status", Cookie=cookie)[0].status, 401)

    def test_other_sites_cannot_send_commands(self):
        cookie = self.cookie()
        message = json.dumps({"agent": "hunter", "text": "/status"})
        kind = {"Content-Type": "application/json", "Cookie": cookie}
        response, _ = self.app.request("POST", "/api/chat", message, Origin="https://yomon.example", **kind)
        self.assertEqual(response.status, 403)
        response, _ = self.app.request("POST", "/api/chat", message, Origin=f"https://{HOST}", **kind)
        self.assertEqual(response.status, 409)  # ruxsat bor, lekin agent ulanmagan
        self.assertEqual(self.app.login(PASSWORD, Origin="https://yomon.example")[0].status, 403)

    def test_guessing_is_locked_out_for_a_while(self):
        client = {"X-Forwarded-For": "1.1.1.1, 9.9.9.9"}
        for _ in range(PER_CLIENT):
            self.assertEqual(self.app.login("notogri", **client)[0].status, 303)
        self.assertEqual(self.app.login(PASSWORD, **client)[0].status, 429)
        # soxta birinchi qiymat bilan chetlab o'tib bo'lmaydi
        self.assertEqual(self.app.login(PASSWORD, **{"X-Forwarded-For": "2.2.2.2, 9.9.9.9"})[0].status, 429)
        self.now[0] += WINDOW_SECONDS + 1
        self.assertIsNotNone(self.app.login(PASSWORD, **client)[0].getheader("Set-Cookie"))

    def test_short_password_is_refused(self):
        with self.assertRaises(ValueError):
            Auth("qisqa")


class LocalMode(unittest.TestCase):
    def test_only_this_computer_is_served(self):
        app = Running(None)
        self.addCleanup(app.close)
        self.assertEqual(app.request("GET", "/api/status", host="127.0.0.1:8765")[0].status, 200)
        self.assertEqual(app.request("GET", "/api/status", host=HOST)[0].status, 403)
        response, _ = app.request("GET", "/api/status", host="localhost:8765", Origin="https://yomon.example")
        self.assertEqual(response.status, 403)

    def test_links_come_from_environment_on_a_server(self):
        missing = Path(tempfile.mkdtemp()) / "office.env"
        links = server.read_links(missing, {"ACE_URL": "https://a.example", "ACE_TOKEN": "t" * 30})
        self.assertEqual(list(links), ["ace"])
        self.assertEqual(server.read_links(missing), {})
        both = server.read_links(missing, {"MUHTASHAM_URL": "https://m.example/api", "MUHTASHAM_TOKEN": "m" * 30})
        self.assertEqual(list(both), ["muhtasham"])


class Muhtasham(unittest.TestCase):
    STATUS = {
        "polling": True, "paused": False, "version": "0.11.0",
        "agents": [
            {"key": "ceo", "name": "CEO", "enabled": True, "figures": [["Bugungi ishlar", 3]], "notes": [], "events": []},
            {"key": "publishing", "name": "Nashr agenti", "enabled": False, "reason": "Agent o'chirilgan",
             "figures": [["Jami nashr", None]], "notes": ["«Umra» 19:05 da o'zi tasdiqlanadi"],
             "events": [{"id": "1:x", "at": 0, "text": "Nashr rejalashtirildi"}]},
            {"key": "begona", "name": "?"},
        ],
    }

    def setUp(self):
        path = Path(tempfile.mkdtemp()) / "office.env"
        path.write_text("MUHTASHAM_URL=https://m.example/api\nMUHTASHAM_TOKEN=" + "m" * 30, encoding="utf-8")
        self.links = server.AgentLinks(path)
        self.links.results["muhtasham"] = ("ok", self.STATUS, server.time.monotonic())

    def test_status_keeps_only_known_agents(self):
        data = server.build_status(server.ProcessWatcher(), self.links)["muhtasham"]
        self.assertEqual((data["link"], data["online"]), ("ok", True))
        self.assertEqual([a["key"] for a in data["agents"]], ["ceo", "publishing"])

    def test_chat_only_reports_and_never_calls_the_agent(self):
        with mock.patch.object(server, "call_agent", side_effect=AssertionError("tarmoqqa chiqmasin")):
            code, data = self.links.report("publishing", "holat")
            self.assertEqual((code, data["needs_confirm"]), (200, False))
            self.assertIn("To'xtatilganman: Agent o'chirilgan", data["reply"])
            self.assertIn("Jami nashr: —", data["reply"])
            self.assertIn("19:05", self.links.report("ceo", "e'tibor")[1]["reply"])
            self.assertIn("faqat hisobot", self.links.report("publishing", "hozir nashr qil")[1]["reply"])

    def test_goal_and_agent_messages(self):
        self.links.results["muhtasham"] = ("ok", {
            **self.STATUS,
            "goal": {"followers": {"current": 6300, "target": 15000, "deadline": "31.12", "days_left": 22,
                                   "needed_per_day": 396, "growth_per_day": 4.5, "today_gain": 7}, "views": None},
            "messages": [{"id": "1", "at": 1, "from": "ceo", "to": "publishing", "text": "Video kerak"}, "buzuq"],
        }, server.time.monotonic())
        data = server.build_status(server.ProcessWatcher(), self.links)["muhtasham"]
        self.assertEqual((len(data["messages"]), data["goal"]["followers"]["target"]), (1, 15000))
        goal = self.links.report("ceo", "maqsad")[1]["reply"]
        self.assertIn("kuniga +396", goal)
        self.assertIn("+4.5", goal)
        self.assertIn("Video kerak", self.links.report("publishing", "xabarlar")[1]["reply"])

    def test_order_is_sent_to_the_agent_and_result_returned(self):
        self.links.results["muhtasham"] = ("ok", {**self.STATUS, "commands": True}, server.time.monotonic())
        command_id = "11111111-2222-3333-4444-555555555555"
        done = {"state": "done", "reply": "Bajardim.", "work": [
            {"agent": "creative", "text": "✔️ Video tayyorlanmoqda", "ok": True}, {"agent": "begona", "text": "x"}]}
        answers = [("ok", {"id": command_id}), ("ok", {"state": "pending"}), ("ok", done)]
        with mock.patch.object(server, "COMMAND_POLL", 0), \
                mock.patch.object(server, "call_agent", side_effect=answers) as call:
            code, data = self.links.report("creative", "video tayyorlash ishini boshla")
        self.assertEqual((code, data["reply"]), (200, "Bajardim."))
        self.assertEqual(data["work"], [{"agent": "creative", "text": "✔️ Video tayyorlanmoqda", "ok": True}])
        self.assertEqual(call.call_args_list[0].args[2:], ("/office/v1/command",
                         {"agent": "creative", "text": "video tayyorlash ishini boshla"}))
        self.assertEqual(call.call_args_list[1].args[2], f"/office/v1/command/{command_id}")

    def test_order_without_action_or_answer_is_said_plainly(self):
        self.links.results["muhtasham"] = ("ok", {**self.STATUS, "commands": True}, server.time.monotonic())
        command_id = "11111111-2222-3333-4444-555555555555"
        answers = [("ok", {"id": command_id}), ("ok", {"state": "done", "reply": "Bugun 2 ta.", "work": []})]
        with mock.patch.object(server, "COMMAND_POLL", 0), mock.patch.object(server, "call_agent", side_effect=answers):
            self.assertIn("amal bajarilmadi", self.links.report("ceo", "bugun nechta?")[1]["reply"])
        with mock.patch.object(server, "COMMAND_WAIT", 0), \
                mock.patch.object(server, "call_agent", return_value=("ok", {"id": command_id})):
            self.assertIn("hali bajaryapti", self.links.report("ceo", "hisobot ber")[1]["reply"])
        with mock.patch.object(server, "call_agent", return_value=("busy", {})):
            self.assertEqual(self.links.report("ceo", "hisobot ber"), (502, {"error": "busy"}))
        with mock.patch.object(server, "call_agent", side_effect=AssertionError("tarmoqqa chiqmasin")):
            self.assertEqual(self.links.report("ceo", "holat")[0], 200)
            self.assertIn("Buyruq yoki savolni", self.links.report("ceo", "yordam")[1]["reply"])

    def test_unlinked_and_unreachable(self):
        self.links.results["muhtasham"] = ("denied", {}, server.time.monotonic())
        self.assertEqual(self.links.report("ceo", "holat"), (502, {"error": "denied"}))
        empty = server.AgentLinks(Path(tempfile.mkdtemp()) / "office.env")
        self.assertEqual(empty.report("ceo", "holat"), (409, {"error": "off"}))


if __name__ == "__main__":
    unittest.main()
