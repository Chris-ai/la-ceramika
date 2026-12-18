"""Retire the spoken football club category from DUEL."""

from alembic import op

revision = "0023_retire_football_clubs"
down_revision = "0022_update_duel_lists"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE category SET active = false WHERE name = 'Kluby piłkarskie'")


def downgrade() -> None:
    op.execute("UPDATE category SET active = true WHERE name = 'Kluby piłkarskie'")
