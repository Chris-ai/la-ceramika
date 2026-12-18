import unittest
from uuid import uuid4

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app


class DuelLiveTest(unittest.TestCase):
    def test_reconnected_host_can_request_the_current_snapshot(self):
        url = f"/games/{uuid4()}/duel/live"
        request = {"kind": "REQUEST_SNAPSHOT"}
        with TestClient(app) as client, client.websocket_connect(f"{url}/screen") as screen:
            for remaining in (25_000, 20_000):
                with client.websocket_connect(f"{url}/host") as host:
                    host.send_json(request)
                    self.assertEqual(screen.receive_json(), request)
                    snapshot = {"kind": "SNAPSHOT", "snapshot": {"attackerMs": remaining}}
                    screen.send_json(snapshot)
                    self.assertEqual(host.receive_json(), snapshot)

    def test_denies_connections_from_other_browser_origins(self):
        url = f"/games/{uuid4()}/duel/live/host"
        with TestClient(app) as client, self.assertRaises(WebSocketDisconnect) as error:
            with client.websocket_connect(url, headers={"origin": "http://other.example"}):
                self.fail("Unexpected WebSocket connection")
        self.assertEqual(error.exception.code, 1008)

    def test_relays_host_commands_and_screen_snapshots_between_clients(self):
        url = f"/games/{uuid4()}/duel/live"
        duel_id = str(uuid4())
        with TestClient(app) as client, client.websocket_connect(f"{url}/host") as host:
            with client.websocket_connect(f"{url}/screen") as screen:
                request = {"kind": "REQUEST_SNAPSHOT"}
                host.send_json(request)
                self.assertEqual(screen.receive_json(), request)

                snapshot = {"kind": "SNAPSHOT", "snapshot": {"phase": "ACTIVE", "attackerMs": 20_000}}
                screen.send_json(snapshot)
                self.assertEqual(host.receive_json(), snapshot)

                host.send_json({**snapshot, "snapshot": {"phase": "RESULT"}})
                command = {"kind": "COMMAND", "command": "SWITCH", "duelId": duel_id}
                host.send_json(command)
                self.assertEqual(screen.receive_json(), command)

            self.assertEqual(host.receive_json(), {"kind": "SCREEN_DISCONNECTED"})
