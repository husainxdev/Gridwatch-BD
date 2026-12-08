"""Index normalized area names and search aliases for autocomplete."""

from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute(r"""
        CREATE FUNCTION area_suggest_normalize(input text)
        RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
        AS $function$
            WITH cleaned AS (
                SELECT trim(regexp_replace(
                    lower(translate(normalize(input, NFKC), U&'০১২৩৪৫৬৭৮৯\200C\200D', '0123456789')),
                    '[^[:alnum:]ঀ-৿]+', ' ', 'g'
                )) AS label
            ), ward_word AS (
                SELECT regexp_replace(
                    regexp_replace(label, normalize('ওয়ার্ড', NFKC) || '|ওয়ার্ড|ওয়ারড', 'ward', 'g'),
                    '\m(silet|silhet|sylhet)\M', 'sylhet', 'g'
                ) AS label FROM cleaned
            ), ward_order AS (
                SELECT regexp_replace(
                    label, '\m([0-9]+) (নম্বর |নং )?ward\M', 'ward \1', 'g'
                ) AS label FROM ward_word
            )
            SELECT regexp_replace(label, '\m0+([0-9]+)\M', '\1', 'g') FROM ward_order
        $function$;
    """)
    op.execute(r"""
        CREATE FUNCTION area_suggest_document(name_bn text, name_en text, aliases jsonb)
        RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
        AS $function$
            SELECT concat_ws(' | ',
                public.area_suggest_normalize(name_bn),
                public.area_suggest_normalize(name_en),
                (SELECT string_agg(public.area_suggest_normalize(value), ' | ' ORDER BY n)
                 FROM jsonb_array_elements_text(aliases) WITH ORDINALITY AS a(value,n))
            )
        $function$;
    """)
    op.execute("""
        CREATE INDEX ix_location_suggestion_trgm
        ON locations USING gin (area_suggest_document(name_bn, name_en, aliases) gin_trgm_ops)
        WHERE verification_status = 'verified'
    """)


def downgrade():
    op.drop_index("ix_location_suggestion_trgm", table_name="locations")
    op.execute("DROP FUNCTION area_suggest_document(text, text, jsonb)")
    op.execute("DROP FUNCTION area_suggest_normalize(text)")
