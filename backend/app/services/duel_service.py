import random
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.services.active_game_service import touch_game
from app.models import (
    Category,
    Content,
    Duel,
    DuelCategory,
    DuelItem,
    DuelItemUsage,
    Game,
    GameHex,
    GameTeam,
)
from app.services.duel_image_service import fetch_proxied_image, resolve_image
from app.services.game_service import get_game, neighbors, serialize_game
from app.services.game_statistics_service import record_move
from app.services.territory_service import capture_enemy_hex


LIST_ANSWERS = {
    "Rasy psów": (
        "Owczarek niemiecki, owczarek belgijski, border collie, owczarek australijski, labrador retriever, "
        "golden retriever, jamnik, beagle, dalmatyńczyk, chihuahua, yorkshire terrier, maltańczyk, "
        "shih tzu, pudel, mops, buldog francuski, buldog angielski, bokser, doberman, rottweiler, "
        "dog niemiecki, bernardyn, berneński pies pasterski, husky syberyjski, alaskan malamute, "
        "samojed, akita, shiba inu, corgi pembroke, sznaucer miniaturowy, cocker spaniel angielski, "
        "cavalier king charles spaniel, jack russell terrier, west highland white terrier, "
        "boston terrier, bichon frisé, chart afgański, greyhound, whippet, chow chow, shar pei"
    ),
    "Rodzaje gier karcianych": (
        "Makao, wojna, remik, tysiąc, brydż, poker, blackjack, bakarat, kierki, wist, kanasta, "
        "piotruś, kuku, oszust, kent, skat, cribbage, euchre, "
        "gin rummy, Uno, Phase 10, Sabotażysta, Eksplodujące kotki, Pasjans Klondike"
    ),
    "Znaki zodiaku": "Baran, Byk, Bliźnięta, Rak, Lew, Panna, Waga, Skorpion, Strzelec, Koziorożec, Wodnik, Ryby",
    "Bogowie z mitologii greckiej": (
        "Zeus, Hera, Posejdon, Demeter, Atena, Apollo, Artemida, Ares, Afrodyta, Hefajstos, Hermes, "
        "Dionizos, Hestia, Hades, Persefona, Hekate, Helios, Selene, Eos, Eros, Pan, Nike, Nemezis, "
        "Iris, Hebe, Asklepios, Tyche, Hypnos, Tanatos, Gaja, Uranos, Kronos, Rea"
    ),
    "Królowie Polski": (
        "Bolesław I Chrobry, Mieszko II Lambert, Bolesław II Śmiały (Szczodry), Przemysł II, Wacław II, "
        "Władysław I Łokietek, Kazimierz III Wielki, Ludwik Węgierski, Jadwiga Andegaweńska, "
        "Władysław II Jagiełło, Władysław III Warneńczyk, Kazimierz IV Jagiellończyk, Jan I Olbracht, "
        "Aleksander Jagiellończyk, Zygmunt I Stary, Zygmunt II August, Henryk Walezy, Anna Jagiellonka, "
        "Stefan Batory, Zygmunt III Waza, Władysław IV Waza, Jan II Kazimierz Waza, "
        "Michał Korybut Wiśniowiecki, Jan III Sobieski, August II Mocny, Stanisław Leszczyński, "
        "August III Sas, Stanisław August Poniatowski"
    ),
    "Stolice Europy": (
        "Amsterdam, Andora (Andorra la Vella), Ankara, Ateny, Belgrad, Berlin, Berno, Bratysława, "
        "Bruksela, Budapeszt, Bukareszt, Dublin, Helsinki, Kijów, Kiszyniów, Kopenhaga, Lizbona, "
        "Londyn, Lublana, Luksemburg, Madryt, Mińsk, Monako, Moskwa, Nikozja, Oslo, Paryż, Podgorica, "
        "Praga, Prisztina, Reykjavík, Ryga, Rzym, San Marino, Sarajewo, Skopje, Sofia, Sztokholm, "
        "Tallinn, Tirana, Vaduz, Valletta, Warszawa, Watykan, Wiedeń, Wilno, Zagrzeb"
    ),
}


