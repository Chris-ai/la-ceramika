"""Store the Cloudflare R2 prefix for image categories."""

import sqlalchemy as sa
from alembic import op

revision = "0016_duel_image_categories"
down_revision = "0015_all_in_to_quiz"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("duel_category", sa.Column("image_prefix", sa.String(120), nullable=True))


def downgrade() -> None:
    op.drop_column("duel_category", "image_prefix")
