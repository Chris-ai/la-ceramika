"""Rename five DUEL categories for the list mode."""

import sqlalchemy as sa
from alembic import op

revision = "0019_rename_duel_lists"
down_revision = "0018_replace_duel_list"
branch_labels = None
depends_on = None

RENAMES = (
    ("Seriale", "Bogowie z mitologii greckiej"),
    ("Celebryci i influencerzy", "Królowe Polski"),
    ("Rzeczy, które można otworzyć", "Rasy psów"),
    ("Rzeczy, które mają przyciski", "Rodzaje kart"),
    ("Miasta w województwie podlaskim", "Stolice Europy"),
)


def rename_category(previous: str, replacement: str) -> None:
    op.execute(
        sa.text("UPDATE category SET name = :replacement WHERE name = :previous")
        .bindparams(sa.bindparam("replacement", replacement, type_=sa.String()),
                    sa.bindparam("previous", previous, type_=sa.String()))
    )


def upgrade() -> None:
    for previous, replacement in RENAMES:
        rename_category(previous, replacement)


def downgrade() -> None:
    for previous, replacement in RENAMES:
        rename_category(replacement, previous)