def serialize_duel(session: Session, duel: Duel) -> dict:
    attacker = session.get(GameTeam, duel.attacker_team_id)
    defender = session.get(GameTeam, duel.defender_team_id)
    category = session.get(Category, duel.category_id)
    payload = {
        "id": duel.id,
        "gameId": duel.game_id,
        "targetHexId": duel.target_hex_id,
        "type": duel.type,
        "status": duel.status,
        "category": category.name,
        "attacker": {"id": attacker.id, "color": attacker.color, "avatar": attacker.avatar},
        "defender": {"id": defender.id, "color": defender.color, "avatar": defender.avatar},
        "winnerTeamId": duel.winner_team_id,
        "prompt": None,
        "contentId": duel.content_id,
    }
    if duel.type == "LIST" and (answers := LIST_ANSWERS.get(category.name)):
        payload["prompt"] = {"imageUrl": None, "answer": answers, "attribution": None}
    if duel.type == "IDENTIFY" and duel.content_id:
        item = session.get(DuelItem, duel.content_id)
        duel_category = session.get(DuelCategory, duel.category_id)
        image = resolve_image(category.name, item.prompt, duel_category.image_prefix) if item and item.prompt_type == "IMAGE" else None
        if item and item.prompt_type == "TEXT":
            payload["prompt"] = {"text": item.prompt, "imageUrl": None, "answer": item.answer, "attribution": None}
        if item and image:
            image_url = image["imageUrl"]
            if image_url == "PROXY":
                image_url = f"/games/{duel.game_id}/duels/{duel.id}/prompt-image?content_id={item.content_id}"
            payload["prompt"] = {
                "imageUrl": image_url,
                "answer": item.answer,
                "attribution": image["attribution"],
            }
    return payload


def _available_identify_items(session: Session, game_id: UUID, category_id: int) -> list[DuelItem]:
    used = select(DuelItemUsage.content_id).where(DuelItemUsage.game_id == game_id)
    items = list(
        session.scalars(
            select(DuelItem)
            .join(Content, Content.id == DuelItem.content_id)
            .where(
                DuelItem.duel_category_id == category_id,
                Content.active.is_(True),
                DuelItem.content_id.not_in(used),
            )
        )
    )
    random.shuffle(items)
    return items


def _assign_working_item(
    session: Session, duel: Duel, category_name: str, image_prefix: str | None,
) -> bool:
    for item in _available_identify_items(session, duel.game_id, duel.category_id):
        if item.prompt_type != "TEXT" and resolve_image(category_name, item.prompt, image_prefix) is None:
            continue
        duel.content_id = item.content_id
        session.add(DuelItemUsage(game_id=duel.game_id, content_id=item.content_id))
        return True
    return False


def _is_current_turn_duel(session: Session, duel: Duel, game: Game) -> bool:
    target = session.get(GameHex, duel.target_hex_id)
    return bool(
        game.status == "ACTIVE"
        and game.current_team_id == duel.attacker_team_id
        and target is not None
        and target.game_id == game.id
        and target.status == "ACTIVE"
        and target.owner_team_id == duel.defender_team_id
    )


def _cancel_stale_duel(session: Session, duel: Duel) -> None:
    duel.status = "CANCELLED"
    duel.finished_at = datetime.now(timezone.utc)
    session.commit()


def create_duel(session: Session, game_id: UUID, target_hex_id: UUID) -> Duel:
    game = get_game(session, game_id, lock=True)
    target = session.get(GameHex, target_hex_id)
    if game is None or target is None or target.game_id != game.id:
        raise HTTPException(404, "Nie znaleziono gry lub heksa.")
    if game.status != "ACTIVE" or target.status != "ACTIVE" or target.owner_team_id is None:
        raise HTTPException(409, "Na tym heksie nie można rozpocząć pojedynku.")
    if game.active_challenge_id:
        raise HTTPException(409, "Najpierw dokończ rozpoczęte wyzwanie.")
    attacker = session.get(GameTeam, game.current_team_id)
    defender = session.get(GameTeam, target.owner_team_id)
    if attacker is None or defender is None or attacker.id == defender.id:
        raise HTTPException(409, "Pojedynek wymaga terytorium innej drużyny.")
    if game.base_move_used and attacker.bonus_moves <= 0:
        raise HTTPException(409, "Drużyna nie ma już dostępnych ruchów w tej turze.")
    attacker_coords = set(session.execute(select(GameHex.q, GameHex.r).where(
        GameHex.game_id == game.id, GameHex.owner_team_id == attacker.id, GameHex.status == "ACTIVE",
    )).all())
    if not any(point in attacker_coords for point in neighbors((target.q, target.r))):
        raise HTTPException(409, "Heks nie sąsiaduje z terytorium aktywnej drużyny.")
    active = current_duel(session, game.id)
    if active is not None:
        if active.target_hex_id == target_hex_id:
            return active
        raise HTTPException(409, "W tej grze trwa już pojedynek.")
    duel = draw_duel(session, game, target, attacker, defender)
    touch_game(game)
    session.commit()
    session.refresh(duel)
    return duel


