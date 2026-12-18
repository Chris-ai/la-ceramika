"""Update the pool of DUEL categories for the list mode."""

from alembic import op

revision = "0022_update_duel_lists"
down_revision = "0021_card_games_category"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE category SET name = 'Królowie Polski' WHERE name = 'Królowe Polski'")
    op.execute("""
        UPDATE category SET active = false
        WHERE name IN ('Państwa Europy', 'Przedmioty na literę P', 'Zawody', 'Stolice państw')
    """)


def downgrade() -> None:
    op.execute("UPDATE category SET name = 'Królowe Polski' WHERE name = 'Królowie Polski'")
    op.execute("""
        UPDATE category SET active = true
        WHERE name IN ('Państwa Europy', 'Przedmioty na literę P', 'Zawody', 'Stolice państw')
    """)
