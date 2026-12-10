"""The structured-output tool the agent calls to deliver an export-ready slide plan.

Runs at export time, not RFP-analysis time: the input is the browser's own
already-built, already-reviewer-approved slide content (see headstart-ui's
buildSlides), because only the reviewer's approval decisions and the user's
chosen export toggles (gaps page, evidence appendix, ...) determine what
content exists to format in the first place.

The job here is presentation fitting only — tightening titles, trimming or
merging bullets to fit a slide, splitting an overlong section across extra
slides — never adding, inventing, or altering a fact. Same pattern as
pitch_pack_tool.py: a no-op function whose only job is to exist as a typed
tool so the model's tool-call arguments are read by main.py as the result.
"""
from typing import TypedDict

from strands import tool


class FormattedSlide(TypedDict):
    title: str
    bullets: list[str]


@tool
def format_pitch_pack_for_export(slides: list[FormattedSlide]) -> dict:
    """Submit the export-ready slide plan. Call this exactly once, as your
    final action, with the complete formatted result for every input slide.

    You are given already-approved content (a human reviewer signed off on
    it) as `{"title": str, "lines": [str]}` slides. Treat every line as true;
    your job is presentation only, and it is mandatory — do not return the
    input lines unchanged just because they're already approved:
    - Tighten a title if it's awkward, but keep its meaning.
    - Every output slide MUST have at most 6 bullets, each under ~140
      characters. If an input slide has more lines than that, or any line
      longer than that, you MUST condense/merge/shorten it — copying the
      original line through unchanged is not acceptable when it violates
      this limit.
    - If a slide's content doesn't fit within that limit even after
      tightening, split it into multiple sequential slides in the same
      order, with titles suffixed " (1/2)", " (2/2)", etc. — never truncate
      or drop a distinct fact to make it fit.
    - Never add a fact, number, id, or claim that wasn't in the input lines.

    Return your result as `slides`: a list of {"title": str, "bullets": [str]}
    objects covering every input slide, in the original order. Each
    `bullets` entry must be your rewritten, condensed text — not a copy of
    the input `lines`.

    Args:
        slides: the formatted result — your rewritten {"title", "bullets"}
            for every input slide, in display order.
    """
    return {"status": "recorded"}
