"""Tools backing the Industry Insights feature: real web search plus the
structured-output submission tool, mirroring the pattern in
knowledge/tools.py (real retrieval) and pitch_pack_tool.py (no-op submit).

Uses Amazon Bedrock AgentCore's native Web Search API (InvokeWebSearch) —
an AWS-managed, IAM-authorized web search with no external API key and no
new infrastructure. Bedrock itself has no live internet access; this is the
AgentCore platform capability that supplies it.
"""
import logging

import boto3
from botocore.exceptions import ClientError
from strands import tool

log = logging.getLogger(__name__)

_WEB_SEARCH_ID = "web-search.v1"
_client = None


def _get_client():
    global _client
    if _client is None:
        _client = boto3.client("bedrock-agentcore")
    return _client


@tool
def search_industry_news(query: str, max_results: int = 5) -> dict:
    """Search the live web for recent industry news, trends, or context.

    Use this to research the client's industry, geography, and business
    context, and to find recent (prefer the last 12-18 months) trends,
    customer-behavior shifts, or emerging technologies relevant to them.
    Only ever state a trend, statistic, or claim that appears in a result
    this tool actually returned — never invent one.

    Args:
        query: the search text (e.g. "retail CRM personalization trends 2026").
        max_results: max number of results to return (1-25).
    """
    try:
        resp = _get_client().invoke_web_search(
            webSearchId=_WEB_SEARCH_ID,
            searchQuery=query[:200],
            maxResults=max(1, min(max_results, 25)),
        )
    except ClientError as e:
        log.error(f"invoke_web_search failed for query={query!r}: {e}")
        return {"query": query, "results": [], "error": str(e)}

    results = [
        {
            "title": r.get("title"),
            "url": r.get("url"),
            "text": r.get("text"),
            "published_at": r.get("publishedAt"),
        }
        for r in resp.get("results", [])
    ]
    return {"query": query, "results": results, "no_results_found": len(results) == 0}


@tool
def submit_industry_insights(insights: dict) -> dict:
    """Submit the completed industry insights. Call this exactly once, as
    your final action, with the full result already assembled.

    `insights` must be a JSON object with exactly this shape:
    {
      "industry_overview": str,
      "trends": [
        {"name": str, "description": str, "why_it_matters": str, "source_url": str}
      ],
      "business_opportunities": [str],
      "recommendations": [
        {"text": str, "basis": "sourced" | "ai_recommendation"}
      ],
      "sources": [
        {"title": str, "url": str, "published_at": str | null}
      ]
    }

    Identify exactly the top 3 trends and exactly 3 recommendations.
    Every `source_url` in `trends` and every `url` in `sources` must be a URL
    actually returned by search_industry_news this session — never invent a
    URL, title, or statistic. Mark each recommendation's `basis` honestly:
    "sourced" only if it follows directly from a search result, otherwise
    "ai_recommendation" — don't blur the two.

    Args:
        insights: the complete structured industry insights, matching the shape above exactly.
    """
    return {"status": "recorded"}
