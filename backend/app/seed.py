import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models import (
    Category, Content, DuelCategory, DuelItem, MoreLess,
    QuizOption, QuizQuestion, RushTask,
)

SEED_DIR = Path(__file__).resolve().parents[1] / "seeds"


def load(name: str) -> dict:
    return json.loads((SEED_DIR / name).read_text(encoding="utf-8-sig"))


def seed_duel_identify_items(session: Session) -> int:
    legacy = load("la_ceramica_duel_identify_items.json")
    catalog = [
        (name, "IMAGE", None, {prompt: answer for answer, prompt in items.items()})
        for name, items in legacy.items()
    ]
    catalog.extend([
        ("Absolutne kino", "IMAGE", "absolute-cinema", load("duel_absolute-cinema.json")),
        ("Superbohaterowie – obrazki", "IMAGE", "superheroes", load("duel_superheroes.json")),
        ("Dzieła sztuki", "IMAGE", "works-of-art", load("duel_works-of-art.json")),
        ("Instrumenty", "IMAGE", "instruments", load("duel_instruments.json")),
        ("Rebusy", "TEXT", None, load("duel_rebuses.json")),
        ("Wisielec", "TEXT", None, load("duel_wisielec.json")),
    ])
    inserted = 0
    for category_name, prompt_type, image_prefix, desired in catalog:
        category = session.scalar(select(Category).where(Category.name == category_name))
        if category is None:
            category = Category(name=category_name, active=True)
            session.add(category)
            session.flush()
        duel_category = session.get(DuelCategory, category.id)
        if duel_category is None:
            duel_category = DuelCategory(category_id=category.id, type="IDENTIFY")
            session.add(duel_category)
        elif duel_category.type != "IDENTIFY":
            continue
        duel_category.image_prefix = image_prefix
        session.flush()
        existing = {
            item.prompt: item
            for item in session.scalars(
                select(DuelItem).where(DuelItem.duel_category_id == duel_category.category_id)
            )
        }
        for prompt, answer in desired.items():
            if prompt in existing:
                existing[prompt].answer = answer
                existing[prompt].prompt_type = prompt_type
                continue
            content = Content(type="DUEL", active=True)
            session.add(content)
            session.flush()
            session.add(
                DuelItem(
                    content_id=content.id,
                    duel_category_id=duel_category.category_id,
                    prompt_type=prompt_type,
                    prompt=prompt,
                    answer=answer,
                )
            )
            inserted += 1
    session.commit()
    return inserted


def seed_database(session: Session) -> dict[str, int]:
    if session.scalar(select(func.count()).select_from(Content)):
        return {"duel_items": seed_duel_identify_items(session)}

    categories: dict[str, Category] = {}

    def category(name: str) -> Category:
        if name not in categories:
            categories[name] = Category(name=name, active=True)
            session.add(categories[name])
            session.flush()
        return categories[name]

    counts = {"quiz": 0, "rush": 0, "more_less": 0, "duel_categories": 0}

    for item in load("la_ceramica_quiz_seed_final.json")["questions"]:
        content = Content(type="QUIZ", active=True)
        session.add(content)
        session.flush()
        question = QuizQuestion(content_id=content.id, category_id=category(item["category"]).id, type=item["type"], question=item["question"])
        session.add(question)
        session.flush()
        for option in item["options"]:
            session.add(QuizOption(
                question_id=content.id,
                text=option["text"],
                is_correct=option.get("is_correct"),
                correct_position=option.get("correct_position"),
            ))
        counts["quiz"] += 1

    for item in load("la_ceramica_rush_seed_final.json")["tasks"]:
        content = Content(type="RUSH", active=True)
        session.add(content)
        session.flush()
        session.add(RushTask(content_id=content.id, prompt=item["prompt"], required_count=item["required_count"], time_limit=item["time_limit"], answers=item["answers"]))
        counts["rush"] += 1

    more_less_data = load("la_ceramica_more_less_seed_final.json")
    inactive = set(more_less_data.get("inactive_until_verified", []))
    for index, item in enumerate(more_less_data["questions"], start=1):
        if item.get("correct_value") is None or item.get("reference_value") is None:
            continue
        content = Content(type="MORE_LESS", active=index not in inactive)
        session.add(content)
        session.flush()
        session.add(MoreLess(content_id=content.id, question=item["question"], correct_value=item["correct_value"], reference_value=item["reference_value"], unit=item.get("unit")))
        counts["more_less"] += 1

    duel = load("la_ceramica_duel_seed_final.json")
    for item in duel["list_categories"]:
        session.add(DuelCategory(category_id=category(item["name"]).id, type="LIST"))
        counts["duel_categories"] += 1
    for item in duel["identify_categories"]:
        session.add(DuelCategory(category_id=category(item["name"]).id, type="IDENTIFY"))
        counts["duel_categories"] += 1

    session.commit()
    counts["duel_items"] = seed_duel_identify_items(session)
    return counts


def main() -> None:
    with SessionLocal() as session:
        print(seed_database(session))


if __name__ == "__main__":
    main()
