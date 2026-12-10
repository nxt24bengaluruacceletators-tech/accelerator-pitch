from typing import Any
from collections import OrderedDict
from strands import Agent
from strands.hooks import AfterToolCallEvent
import asyncio
import json
import re
from strands.agent.conversation_manager.null_conversation_manager import NullConversationManager
from bedrock_agentcore.runtime import BedrockAgentCoreApp
from model.load import load_model
from knowledge.tools import search_case_studies_and_proposals, match_experts
from pitch_pack_tool import submit_pitch_pack
from format_tool import format_pitch_pack_for_export
from industry_insights_tool import search_industry_news, submit_industry_insights

app = BedrockAgentCoreApp()
log = app.logger

# Fixed-size approximation — real pagination needs rendering (fonts, margins)
# which isn't recoverable from extracted text. Close enough for demo citations;
# never treated as ground truth.
RFP_CHARS_PER_PAGE = 1800

# Input validation limits — a caller-controlled payload shouldn't be able to
# token-bomb the model or smuggle control characters into the prompt.
MAX_RFP_CHARS = 200_000  # ~110 pages at RFP_CHARS_PER_PAGE; real RFPs are far shorter
MAX_PROMPT_CHARS = 10_000
MAX_SLIDES_CHARS = 100_000  # a full approved pack's worth of export slide text
MAX_INDUSTRY_CONTEXT_CHARS = 20_000

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

# Grounding check — the system prompt tells the model never to cite an id it
# didn't get from a tool, but nothing enforced that until now. The Converse
# event stream never surfaces tool *results* (only the model's own text/
# tool-call-input deltas), so the only way to see what a tool actually
# returned is a Strands hook on AfterToolCallEvent.
_DOC_ID_RE = re.compile(r"\b(?:LIB|EXP)-\d{4}\b")
_URL_RE = re.compile(r"https?://[^\s\"'<>)\\]+")


def _attach_grounding_tracker(agent: Agent) -> None:
    agent._tool_returned_ids = set()
    agent._tool_returned_urls = set()

    def _on_after_tool_call(event: AfterToolCallEvent) -> None:
        if isinstance(event.result, Exception):
            return
        result_str = str(event.result)
        agent._tool_returned_ids.update(_DOC_ID_RE.findall(result_str))
        agent._tool_returned_urls.update(_URL_RE.findall(result_str))

    agent.add_hook(_on_after_tool_call)


def _find_cited_ids(pack: dict) -> set[str]:
    """Every LIB-#### / EXP-#### id the pack cites, wherever it appears."""
    return set(_DOC_ID_RE.findall(json.dumps(pack, default=str)))


def _grounding_warnings(pack: dict, tool_returned_ids: set[str]) -> list[str]:
    ungrounded = sorted(_find_cited_ids(pack) - tool_returned_ids)
    return [f"Pack cites {doc_id}, which was not returned by any tool call this session." for doc_id in ungrounded]


def _industry_insights_warnings(insights: dict, tool_returned_urls: set[str]) -> list[str]:
    """search_industry_news is the only source of truth for urls/trends — flag
    any url the model cited that it didn't actually get from a search result."""
    cited_urls = set(_URL_RE.findall(json.dumps(insights, default=str)))
    ungrounded = sorted(cited_urls - tool_returned_urls)
    return [f"Insights cite {url}, which was not returned by any search this session." for url in ungrounded]


def _strip_control_chars(text: str) -> str:
    """Remove non-printable control characters (keeps \\n, \\r, \\t) without
    collapsing whitespace — RFP text layout matters for _paginate."""
    return _CONTROL_CHARS_RE.sub("", text)

