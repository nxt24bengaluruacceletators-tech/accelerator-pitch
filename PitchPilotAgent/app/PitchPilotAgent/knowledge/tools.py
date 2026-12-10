"""Strands tools exposing the local knowledge base to the agent.

Both tools only ever return text from permission-level "public" documents —
restricted documents are counted (so the agent can report a gap / request
access) but their content never enters the model's context.
"""
from strands import tool

from knowledge.retrieval import get_kb


def _format_hit(score: float, doc) -> dict:
    return {
        "id": doc.short_id,
        "source_type": doc.source_type,
        "filename": doc.filename,
        "title": doc.title,
        "relevance": round(score, 3),
        "text": doc.full_text,
        "permission_level": doc.permission_level,
    }


@tool
def search_case_studies_and_proposals(query: str, top_k: int = 5) -> dict:
    """Search the approved case-study and past-proposal library for evidence relevant to an RFP requirement.

    Returns only publicly-approved documents. If relevant restricted documents
    exist but were excluded, `excluded_restricted_count` is set so the caller
    can report that a gap exists without seeing the restricted content.

    Args:
        query: the capability, requirement, or topic to find evidence for.
        top_k: max number of documents to return.
    """
    kb = get_kb()
    hits = kb.search(query, source_types=["case_study", "proposal"], top_k=top_k)
    excluded = kb.excluded_count(query, source_types=["case_study", "proposal"], top_k=top_k)
    return {
        "query": query,
        "results": [_format_hit(score, doc) for score, doc in hits],
        "excluded_restricted_count": excluded,
        "no_evidence_found": len(hits) == 0,
    }


@tool
def match_experts(skills_query: str, top_k: int = 5) -> dict:
    """Search resumes for experts whose documented skills and experience match a requirement.

    Returns only publicly-approved resumes. Never claim an expert has a skill
    or certification that isn't present in the returned resume text.

    Args:
        skills_query: the skills, tools, or role experience to match against (e.g. "Adobe Analytics, Power BI, SQL").
        top_k: max number of experts to return.
    """
    kb = get_kb()
    hits = kb.search(skills_query, source_types=["resume"], top_k=top_k)
    excluded = kb.excluded_count(skills_query, source_types=["resume"], top_k=top_k)
    return {
        "skills_query": skills_query,
        "results": [_format_hit(score, doc) for score, doc in hits],
        "excluded_restricted_count": excluded,
        "no_evidence_found": len(hits) == 0,
    }
