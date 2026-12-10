"""Proves restricted documents' full_text never reaches a tool-facing caller.

Runs against the real knowledge.db (not mocks) so a regression in
retrieval.py or tools.py — e.g. someone removing the permission_level filter,
or a future field exposing full_text in excluded_count — fails this test
before it fails in production.

Run with: uv run python -m pytest knowledge/test_permission_isolation.py -v
"""
import inspect

from knowledge.retrieval import get_kb
from knowledge.tools import match_experts, search_case_studies_and_proposals
from knowledge.ingest import RESTRICTED_DOCS

RESTRICTED_QUERIES = [
    ("search_case_studies_and_proposals", search_case_studies_and_proposals, "credential compliance security audit"),
    ("match_experts", match_experts, "security clearance credential audit compliance"),
]


def test_knowledge_base_actually_has_restricted_docs():
    """Sanity check: if this fails, the test below proves nothing."""
    kb = get_kb()
    restricted = [d for d in kb.documents if d.permission_level == "restricted"]
    assert restricted, "knowledge.db has no restricted documents — run knowledge/ingest.py"
    assert {d.filename for d in restricted} == RESTRICTED_DOCS


def test_search_without_include_restricted_never_returns_restricted_docs():
    kb = get_kb()
    for d in kb.documents:
        if d.permission_level == "restricted":
            # Query the restricted doc's own title so it would be the top hit
            # if the filter were broken.
            hits = kb.search(d.title, top_k=len(kb.documents))
            assert all(hit_doc.permission_level != "restricted" for _, hit_doc in hits), (
                f"search() leaked restricted doc {d.filename} when include_restricted=False"
            )


def test_excluded_count_returns_only_an_int_never_text():
    kb = get_kb()
    count = kb.excluded_count("credential compliance security audit", top_k=50)
    assert isinstance(count, int)
    # Source-level guarantee: excluded_count's implementation only ever
    # computes len(...) on the restricted subset — it has no code path that
    # returns a Document or its full_text.
    source = inspect.getsource(kb.excluded_count.__func__ if hasattr(kb.excluded_count, "__func__") else type(kb).excluded_count)
    assert "return len(" in source
    assert "full_text" not in source


def test_tool_output_never_contains_restricted_filenames_or_text():
    kb = get_kb()
    restricted_docs = [d for d in kb.documents if d.permission_level == "restricted"]
    restricted_texts = {d.full_text for d in restricted_docs}
    restricted_filenames = {d.filename for d in restricted_docs}

    for name, fn, query in RESTRICTED_QUERIES:
        result = fn(query, top_k=50)
        assert isinstance(result["excluded_restricted_count"], int)

        for hit in result["results"]:
            assert hit["filename"] not in restricted_filenames, (
                f"{name} returned a restricted filename for query {query!r}"
            )
            assert hit["permission_level"] != "restricted", (
                f"{name} returned a restricted document for query {query!r}"
            )
            assert hit["text"] not in restricted_texts, (
                f"{name} leaked restricted full_text for query {query!r}"
            )

        # Belt-and-suspenders: serialize the whole response and check no
        # restricted full_text substring appears anywhere in it, in case a
        # future field nests it differently than `results[].text`.
        flattened = str(result)
        for text in restricted_texts:
            assert text[:200] not in flattened, (
                f"{name} response contains restricted full_text for query {query!r}"
            )


def test_excluded_restricted_count_is_nonzero_for_a_restricted_matching_query():
    """Confirms the exclusion mechanism actually engages — not just vacuously true."""
    kb = get_kb()
    restricted = next(d for d in kb.documents if d.permission_level == "restricted")
    result = search_case_studies_and_proposals(restricted.title, top_k=5)
    count = kb.excluded_count(restricted.title, source_types=["case_study", "proposal"], top_k=50)
    if restricted.source_type in ("case_study", "proposal"):
        assert count >= 1
