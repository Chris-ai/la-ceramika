"""Persist counters and the manual game summary."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0014_game_statistics"
down_revision = "0013_duel_correction"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("game", sa.Column("final_statistics", JSONB(), nullable=True))
    for column in ("captured_hexes", "consecutive_wins", "longest_win_streak"):
        op.add_column("game_team", sa.Column(column, sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    for column in ("longest_win_streak", "consecutive_wins", "captured_hexes"):
        op.drop_column("game_team", column)
    op.drop_column("game", "final_statistics")
