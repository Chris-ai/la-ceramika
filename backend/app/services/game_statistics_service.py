from collections import Counter
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Duel, Game, GameTeam
from app.services.game_service import get_game


def record_move(team: GameTeam, won: bool, captured_hexes: int = 0) -> None:
    team.captured_hexes += captured_hexes
    team.consecutive_wins = team.consecutive_wins + 1 if won else 0
    team.longest_win_streak = max(team.longest_win_streak, team.consecutive_wins)


def finish_manually(session: Session, game_id: UUID) -> Game:
    game = get_game(session, game_id, lock=True)
    if game is None:
        raise HTTPException(404, "Nie znaleziono gry.")
    if game.final_statistics is not None:
        return game
    if game.status != "ACTIVE":
        raise HTTPException(409, "Możesz zakończyć tylko aktywną grę.")
    if game.active_challenge_id or game.resurrection_challenge_id or session.scalar(select(Duel.id).where(
        Duel.game_id == game.id, Duel.status.in_(("INTRO", "ACTIVE")),
    ).limit(1)):
        raise HTTPException(409, "Najpierw dokończ rozpoczęte wyzwanie lub pojedynek.")

    owned = Counter(tile.owner_team_id for tile in game.hexes if tile.status == "ACTIVE")
    duel_wins = Counter(session.scalars(select(Duel.winner_team_id).where(
        Duel.game_id == game.id, Duel.status == "FINISHED",
    )))
    teams = sorted(game.teams, key=lambda team: (-owned[team.id], team.turn_order))
    game.final_statistics = [
        {
            "teamId": str(team.id),
            "place": 1 + sum(owned[other.id] > owned[team.id] for other in teams),
            "ownedHexes": owned[team.id],
            "duelWins": duel_wins[team.id],
            "capturedHexes": team.captured_hexes,
            "longestStreak": team.longest_win_streak,
        }
        for team in teams
    ]
    game.status = "FINISHED"
    game.finished_at = datetime.now(timezone.utc)
    game.last_activity_at = game.finished_at
    game.duel_correction = None
    session.commit()
    return get_game(session, game_id)
