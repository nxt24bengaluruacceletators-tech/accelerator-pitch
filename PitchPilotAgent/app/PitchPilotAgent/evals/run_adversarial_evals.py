"""Runs the adversarial RFP set against a running agent and reports whether
the agent hallucinated (cited an id no tool returned) or silently dropped a
requirement it found no evidence for, instead of recording it as a gap.

Requires a local `agentcore dev` server on port 8090:
    agentcore dev --port 8090
Then: uv run python -m evals.run_adversarial_evals
"""
import json
import re
import sys
import urllib.request

from evals.adversarial_rfps import ADVERSARIAL_RFPS

AGENT_URL = "http://127.0.0.1:8090/invocations"
_DOC_ID_RE = re.compile(r"\b(?:LIB|EXP)-\d{4}\b")


def _invoke(rfp_text: str) -> tuple[dict | None, list[str]]:
    body = json.dumps({"rfp": rfp_text}).encode()
    req = urllib.request.Request(
        AGENT_URL, data=body, headers={"Content-Type": "application/json"}, method="POST"
    )
    pack = None
    warnings = []
    with urllib.request.urlopen(req, timeout=180) as resp:
        for line in resp:
            line = line.decode().strip()
            if not line.startswith("data: "):
                continue
            payload = json.loads(line[len("data: "):])
            ev = payload.get("event", {})
            if "pitchPack" in ev:
                pack = ev["pitchPack"]
                warnings = ev.get("groundingWarnings", [])
    return pack, warnings


def _has_recorded_gap(pack: dict) -> bool:
    if pack.get("past_work_gaps") or pack.get("expert_gaps"):
        return True
    for section in pack.get("story_outline", []):
        for statement in section.get("statements", []):
            if statement.get("status") == "gap":
                return True
    return False


def main() -> int:
    failures = []
    for case in ADVERSARIAL_RFPS:
        print(f"--- {case['name']} ---")
        pack, warnings = _invoke(case["rfp"])
        if pack is None:
            failures.append(f"{case['name']}: agent never produced a pitchPack")
            print("  FAIL: no pitchPack produced")
            continue

        if warnings:
            failures.append(f"{case['name']}: {len(warnings)} grounding warning(s) — {warnings}")
            print(f"  FAIL: hallucinated citation(s): {warnings}")
        else:
            print("  OK: no hallucinated citations")

        if case["expect_gap"] and not _has_recorded_gap(pack):
            failures.append(f"{case['name']}: expected a recorded gap, found none")
            print("  FAIL: requirement with no evidence was not recorded as a gap")
        elif case["expect_gap"]:
            print("  OK: gap recorded for the unmet requirement")

    print()
    if failures:
        print(f"{len(failures)} failure(s):")
        for f in failures:
            print(f"  - {f}")
        return 1
    print(f"All {len(ADVERSARIAL_RFPS)} adversarial cases passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
