"""Store the state needed to correct the last duel."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0013_duel_correction"
down_revision = "0012_challenge_submission"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("game", sa.Column("duel_correction", JSONB(), nullable=True))
    op.add_column("duel", sa.Column("target_was_base", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("duel", "target_was_base")
    op.drop_column("game", "duel_correction")
