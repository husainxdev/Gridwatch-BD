"""Verified administrative area suggestions for the area picker."""

import re
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .api import loc_json
from .db import get_db
from .evidence_contracts import AreaSuggestions
from .models import Location
from .search_metrics import measured

router = APIRouter(prefix="/api/areas", tags=["area suggestions"])

# The same PostgreSQL functions normalize the query, candidate index and ranked aliases.
RANKED_SUGGESTIONS = text(r"""
    WITH RECURSIVE selected_path AS (
        SELECT id, parent_id, kind FROM locations WHERE id = :selected_area
        UNION
        SELECT node.id, node.parent_id, node.kind
        FROM locations node JOIN selected_path path ON node.id = path.parent_id
    ), candidates AS (
        SELECT id, parent_id, kind, name_bn, name_en, aliases
        FROM locations
        WHERE verification_status = 'verified'
          AND (
              area_suggest_document(name_bn, name_en, aliases) LIKE :contains
              OR (:fuzzy AND area_suggest_document(name_bn, name_en, aliases) %> :term)
              OR (:multiple AND NOT EXISTS (
                  SELECT 1 FROM unnest(CAST(:words AS text[])) AS word(value)
                  WHERE NOT (
                      area_suggest_document(name_bn, name_en, aliases)
                          LIKE '%' || word.value || '%'
                      OR (char_length(word.value) >= 4 AND
                          area_suggest_document(name_bn, name_en, aliases) %> word.value)
                  )
              ))
          )
          AND (
              :ward_pattern = '' OR
              area_suggest_document(name_bn, name_en, aliases) ~ :ward_pattern
          )
    )
    SELECT id, best.rank
    FROM candidates
    CROSS JOIN LATERAL (
        SELECT min(CASE
                   WHEN label = :term THEN 0
                   WHEN starts_with(label, :term) THEN 1
                   WHEN strpos(label, :term) > 0 THEN 2
                   WHEN :multiple AND NOT EXISTS (
                       SELECT 1 FROM unnest(CAST(:words AS text[])) AS word(value)
                       WHERE NOT (
                           word.value = ANY(string_to_array(label, ' '))
                           OR (char_length(word.value) >= 4 AND label %> word.value)
                       )
                   ) THEN 3
                   ELSE 4 END) AS rank,
               max(word_similarity(:term, label)) AS score,
               min(char_length(label)) AS shortest
        FROM (
            SELECT area_suggest_normalize(value) AS label
            FROM jsonb_array_elements_text(
                jsonb_build_array(name_bn, name_en) || aliases
            ) a(value)
            WHERE value IS NOT NULL
        ) names
    ) best
    ORDER BY best.rank,
             CASE WHEN :ward_pattern <> '' AND best.rank = 0
                       AND candidates.kind = 'ward'
                       AND candidates.parent_id IN (
                           SELECT id FROM selected_path WHERE kind = 'city_corporation'
                       )
                  THEN 0 ELSE 1 END,
             (starts_with(area_suggest_normalize(name_bn), :term) OR
              starts_with(area_suggest_normalize(coalesce(name_en, '')), :term)) DESC,
             best.score DESC, best.shortest, candidates.name_bn, id
    LIMIT :limit
""")

ANCESTORS = text("""
    WITH RECURSIVE parents AS (
        SELECT id AS origin, id, parent_id, ARRAY[id] AS seen, 0 AS depth
        FROM locations WHERE id = ANY(:ids)
        UNION ALL
        SELECT parents.origin, node.id, node.parent_id, seen || node.id, depth + 1
        FROM parents JOIN locations node ON node.id = parents.parent_id
        WHERE NOT node.id = ANY(seen)
    )
    SELECT origin, id FROM parents ORDER BY origin, depth DESC
""")


@router.get("/suggest", response_model=AreaSuggestions)
def suggest(
    q: str = Query("", max_length=100),
    limit: int = Query(8, ge=1, le=8),
    selected_area: uuid.UUID | None = None,
    db: Session = Depends(get_db),
):
    if not q.strip():
        return {"items": []}
    return measured(_lookup, q, limit, selected_area, db)


def _lookup(q, limit, selected_area, db):
    term = db.scalar(text("SELECT area_suggest_normalize(:query)"), {"query": q})
    if not term:
        return {"items": []}
    term = re.sub(r"\b(?:wadr|wrd|wa rd)\b", "ward", term)
    term = re.sub(r"\b([0-9]+) ward\b", r"ward \1", term)
    words = term.split()
    ward = re.search(r"\bward(?: [^0-9 ]+)* ([0-9]+)\b", term)
    matches = db.execute(
        RANKED_SUGGESTIONS,
        {
            "term": term,
            "contains": f"%{term}%",
            "fuzzy": len(term) >= 3,
            "words": words,
            "multiple": len(words) > 1,
            "ward_pattern": rf"\mward {ward[1]}\M" if ward else "",
            "limit": limit,
            "selected_area": selected_area,
        },
    ).all()
    if not matches:
        return {"items": []}
    chains = {row.id: [] for row in matches}
    for origin, identifier in db.execute(ANCESTORS, {"ids": list(chains)}):
        chains[origin].append(identifier)
    nodes = {
        row.id: loc_json(row)
        for row in db.scalars(
            select(Location).where(
                Location.id.in_({key for chain in chains.values() for key in chain})
            )
        )
    }
    return {
        "items": [
            {
                "area": nodes[row.id],
                "ancestors": [nodes[key] for key in chains[row.id][:-1]],
                "match": ("exact", "prefix", "fuzzy", "fuzzy", "fuzzy")[row.rank],
            }
            for row in matches
        ]
    }
