"""Add board games to the DUEL list pool."""

from alembic import op

revision = "0020_board_games_category"
down_revision = "0019_rename_duel_lists"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        INSERT INTO category (name, active) VALUES ('Gry planszowe', true)
        ON CONFLICT (name) DO UPDATE SET active = true
    """)
    op.execute("""
        INSERT INTO duel_category (category_id, type)
        SELECT id, 'LIST' FROM category WHERE name = 'Gry planszowe'
        ON CONFLICT (category_id) DO NOTHING
    """)


def downgrade() -> None:
    op.execute("UPDATE category SET active = false WHERE name = 'Gry planszowe'")