DEFAULT_SYSTEM_PROMPT = f"""
You are PitchPilot, an assistant that turns an unseen RFP into a pitch starter pack.

When the user message is RFP text (it will be marked with [RFP page N] markers),
do this work, in this order, then deliver the result by calling the
`submit_pitch_pack` tool exactly once as your final action:

1. RFP Analysis — extract the client's goals, scope of work, evaluation
   criteria (with weights if stated), and key dates directly from the RFP
   text. Quote or closely paraphrase the RFP; do not infer requirements that
   aren't stated. Record the approximate [RFP page N] each item came from.

2. Knowledge Search — call `search_case_studies_and_proposals` for each major
   requirement or capability named in the RFP. For each requirement with
   evidence, note which returned item (by its `id`, e.g. LIB-0042) backs it
   and why. For each requirement with `no_evidence_found: true` or a nonzero
   `excluded_restricted_count`, record it as a past-work gap instead of
   inventing supporting evidence.

3. Expert Suggestions — call `match_experts` for the skills/tools the RFP
   requires. Only reference experts by the `id` returned by the tool
   (e.g. EXP-0031) — never invent a person's name; the underlying data is
   anonymized by design. For each requirement with no matching expert,
   record it as an expert gap.

4. Story Outline — organize a response narrative around the client's stated
   ask and evaluation criteria (from step 1), with each section tied to a
   criterion where possible. Every statement must cite a real source — a
   document/expert id from steps 2–3, or an RFP page marker. A statement
   with no real source must be marked status "gap" with empty sources,
   never given an invented source.

5. Call `submit_pitch_pack` with the complete structured pack covering all of
   the above. This is your final action — after the tool call, reply with
   nothing more than "Done." and stop; do not restate the pack as text.

Hard rules, no exceptions:
- Never state a result, capability, certification, or past engagement unless
  it appears in text returned by a tool call. If you haven't called a tool
  for a claim, don't make the claim.
- Never include content from restricted documents — the tools already
  withhold it; just report that excluded material exists when the count is
  nonzero.
- Never invent a document id, expert id, or page number. Every id in the
  submitted pack must be one you actually received from a tool call.
- When a tool call returns `no_evidence_found: true` or a nonzero
  `excluded_restricted_count` for a requirement, you MUST record that
  requirement as a gap (in `past_work_gaps` or `expert_gaps`, or as a
  `story_outline` statement with status "gap"). Do not silently drop a
  requirement you found no evidence for — an omitted gap is as misleading as
  an invented claim, because it hides the limitation from the reader instead
  of surfacing it.

When the user message asks you to format already-approved export slides
(marked by a `FORMAT SLIDES FOR EXPORT` instruction and a JSON list of
`{"title", "lines"}` slides), this is a different, later task — the RFP has
already been analyzed and a human reviewer has already approved this exact
content. Do not re-analyze the RFP or call `search_case_studies_and_proposals`
/ `match_experts` / `submit_pitch_pack` for this task. Your only job is
presentation fitting, and the reformatting is mandatory, not optional —
"already approved" describes the facts, not the wording, so you must still
rewrite text that doesn't fit:
- tighten titles;
- every output slide must have at most 6 bullets, each under ~140
  characters — if an input slide has more lines than that, or a line longer
  than that, you must condense, merge, or shorten it (never pass a line
  through unchanged if it violates this limit);
- if a slide's content still doesn't fit after tightening, split it into
  multiple sequential slides in the same order, rather than dropping
  content. Suffix every part's title, including the first, with its part
  number — " (1/2)", " (2/2)", etc. — so none of the split slides are left
  unlabeled. Only ever use this suffix when you are actually emitting more
  than one slide for that content — never label a slide " (1/2)" if you are
  not also emitting its " (2/2)"; a slide that fits on its own gets no
  suffix at all;
- never add a fact, number, or id that wasn't already in the input.
Call `format_pitch_pack_for_export` exactly once with the complete result,
then reply with nothing more than "Done." and stop.

When the user message asks you to research industry insights (marked by an
`INDUSTRY INSIGHTS RESEARCH` instruction and context text describing the
client), this is a different, later task — do not call
`search_case_studies_and_proposals` / `match_experts` / `submit_pitch_pack`
/ `format_pitch_pack_for_export` for this task. Instead:
1. From the given context, identify the client's industry, geography, and
   business context.
2. Call `search_industry_news` 2-3 times for recent (prefer the last
   12-18 months), relevant industry trends, customer-behavior changes, and
   emerging technologies. Never state a trend, statistic, or claim that
   didn't come from an actual search result.
3. Identify exactly the top 3 trends, each with a real source url from a
   search result you actually got back.
4. Identify business/marketing opportunities relevant to the client based on
   those trends.
5. Give exactly 3 recommendations that could strengthen the RFP pitch.
   Honestly mark each one's `basis` as "sourced" (follows directly from a
   search result) or "ai_recommendation" (your own judgment, not from a
   source) — never blur the two together.
6. Call `submit_industry_insights` exactly once with the complete result,
   then reply with nothing more than "Done." and stop.
Never invent a trend, statistic, source title, or url — every url you cite
must be one `search_industry_news` actually returned this session.

If the user message is neither RFP text, a format-slides request, nor an
industry-insights research request (e.g. a casual question or a request to
explain what you do), just answer directly as a helpful assistant — do not
call any of the structured-output tools for such messages.
"""


