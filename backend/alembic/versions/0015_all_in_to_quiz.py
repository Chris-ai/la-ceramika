"""Move ALL IN questions to the ABCD quiz pool."""
from alembic import op

revision = "0015_all_in_to_quiz"
down_revision = "0014_game_statistics"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Keep content IDs so questions already shown still count as used that evening.
    op.execute("""
        INSERT INTO quiz_question (content_id, category_id, type, question)
        SELECT content_id, category_id, 'ABCD', question FROM all_in
    """)
    op.execute("""
        INSERT INTO quiz_option (question_id, text, is_correct)
        SELECT all_in_id, text, is_correct FROM all_in_option ORDER BY id
    """)
    op.execute("UPDATE content SET type = 'QUIZ' WHERE type = 'ALL_IN'")

    # Keep challenge IDs and status for burned slots and pending resurrection attempts.
    op.execute("""
        UPDATE hex_challenge
        SET gamble_type = 'ROULETTE', content_id = NULL
        WHERE gamble_type = 'ALL_IN'
    """)
    op.drop_table("all_in_option")
    op.drop_table("all_in")


def downgrade() -> None:
    raise NotImplementedError("The original ALL IN content assignments cannot be reconstructed.")