def draw_duel(
    session: Session, game: Game, target: GameHex, attacker: GameTeam, defender: GameTeam,
    *, exclude_category_id: int | None = None,
) -> Duel:
    categories = (
        select(DuelCategory, Category).join(Category, Category.id == DuelCategory.category_id)
        .where(Category.active.is_(True))
    )
    if exclude_category_id is not None:
        categories = categories.where(DuelCategory.category_id != exclude_category_id)
    candidates = list(session.execute(categories.where(DuelCategory.type.in_(("LIST", "IDENTIFY")))))
    if not candidates:
        raise HTTPException(409, "Brak aktywnej kategorii dla pojedynku.")

    counts = dict(session.execute(
        select(Duel.category_id, func.count()).where(
            Duel.game_id == game.id,
            or_(Duel.started_at.is_not(None), Duel.status == "FINISHED"),
        ).group_by(Duel.category_id)
    ).tuples().all())
    # Repeat LIST categories only after exhausting the unused IDENTIFY prompts.
    preferred_type = "IDENTIFY" if random.random() < 0.25 else "LIST"
    random.shuffle(candidates)
    candidates.sort(key=lambda pair: (
        pair[0].type == "LIST" and counts.get(pair[0].category_id, 0) > 0,
        counts.get(pair[0].category_id, 0),
        pair[0].type != preferred_type,
    ))

    for duel_category, category in candidates:
        duel = Duel(
            game_id=game.id,
            target_hex_id=target.id,
            target_was_base=target.is_base,
            attacker_team_id=attacker.id,
            defender_team_id=defender.id,
            category_id=duel_category.category_id,
            type=duel_category.type,
            status="INTRO",
        )
        if duel.type == "LIST" or _assign_working_item(session, duel, category.name, duel_category.image_prefix):
            session.add(duel)
            return duel
    raise HTTPException(409, "Brak dostępnych haseł w aktywnych kategoriach DUEL.")


def next_duel_prompt(session: Session, game_id: UUID, duel_id: UUID, previous_content_id: UUID | None = None) -> Duel | None:
    game = session.get(Game, game_id, with_for_update=True)
    if game is None or game.status != "ACTIVE":
        raise HTTPException(409, "Gra nie jest aktywna.")
    duel = session.get(Duel, duel_id)
    if duel is None or duel.game_id != game_id:
        raise HTTPException(404, "Nie znaleziono pojedynku.")
    if duel.type != "IDENTIFY" or duel.status != "ACTIVE":
        raise HTTPException(409, "Następny obraz jest dostępny tylko w aktywnym DUEL IDENTIFY.")
    if previous_content_id is not None and duel.content_id != previous_content_id:
        return duel
    category = session.get(Category, duel.category_id)
    duel_category = session.get(DuelCategory, duel.category_id)
    if not _assign_working_item(session, duel, category.name, duel_category.image_prefix):
        return None
    touch_game(game)
    session.commit()
    session.refresh(duel)
    return duel


def duel_prompt_image(session: Session, game_id: UUID, duel_id: UUID, content_id: UUID | None = None) -> tuple[bytes, str] | None:
    duel = session.get(Duel, duel_id)
    if duel is None or duel.game_id != game_id or duel.type != "IDENTIFY" or not duel.content_id:
        return None
    requested_id = content_id or duel.content_id
    if requested_id != duel.content_id and not session.get(DuelItemUsage, (game_id, requested_id)):
        return None
    item = session.get(DuelItem, requested_id)
    if item is None or item.duel_category_id != duel.category_id or item.prompt_type != "IMAGE":
        return None
    category = session.get(Category, duel.category_id)
    return fetch_proxied_image(category.name, item.prompt) if item and category else None


