from typing import Any
from collections import OrderedDict
from strands import Agent
import asyncio
import json
from strands.agent.conversation_manager.null_conversation_manager import NullConversationManager
from bedrock_agentcore.runtime import BedrockAgentCoreApp
from model.load import load_model
from knowledge.tools import search_case_studies_and_proposals, match_experts
from pitch_pack_tool import submit_pitch_pack

app = BedrockAgentCoreApp()
log = app.logger

# Fixed-size approximation — real pagination needs rendering (fonts, margins)
# which isn't recoverable from extracted text. Close enough for demo citations;
# never treated as ground truth.
RFP_CHARS_PER_PAGE = 1800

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

If the user message is NOT RFP text (e.g. a casual question or a request to
explain what you do), just answer directly as a helpful assistant — do not
call `submit_pitch_pack` for non-RFP messages.
"""


tools = [search_case_studies_and_proposals, match_experts, submit_pitch_pack]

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
        cache[session_id] = Agent(
            model=load_model(),
            system_prompt=DEFAULT_SYSTEM_PROMPT,
            tools=tools,
            conversation_manager=_make_conversation_manager(),
            hooks=[
            ],
        )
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
    if "rfp" in payload:
        rfp_text = payload["rfp"]
        if not isinstance(rfp_text, str) or not rfp_text.strip():
            raise ValueError("rfp must be a non-empty string")
        return (
            "Build a pitch starter pack for the following RFP. The [RFP page N] "
            "markers are an approximate pagination inserted for citation "
            "purposes only — cite them as-is.\n\n" + _paginate(rfp_text)
        )
    prompt = payload.get("prompt", "")
    if not isinstance(prompt, str):
        raise ValueError("prompt must be a string")
    return prompt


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


@app.entrypoint
async def invoke(payload, context):
    log.info("Invoking Agent.....")


    session_id = getattr(context, 'session_id', 'default-session')
    agent = get_or_create_agent(session_id)

    prompt = _extract_prompt(payload)

    # Tracks in-flight tool-call input per contentBlockIndex so the
    # submit_pitch_pack call's streamed JSON input can be buffered and, once
    # complete, re-emitted as a synthetic `pitchPack` event for the frontend —
    # instead of making it parse the pack out of free-text.
    pending_tool_inputs: dict[int, dict] = {}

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
                    yield {"event": {"pitchPack": pack}}

        yield event


if __name__ == "__main__":
    app.run()
