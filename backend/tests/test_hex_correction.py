import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.session import engine
from app.models import Category, Duel, DuelCategory, Game, GameHex, GameTeam, HexChallenge, PlaySession
from app.schemas import HexCorrection
from app.services.active_game_service import touch_game
from app.services.duel_service import finish_duel
from app.services.game_service import serialize_game
from app.services.game_statistics_service import finish_manually, record_move
from app.services.hex_correction_service import correct_hex, hex_correction_options


class HexCorrectionTest(unittest.TestCase):
    def setUp(self):
        self.connection = engine.connect()
        self.transaction = self.connection.begin()
        self.session = Session(bind=self.connection, join_transaction_mode="create_savepoint")
        self.session.execute(update(Game).where(Game.status == "ACTIVE").values(status="ARCHIVED"))
        self.session.execute(update(Category).values(active=False))
        party = PlaySession()
        self.session.add(party)
        self.session.flush()
        self.game = Game(play_session_id=party.id, win_condition="ELIMINATION", resurrection_enabled=True)
        self.session.add(self.game)
        self.session.flush()
        self.attacker = GameTeam(game_id=self.game.id, name="A", color="#123456", avatar="owl", turn_order=1, streak=2)
        self.defender = GameTeam(game_id=self.game.id, name="B", color="#654321", avatar="rocket", turn_order=2,
                                 streak=1, bonus_moves=1)
        self.session.add_all((self.attacker, self.defender))
        self.session.flush()
        self.game.current_team_id = self.attacker.id
        self.attacker_base = self.add_hex(1, -1, self.attacker, base=True)
        self.defender_base = self.add_hex(0, 0, self.defender, base=True)
        self.bridge = self.add_hex(1, 0, self.defender)
        self.island = self.add_hex(2, 0, self.defender)
        self.categories = []
        for _ in range(2):
            category = Category(name=str(uuid4()))
            self.session.add(category)
            self.session.flush()
            self.session.add(DuelCategory(category_id=category.id, type="LIST"))
            self.categories.append(category.id)

    def tearDown(self):
        self.session.close()
        self.transaction.rollback()
        self.connection.close()

    def add_hex(self, q, r, owner, *, base=False):
        tile = GameHex(game_id=self.game.id, q=q, r=r, owner_team_id=owner.id, is_base=base)
        self.session.add(tile)
        self.session.flush()
        return tile

    def win(self, tile):
        duel = Duel(game_id=self.game.id, target_hex_id=tile.id, attacker_team_id=self.attacker.id,
                    defender_team_id=self.defender.id, category_id=self.categories[0], type="LIST", status="ACTIVE")
        self.session.add(duel)
        self.session.flush()
        return finish_duel(self.session, self.game.id, duel.id, self.attacker.id)[0]

    def test_corrected_base_capture_restores_teams_territory_and_game(self):
        duel = self.win(self.defender_base)
        self.assertEqual(self.game.status, "FINISHED")
        self.assertIsNone(self.game.final_statistics)
        self.assertFalse(hex_correction_options(self.session, self.game.id, self.defender_base.id)["canNeutralize"])

        updated = correct_hex(self.session, self.game.id, self.defender_base.id, HexCorrection(
            action="AWARD", duelId=duel.id, winnerTeamId=self.defender.id,
        ))

        self.assertEqual(updated.status, "ACTIVE")
        self.assertIsNone(updated.finished_at)
        self.assertTrue(updated.base_move_used)
        self.assertTrue(self.defender_base.is_base)
        self.assertEqual(self.island.owner_team_id, self.defender.id)
        self.assertEqual((self.defender.status, self.defender.streak, self.defender.bonus_moves), ("ACTIVE", 1, 1))
        self.assertEqual((self.attacker.streak, self.attacker.bonus_moves), (0, 0))
        self.assertEqual((self.attacker.captured_hexes, self.attacker.longest_win_streak), (0, 0))

    def test_rematch_restores_cut_territory_and_draws_a_different_category(self):
        duel = self.win(self.bridge)
        self.assertEqual(self.island.owner_team_id, self.attacker.id)
        self.assertEqual(self.attacker.captured_hexes, 2)
        correct_hex(self.session, self.game.id, self.bridge.id, HexCorrection(action="REMATCH", duelId=duel.id))
        replay = self.session.scalar(select(Duel).where(Duel.game_id == self.game.id, Duel.status == "INTRO"))
        self.assertEqual(replay.category_id, self.categories[1])
        self.assertEqual(replay.target_hex_id, self.bridge.id)
        self.assertEqual(duel.status, "CANCELLED")
        self.assertEqual(self.island.owner_team_id, self.defender.id)
        self.assertFalse(self.game.base_move_used)
        self.assertEqual((self.attacker.streak, self.attacker.bonus_moves), (2, 0))
        self.assertEqual(self.attacker.captured_hexes, 0)

    def test_manual_end_saves_shared_places_and_counts_only_completed_duels(self):
        self.session.add(GameHex(game_id=self.game.id, q=3, r=0))
        self.attacker.consecutive_wins = 3
        self.attacker.longest_win_streak = 3
        self.win(self.bridge)
        self.island.owner_team_id = self.defender.id
        updated = finish_manually(self.session, self.game.id)
        result = serialize_game(updated)
        self.assertIsNone(result["winnerTeamId"])
        self.assertEqual(result["status"], "FINISHED")
        self.assertEqual([row["place"] for row in result["finalStatistics"]], [1, 1])
        self.assertEqual(result["finalStatistics"][0], {
            "teamId": str(self.attacker.id), "place": 1, "ownedHexes": 2, "duelWins": 1,
            "capturedHexes": 2, "longestStreak": 4,
        })
        self.assertEqual(self.attacker.streak, 0)
        self.assertEqual(finish_manually(self.session, self.game.id).final_statistics, updated.final_statistics)

    def test_recorded_streak_survives_bonus_award_and_retains_record_after_loss(self):
        for _ in range(4):
            record_move(self.attacker, True, captured_hexes=1)
        record_move(self.attacker, False)
        self.assertEqual((self.attacker.consecutive_wins, self.attacker.longest_win_streak), (0, 4))
        self.assertEqual(self.attacker.captured_hexes, 4)

    def test_later_move_expires_duel_correction_but_allows_neutralizing_a_normal_hex(self):
        duel = self.win(self.bridge)
        self.assertEqual(self.game.status, "FINISHED")
        self.session.expire_all()
        team_ids = [self.attacker.id, self.defender.id]
        self.assertEqual(hex_correction_options(self.session, self.game.id, self.bridge.id), {
            "canNeutralize": True, "duelId": duel.id, "teamIds": team_ids,
        })
        touch_game(self.game)
        self.session.flush()
        self.session.expire_all()
        options = hex_correction_options(self.session, self.game.id, self.bridge.id)
        self.assertEqual(options, {"canNeutralize": True, "duelId": None, "teamIds": []})
        with self.assertRaises(HTTPException):
            correct_hex(self.session, self.game.id, self.bridge.id, HexCorrection(action="REMATCH", duelId=duel.id))

        with patch("app.services.challenge_service.fresh_content", return_value=None):
            correct_hex(self.session, self.game.id, self.bridge.id, HexCorrection(
                action="NEUTRALIZE", ownerTeamId=self.attacker.id,
            ))
        self.assertIsNone(self.bridge.owner_team_id)
        self.assertEqual(self.bridge.status, "ACTIVE")
        self.assertEqual(self.game.status, "ACTIVE")
        challenge_types = set(self.session.scalars(select(HexChallenge.type).where(HexChallenge.hex_id == self.bridge.id)))
        self.assertEqual(challenge_types, {"QUIZ", "RUSH", "GAMBLE"})
