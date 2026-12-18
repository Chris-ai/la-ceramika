"""Replace selected DUEL list categories."""

from alembic import op

revision = "0018_replace_duel_list"
down_revision = "0017_duel_list_categories"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        UPDATE category SET name = CASE name
            WHEN 'Filmy animowane' THEN 'Postacie fikcyjne'
            WHEN 'Imiona żeńskie' THEN 'Przedmioty na literę P'
            WHEN 'Kuchenne przybory' THEN 'Znaki zodiaku'
        END
        WHERE name IN ('Filmy animowane', 'Imiona żeńskie', 'Kuchenne przybory')
    """)
    op.execute("""
        UPDATE category SET active = false
        WHERE name IN ('Postacie z Harry’ego Pottera', 'Imiona męskie')
    """)


def downgrade() -> None:
    op.execute("""
        UPDATE category SET name = CASE name
            WHEN 'Postacie fikcyjne' THEN 'Filmy animowane'
            WHEN 'Przedmioty na literę P' THEN 'Imiona żeńskie'
            WHEN 'Znaki zodiaku' THEN 'Kuchenne przybory'
        END
        WHERE name IN ('Postacie fikcyjne', 'Przedmioty na literę P', 'Znaki zodiaku')
    """)
    op.execute("""
        UPDATE category SET active = true
        WHERE name IN ('Postacie z Harry’ego Pottera', 'Imiona męskie')
    """)
