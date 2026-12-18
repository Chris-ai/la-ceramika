import json
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()
rooms: dict[UUID, dict[str, set[WebSocket]]] = {}
commands = ("START", "PASS", "SWITCH", "RETURN")


async def relay(peers: set[WebSocket], message: dict) -> None:
    for peer in tuple(peers):
        try:
            await peer.send_json(message)
        except (RuntimeError, OSError, WebSocketDisconnect):
            peers.discard(peer)


@router.websocket("/games/{game_id}/duel/live/{role}")
async def duel_live(socket: WebSocket, game_id: UUID, role: str) -> None:
    origin = socket.headers.get("origin")
    if role not in ("screen", "host") or (origin and urlsplit(origin).hostname != socket.url.hostname):
        await socket.close(code=1008)
        return
    await socket.accept()
    room = rooms.setdefault(game_id, {"screen": set(), "host": set()})
    room[role].add(socket)
    try:
        while True:
            raw = await socket.receive_text()
            if len(raw) > 16_384:
                await socket.close(code=1009)
                return
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                continue
            if not isinstance(message, dict):
                continue
            kind = message.get("kind")
            if role == "host":
                if kind == "REQUEST_SNAPSHOT" or (
                    kind == "COMMAND" and message.get("command") in commands
                    and isinstance(message.get("duelId"), str)
                ):
                    await relay(room["screen"], message)
            elif kind == "SNAPSHOT" and isinstance(message.get("snapshot"), dict):
                await relay(room["host"], message)
    except WebSocketDisconnect:
        pass
    finally:
        room[role].discard(socket)
        if role == "screen" and not room["screen"]:
            await relay(room["host"], {"kind": "SCREEN_DISCONNECTED"})
        if not room["screen"] and not room["host"]:
            rooms.pop(game_id, None)
