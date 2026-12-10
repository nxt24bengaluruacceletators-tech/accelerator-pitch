"""The structured-output tool the agent calls to deliver a finished pitch pack.

The frontend needs discrete fields (goals, evidence, experts, outline), not a
markdown blob to parse. Rather than hoping the model's free-text output
happens to be valid JSON, the agent is instructed to call this tool exactly
once, as its final action, with the complete pack as its argument — Bedrock's
tool-use machinery enforces well-formed JSON for tool-call arguments, which
free-text generation doesn't guarantee.

The function body is a no-op; its only job is to exist as a typed tool so the
call's arguments are the structured result. main.py intercepts the streamed
tool-call input server-side and emits it as a synthetic `pitchPack` SSE event.

Note: the docstring below is read by Strands' @tool decorator to build the
tool's description sent to the model, so it must be a plain string literal —
an f-string is NOT recognized as `__doc__` by Python and would silently
produce an empty tool description.
"""
from typing import Any

from strands import tool


@tool
def submit_pitch_pack(pack: dict[str, Any]) -> dict:
    """Submit the completed pitch starter pack. Call this exactly once, as your
    final action, with the full pack already assembled — never call it
    partially, never call it more than once.

    `pack` must be a JSON object with exactly this shape:
    {
      "rfp_analysis": {
        "client_goals": [{"text": str, "page": int|null}],
        "scope_of_work": [{"text": str, "page": int|null}],
        "evaluation_criteria": [{"label": str, "weight_percent": int|null, "page": int|null}],
        "key_dates": [{"label": str, "value": str, "page": int|null}]
      },
      "past_work": [
        {"id": "LIB-####", "type": "case_study"|"proposal", "title": str, "note": str, "matched_to": [str]}
      ],
      "past_work_gaps": [
        {"title": str, "matched_to": [str], "reason": str}
      ],
      "experts": [
        {"id": "EXP-####", "role_title": str, "documented_skills": [str], "matched_to": [str], "evidence": [str]}
      ],
      "expert_gaps": [
        {"skill": str, "reason": str}
      ],
      "story_outline": [
        {
          "title": str,
          "criterion_label": str|null,
          "statements": [{"text": str, "sources": [str], "status": "verified"|"needs_review"|"gap"}]
        }
      ]
    }

    Every id in past_work/experts must be an id you actually received from
    search_case_studies_and_proposals or match_experts — never invent one.
    Every statement in story_outline[].statements must cite a real source: a
    document id (LIB-#### / EXP-####) or an RFP page marker (e.g. "RFP p.4").
    If a statement has no real source, set its status to "gap" and leave
    sources empty rather than inventing one.

    Args:
        pack: the complete structured pitch pack, matching the shape above exactly.
    """
    return {"status": "recorded"}