def current_duel(session: Session, game_id: UUID) -> Duel | None:
    duel = session.scalar(select(Duel).where(
        Duel.game_id == game_id, Duel.status.in_(("INTRO", "ACTIVE")),
    ).order_by(Duel.created_at.desc()).limit(1))
    if duel is None:
        return None
    game = session.get(Game, game_id)
    if game is None or not _is_current_turn_duel(session, duel, game):
        _cancel_stale_duel(session, duel)
        return None
    return duel


def start_duel(session: Session, game_id: UUID, duel_id: UUID) -> Duel:
    game = session.get(Game, game_id, with_for_update=True)
    if game is None or game.status != "ACTIVE":
        raise HTTPException(409, "Gra nie jest aktywna.")
    duel = session.get(Duel, duel_id)
    if duel is None or duel.game_id != game_id:
        raise HTTPException(404, "Nie znaleziono pojedynku.")
    if duel.status == "ACTIVE" and _is_current_turn_duel(session, duel, game):
        return duel
    if duel.status != "INTRO":
        raise HTTPException(409, "Pojedynek nie czeka na rozpoczęcie.")
    duel.status = "ACTIVE"
    duel.started_at = datetime.now(timezone.utc)
    touch_game(game)
    session.commit()
    session.refresh(duel)
    return duel


def finish_duel(session: Session, game_id: UUID, duel_id: UUID, winner_team_id: UUID) -> tuple[Duel, Game]:
    game = session.get(Game, game_id, with_for_update=True, populate_existing=True)
    duel = session.get(Duel, duel_id, populate_existing=True)
    if duel is None or duel.game_id != game_id:
        raise HTTPException(404, "Nie znaleziono pojedynku.")
    if duel.status == "FINISHED" and duel.winner_team_id == winner_team_id:
        return duel, get_game(session, game_id)
    if duel.status != "ACTIVE":
        raise HTTPException(409, "Pojedynek nie jest aktywny.")
    if winner_team_id not in {duel.attacker_team_id, duel.defender_team_id}:
        raise HTTPException(422, "Zwycięzca nie uczestniczy w tym pojedynku.")
    if game is None or game.status != "ACTIVE":
        raise HTTPException(409, "Gra nie jest aktywna.")
    attacker = session.get(GameTeam, duel.attacker_team_id)
    defender = session.get(GameTeam, duel.defender_team_id)
    target = session.get(GameHex, duel.target_hex_id)
    if not _is_current_turn_duel(session, duel, game):
        raise HTTPException(409, "Tura drużyny atakującej już się zmieniła.")
    duel.target_was_base = target.is_base
    game.duel_correction = {
        "duel_id": str(duel.id),
        "base_move_used": game.base_move_used,
        "teams": {
            str(team.id): {
                "status": team.status, "streak": team.streak, "bonus_moves": team.bonus_moves,
                "captured_hexes": team.captured_hexes, "consecutive_wins": team.consecutive_wins,
                "longest_win_streak": team.longest_win_streak,
            }
            for team in (attacker, defender)
        },
        "defender_hexes": {
            str(tile.id): tile.is_base
            for tile in session.scalars(select(GameHex).where(
                GameHex.game_id == game.id, GameHex.owner_team_id == defender.id, GameHex.status == "ACTIVE",
            ))
        },
    }
    apply_duel_result(session, game, duel, target, attacker, defender, winner_team_id)
    session.commit()
    return duel, get_game(session, game.id)


def apply_duel_result(
    session: Session, game: Game, duel: Duel, target: GameHex, attacker: GameTeam, defender: GameTeam,
    winner_team_id: UUID,
) -> None:
    using_bonus = game.base_move_used
    if using_bonus:
        if attacker.bonus_moves <= 0:
            raise HTTPException(409, "Brak ruchu do rozliczenia pojedynku.")
        attacker.bonus_moves -= 1
    else:
        game.base_move_used = True
    attacker_won = winner_team_id == attacker.id
    if not using_bonus:
        if attacker_won:
            attacker.streak += 1
            if attacker.streak >= game.streak_to_bonus:
                attacker.bonus_moves = min(2, attacker.bonus_moves + 1)
                attacker.streak = 0
        else:
            attacker.streak = 0
    captured = capture_enemy_hex(session, game, target, attacker, defender) if attacker_won else 0
    record_move(attacker, attacker_won, captured)
    duel.status = "FINISHED"
    duel.winner_team_id = winner_team_id
    duel.finished_at = datetime.now(timezone.utc)
    game.last_activity_at = duel.finished_at