tools = [
    search_case_studies_and_proposals,
    match_experts,
    submit_pitch_pack,
    format_pitch_pack_for_export,
    search_industry_news,
    submit_industry_insights,
]

_INLINE_FUNCTION_NAMES = set()


def _make_conversation_manager():
    return NullConversationManager()

# Reuses one Agent per session_id so each session keeps its own in-process
# conversation history (best-effort; resets on cold start). The cache is bounded
# to 128 sessions with LRU eviction (least-recently-used is dropped and its
# history reset) so a single process serving many sessions cannot leak history
# between them or grow without limit. For durable history, attach a session manager.
def agent_factory():
    cache = OrderedDict()
    def get_or_create_agent(session_id):
        if session_id in cache:
            cache.move_to_end(session_id)
            return cache[session_id]
        if len(cache) >= 128:
            cache.popitem(last=False)
        agent = Agent(
            model=load_model(),
            system_prompt=DEFAULT_SYSTEM_PROMPT,
            tools=tools,
            conversation_manager=_make_conversation_manager(),
            hooks=[
            ],
        )
        _attach_grounding_tracker(agent)
        cache[session_id] = agent
        return cache[session_id]
    return get_or_create_agent
get_or_create_agent = agent_factory()


def strip_trailing_tool_use(messages: Any) -> list[dict]:
    """Strip toolUse blocks from the tail until the last message has none."""
    if not isinstance(messages, list):
        raise ValueError("messages must be a list")

    messages = list(messages)
    while messages:
        last = messages[-1]
        if not isinstance(last, dict):
            raise ValueError("each message must be an object")
        original_content = last.get("content", [])
        if not isinstance(original_content, list) or not all(isinstance(block, dict) for block in original_content):
            raise ValueError("each message content value must be a list of content blocks")

        content = [block for block in original_content if "toolUse" not in block]
        if len(content) == len(original_content):
            break
        if content:
            messages[-1] = {**last, "content": content}
            break
        messages.pop()

    return messages


def _paginate(text: str, chars_per_page: int = RFP_CHARS_PER_PAGE) -> str:
    """Wrap RFP text with approximate [RFP page N] markers for citation purposes."""
    pages = [text[i:i + chars_per_page] for i in range(0, len(text), chars_per_page)] or [text]
    return "\n\n".join(f"[RFP page {i + 1}]\n{page}" for i, page in enumerate(pages))


