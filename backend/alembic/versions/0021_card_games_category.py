"""Add card games to the DUEL list pool."""

from alembic import op

revision = "0021_card_games_category"
down_revision = "0020_board_games_category"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        INSERT INTO category (name, active) VALUES ('Rodzaje gier karcianych', true)
        ON CONFLICT (name) DO UPDATE SET active = true
    """)
    op.execute("""
        INSERT INTO duel_category (category_id, type)
        SELECT id, 'LIST' FROM category WHERE name = 'Rodzaje gier karcianych'
        ON CONFLICT (category_id) DO NOTHING
    """)


def downgrade() -> None:
    op.execute("UPDATE category SET active = false WHERE name = 'Rodzaje gier karcianych'")
