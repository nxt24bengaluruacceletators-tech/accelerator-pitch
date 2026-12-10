"""Proves the grounding-check functions actually catch fabricated citations.

Pure logic, no AWS calls — these functions are the last line of defense
against the model inventing a document id, expert id, or source url that no
tool call this session actually returned. If a regression weakens the
regex or the set-difference logic (see main.py's _URL_RE backslash bug,
caught via a live test against real web search results), it should fail
here before it fails silently in production.

Run with: uv run python -m pytest test_grounding_checks.py -v
"""
from main import _grounding_warnings, _industry_insights_warnings, _format_tool_warnings, _URL_RE


def test_grounding_warnings_flags_uncited_doc_id():
    pack = {"past_work": [{"id": "LIB-0099", "title": "Fabricated case study"}]}
    warnings = _grounding_warnings(pack, tool_returned_ids={"LIB-0042"})
    assert any("LIB-0099" in w for w in warnings)


def test_grounding_warnings_passes_when_id_was_returned():
    pack = {"past_work": [{"id": "LIB-0042", "title": "Real case study"}]}
    warnings = _grounding_warnings(pack, tool_returned_ids={"LIB-0042"})
    assert warnings == []


def test_format_tool_warnings_flags_new_id_not_in_input():
    slide_plan = [{"title": "Our approach", "bullets": ["Fact [LIB-9999]"]}]
    warnings = _format_tool_warnings(slide_plan, input_slides_json='[{"lines": ["Fact [LIB-0001]"]}]')
    assert any("LIB-9999" in w for w in warnings)


def test_industry_insights_warnings_flags_fabricated_url():
    insights = {
        "trends": [{"name": "Trend", "source_url": "https://fabricated.example.com/post"}],
        "sources": [{"url": "https://real.example.com/post"}],
    }
    warnings = _industry_insights_warnings(insights, tool_returned_urls={"https://real.example.com/post"})
    assert len(warnings) == 1
    assert "fabricated.example.com" in warnings[0]


def test_industry_insights_warnings_passes_when_every_url_was_returned():
    insights = {
        "trends": [{"name": "Trend", "source_url": "https://real.example.com/post"}],
        "sources": [{"url": "https://real.example.com/post"}],
    }
    warnings = _industry_insights_warnings(insights, tool_returned_urls={"https://real.example.com/post"})
    assert warnings == []


def test_url_regex_does_not_swallow_trailing_escape_backslash():
    """Regression test for the exact bug that made every real search result
    look ungrounded: a nested Python repr can leave a literal backslash
    immediately before the closing quote, e.g. "...personalization-trends\\'".
    If the regex includes that backslash in the match, the captured url
    never equals the clean url the model cites, and grounding false-flags
    every real source as fabricated."""
    raw = "'url': 'https://www.shopify.com/enterprise/blog/personalization-trends\\'"
    matches = _URL_RE.findall(raw)
    assert matches == ["https://www.shopify.com/enterprise/blog/personalization-trends"]