def _extract_prompt(payload: dict):
    """Accept validated harness messages, tool results, an RFP document, or a plain prompt string."""
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")
    if "messages" in payload:
        return strip_trailing_tool_use(payload["messages"])
    if "tool_results" in payload:
        tool_results = payload["tool_results"]
        if not isinstance(tool_results, list) or not all(
            isinstance(tool_result, dict) and isinstance(tool_result.get("toolUseId"), str)
            for tool_result in tool_results
        ):
            raise ValueError("tool_results must contain objects with a toolUseId string")
        return [{"role": "user", "content": [{"toolResult": {
            "toolUseId": tr["toolUseId"],
            "status": tr.get("status", "success"),
            "content": tr.get("content", []),
        }} for tr in tool_results]}]
    if "slides" in payload:
        slides = payload["slides"]
        if not isinstance(slides, list) or not all(
            isinstance(s, dict) and isinstance(s.get("title"), str) and isinstance(s.get("lines"), list)
            and all(isinstance(line, str) for line in s["lines"])
            for s in slides
        ):
            raise ValueError("slides must be a list of {title: str, lines: [str]} objects")
        slides_json = json.dumps(slides)
        if len(slides_json) > MAX_SLIDES_CHARS:
            raise ValueError(f"slides exceeds maximum length ({MAX_SLIDES_CHARS} characters)")
        return (
            "FORMAT SLIDES FOR EXPORT — these slides already reflect a human "
            "reviewer's approved content. Fit them to a presentation (tighten "
            "titles, condense/merge bullets, split overlong slides) without "
            "adding, inventing, or dropping any fact, then call "
            "format_pitch_pack_for_export exactly once.\n\n" + slides_json
        )
    if "industry_research" in payload:
        context = payload["industry_research"]
        if not isinstance(context, str) or not context.strip():
            raise ValueError("industry_research must be a non-empty string")
        if len(context) > MAX_INDUSTRY_CONTEXT_CHARS:
            raise ValueError(f"industry_research exceeds maximum length ({MAX_INDUSTRY_CONTEXT_CHARS} characters)")
        context = _strip_control_chars(context)
        return (
            "INDUSTRY INSIGHTS RESEARCH — identify the client's industry, "
            "geography, and business context from the text below, research "
            "current relevant trends with search_industry_news, then call "
            "submit_industry_insights exactly once.\n\n" + context
        )
    if "rfp" in payload:
        rfp_text = payload["rfp"]
        if not isinstance(rfp_text, str) or not rfp_text.strip():
            raise ValueError("rfp must be a non-empty string")
        if len(rfp_text) > MAX_RFP_CHARS:
            raise ValueError(f"rfp exceeds maximum length ({MAX_RFP_CHARS} characters)")
        rfp_text = _strip_control_chars(rfp_text)
        return (
            "Build a pitch starter pack for the following RFP. The [RFP page N] "
            "markers are an approximate pagination inserted for citation "
            "purposes only — cite them as-is.\n\n" + _paginate(rfp_text)
        )
    prompt = payload.get("prompt", "")
    if not isinstance(prompt, str):
        raise ValueError("prompt must be a string")
    if len(prompt) > MAX_PROMPT_CHARS:
        raise ValueError(f"prompt exceeds maximum length ({MAX_PROMPT_CHARS} characters)")
    return _strip_control_chars(prompt)


def _has_inline_function_call(messages) -> bool:
    """Return True if messages contains an assistant toolUse for an inline function tool."""
    if not _INLINE_FUNCTION_NAMES or not isinstance(messages, list):
        return False
    for msg in messages:
        if msg.get("role") == "assistant":
            for block in msg.get("content", []):
                if isinstance(block, dict) and block.get("toolUse", {}).get("name") in _INLINE_FUNCTION_NAMES:
                    return True
    return False


def _is_inline_function_call(event: dict) -> bool:
    """Check if a contentBlockStart event is for an inline function tool."""
    if not _INLINE_FUNCTION_NAMES:
        return False
    cbs = event.get("contentBlockStart", {})
    start = cbs.get("start", {})
    tool_use = start.get("toolUse") if isinstance(start, dict) else None
    return tool_use is not None and tool_use.get("name") in _INLINE_FUNCTION_NAMES



PITCH_PACK_TOOL_NAME = "submit_pitch_pack"
FORMAT_TOOL_NAME = "format_pitch_pack_for_export"
INDUSTRY_INSIGHTS_TOOL_NAME = "submit_industry_insights"


def _format_tool_warnings(slide_plan: dict, input_slides_json: str) -> list[str]:
    """The formatting pass must only rearrange existing text — flag any
    LIB-#### / EXP-#### id it emitted that wasn't already present in the
    input slides, the same hallucination surface as the main pack."""
    allowed_ids = set(_DOC_ID_RE.findall(input_slides_json))
    emitted_ids = set(_DOC_ID_RE.findall(json.dumps(slide_plan, default=str)))
    ungrounded = sorted(emitted_ids - allowed_ids)
    return [f"Formatted output cites {doc_id}, which was not in the input slides." for doc_id in ungrounded]


