"""Rename the kitchen category and retire the original superhero category."""

from alembic import op

revision = "0017_duel_list_categories"
down_revision = "0016_duel_image_categories"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        UPDATE category SET name = 'Kuchenne przybory'
        WHERE name = 'Rzeczy, które znajdziesz w kuchni'
    """)
    op.execute("UPDATE category SET active = false WHERE name = 'Superbohaterowie'")


def downgrade() -> None:
    op.execute("""
        UPDATE category SET name = 'Rzeczy, które znajdziesz w kuchni'
        WHERE name = 'Kuchenne przybory'
    """)
    op.execute("UPDATE category SET active = true WHERE name = 'Superbohaterowie'")
