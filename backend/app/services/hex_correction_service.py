from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Duel, Game, GameHex, GameTeam
from app.schemas import HexCorrection
from app.services.active_game_service import touch_game
from app.services.challenge_service import reset_challenges
from app.services.duel_service import apply_duel_result, draw_duel
from app.services.game_service import get_game, update_territory_finish


def _context(session: Session, game_id: UUID, hex_id: UUID, *, lock: bool = False):
    game = session.get(Game, game_id, with_for_update=lock)
    target = session.get(GameHex, hex_id)
    if game is None or target is None or target.game_id != game_id:
        raise HTTPException(404, "Nie znaleziono gry lub heksa.")
    if game.final_statistics is not None or game.status not in {"ACTIVE", "FINISHED"} or target.status != "ACTIVE" or target.owner_team_id is None:
        raise HTTPException(409, "Możesz poprawić tylko zajęte pole w bieżącej grze.")
    if game.active_challenge_id or session.scalar(select(Duel.id).where(
        Duel.game_id == game.id, Duel.status.in_(("INTRO", "ACTIVE")),
    ).limit(1)):
        raise HTTPException(409, "Najpierw dokończ rozpoczęte wyzwanie lub pojedynek.")
    latest = session.scalar(select(Duel).where(
        Duel.game_id == game.id, Duel.target_hex_id == target.id, Duel.status == "FINISHED",
    ).order_by(Duel.finished_at.desc(), Duel.id.desc()).limit(1))
    was_base = session.scalar(select(Duel.id).where(
        Duel.game_id == game.id, Duel.target_hex_id == target.id, Duel.target_was_base.is_(True),
    ).limit(1))
    can_neutralize = not (target.is_base or was_base)
    correction = game.duel_correction
    duel = latest if (
        latest and correction and correction["duel_id"] == str(latest.id)
        and latest.finished_at == game.last_activity_at
    ) else None
    return game, target, can_neutralize, duel


def hex_correction_options(session: Session, game_id: UUID, hex_id: UUID) -> dict:
    _, _, can_neutralize, duel = _context(session, game_id, hex_id)
    return {
        "canNeutralize": can_neutralize,
        "duelId": duel.id if duel else None,
        "teamIds": [duel.attacker_team_id, duel.defender_team_id] if duel else [],
    }


def correct_hex(session: Session, game_id: UUID, hex_id: UUID, request: HexCorrection) -> Game:
    game, target, can_neutralize, duel = _context(session, game_id, hex_id, lock=True)
    if request.action == "NEUTRALIZE":
        if not can_neutralize:
            raise HTTPException(409, "Bazy nie można zmienić w szare pole.")
        if request.ownerTeamId != target.owner_team_id:
            raise HTTPException(409, "Właściciel pola się zmienił. Wybierz pole ponownie.")
        target.owner_team_id = None
        reset_challenges(session, game, target)
        if game.status == "FINISHED":
            update_territory_finish(game)
        game.duel_correction = None
        touch_game(game)
    else:
        if duel is None or request.duelId != duel.id:
            raise HTTPException(409, "Korekta jest dostępna tylko przed kolejnym ruchem.")
        if request.action == "AWARD" and request.winnerTeamId not in {duel.attacker_team_id, duel.defender_team_id}:
            raise HTTPException(422, "Wybierz drużynę, która uczestniczyła w pojedynku.")
        if request.action == "AWARD" and request.winnerTeamId == duel.winner_team_id:
            return get_game(session, game_id)

        before = game.duel_correction
        attacker = session.get(GameTeam, duel.attacker_team_id)
        defender = session.get(GameTeam, duel.defender_team_id)
        for team in (attacker, defender):
            previous = before["teams"][str(team.id)]
            team.status = previous["status"]
            team.streak = previous["streak"]
            team.bonus_moves = previous["bonus_moves"]
            team.captured_hexes = previous.get("captured_hexes", 0)
            team.consecutive_wins = previous.get("consecutive_wins", 0)
            team.longest_win_streak = previous.get("longest_win_streak", 0)
        tiles = list(session.scalars(select(GameHex).where(
            GameHex.id.in_([UUID(tile_id) for tile_id in before["defender_hexes"]]),
        )))
        for tile in tiles:
            tile.owner_team_id = defender.id
            tile.is_base = before["defender_hexes"][str(tile.id)]
        game.base_move_used = before["base_move_used"]
        game.status = "ACTIVE"
        game.finished_at = None
        session.flush()

        if request.action == "REMATCH":
            draw_duel(session, game, target, attacker, defender, exclude_category_id=duel.category_id)
            duel.status = "CANCELLED"
            duel.winner_team_id = None
            game.duel_correction = None
            touch_game(game)
        else:
            apply_duel_result(session, game, duel, target, attacker, defender, request.winnerTeamId)

    session.commit()
    return get_game(session, game_id)