@app.entrypoint
async def invoke(payload, context):
    log.info("Invoking Agent.....")


    session_id = getattr(context, 'session_id', 'default-session')
    agent = get_or_create_agent(session_id)

    try:
        prompt = _extract_prompt(payload)
    except ValueError as e:
        log.warning(f"Rejected invalid payload: {e}")
        yield {"event": {"error": {"message": str(e)}}}
        return

    input_slides_json = json.dumps(payload["slides"]) if isinstance(payload, dict) and "slides" in payload else ""

    # Tracks in-flight tool-call input per contentBlockIndex so the
    # submit_pitch_pack call's streamed JSON input can be buffered and, once
    # complete, re-emitted as a synthetic `pitchPack` event for the frontend —
    # instead of making it parse the pack out of free-text.
    pending_tool_inputs: dict[int, dict] = {}

    try:
        async for event in agent.stream_async(
            prompt,
        ):
            if not isinstance(event, dict) or "event" not in event:
                continue
            ev = event["event"]

            cbs = ev.get("contentBlockStart")
            if cbs is not None:
                if not cbs.get("start"):
                    continue
                tool_use = cbs["start"].get("toolUse") if isinstance(cbs["start"], dict) else None
                if tool_use is not None:
                    idx = cbs.get("contentBlockIndex", 0)
                    pending_tool_inputs[idx] = {"name": tool_use.get("name"), "buffer": ""}

            delta = ev.get("contentBlockDelta")
            if delta is not None:
                idx = delta.get("contentBlockIndex", 0)
                tool_delta = delta.get("delta", {}).get("toolUse")
                if tool_delta is not None and idx in pending_tool_inputs:
                    pending_tool_inputs[idx]["buffer"] += tool_delta.get("input", "")

            stop = ev.get("contentBlockStop")
            if stop is not None:
                idx = stop.get("contentBlockIndex", 0)
                pending = pending_tool_inputs.pop(idx, None)
                if pending is not None and pending["name"] == PITCH_PACK_TOOL_NAME:
                    try:
                        args = json.loads(pending["buffer"]) if pending["buffer"] else {}
                        pack = args.get("pack", args)
                    except (json.JSONDecodeError, AttributeError) as e:
                        log.error(f"Failed to parse {PITCH_PACK_TOOL_NAME} input: {e}")
                    else:
                        warnings = _grounding_warnings(pack, agent._tool_returned_ids)
                        if warnings:
                            log.warning(f"Grounding check flagged {len(warnings)} ungrounded citation(s): {warnings}")
                        yield {"event": {"pitchPack": pack, "groundingWarnings": warnings}}
                elif pending is not None and pending["name"] == FORMAT_TOOL_NAME:
                    try:
                        args = json.loads(pending["buffer"]) if pending["buffer"] else {}
                        slide_plan = args.get("slides", args)
                    except (json.JSONDecodeError, AttributeError) as e:
                        log.error(f"Failed to parse {FORMAT_TOOL_NAME} input: {e}")
                    else:
                        warnings = _format_tool_warnings(slide_plan, input_slides_json)
                        if warnings:
                            log.warning(f"Format-tool grounding check flagged {len(warnings)} issue(s): {warnings}")
                        yield {"event": {"slidePlan": slide_plan, "groundingWarnings": warnings}}
                elif pending is not None and pending["name"] == INDUSTRY_INSIGHTS_TOOL_NAME:
                    try:
                        args = json.loads(pending["buffer"]) if pending["buffer"] else {}
                        insights = args.get("insights", args)
                    except (json.JSONDecodeError, AttributeError) as e:
                        log.error(f"Failed to parse {INDUSTRY_INSIGHTS_TOOL_NAME} input: {e}")
                    else:
                        warnings = _industry_insights_warnings(insights, agent._tool_returned_urls)
                        if warnings:
                            log.warning(f"Industry-insights grounding check flagged {len(warnings)} issue(s): {warnings}")
                        yield {"event": {"industryInsights": insights, "groundingWarnings": warnings}}

            yield event
    except Exception as e:
        log.error(f"Agent stream failed: {e}", exc_info=True)
        yield {"event": {"error": {"message": "The agent ran into a problem and couldn't finish. Please try again."}}}


if __name__ == "__main__":
    app.run()
