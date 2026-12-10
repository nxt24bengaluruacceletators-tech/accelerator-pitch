# PitchPilotAgent / Headstart — Responsible AI

Five controls, implemented and verified both locally (`agentcore dev`) and against the live deployed runtime.

## 1. Bedrock Guardrails on the model call

A guardrail (`PitchPilotResponsibleAI`, `arn:aws:bedrock:us-west-2:077870616908:guardrail/yx814ai5ltkb`, version 2) is attached to the `BedrockModel` in `model/load.py`:
- Content filters (sexual, violence, hate, insults, misconduct) at HIGH strength on both input and output.
- PII handling: email/phone anonymized, SSNs and credit card numbers blocked outright, with output redaction enabled.
- Prompt-attack detection at LOW input strength — HIGH initially false-flagged legitimate RFP text as an attack (RFPs read as instruction-dense documents), so it was tuned down after testing against the real sample RFP.

Execution role has a scoped `bedrock:ApplyGuardrail` grant (`ResponsibleAI-AllowApplyGuardrail` inline policy) limited to this one guardrail ARN.

**Verified:** a plain RFP passes through untouched; an SSN-bearing input is blocked with `stopReason: guardrail_intervened` and input redaction — tested both locally and against the deployed runtime with a real Cognito token.

## 2. Server-side grounding check

The system prompt already told the model never to cite an id it didn't get from a tool — but nothing verified that until now, and the Converse-style event stream never surfaces tool *results* (only the model's own text/tool-call-input deltas).

`main.py` now registers a Strands `AfterToolCallEvent` hook (`_attach_grounding_tracker`) on each session's agent, collecting every `LIB-####`/`EXP-####` id actually returned by `search_case_studies_and_proposals`/`match_experts` during that session. Before yielding the final `pitchPack` event, it scans the pack for every cited id and flags any that weren't actually returned by a tool, surfaced as a `groundingWarnings` array alongside `pitchPack` in the SSE stream.

**Verified:** ran the real sample RFP end-to-end (locally and on the deployed runtime) — the resulting pack cited 6 `LIB-####` + 5 `EXP-####` ids, all of which were confirmed present in `agent._tool_returned_ids`, giving `groundingWarnings: []`.

## 3. Adversarial eval set

`PitchPilotAgent/app/PitchPilotAgent/evals/adversarial_rfps.py` defines 3 RFPs engineered to tempt hallucination:
- a certification that doesn't exist (`PQC-IC Level 3`)
- a fabricated credential (`AFSC-T9`)
- a named proprietary tool no outside vendor could plausibly have used (`RetailForecastX`)

`evals/run_adversarial_evals.py` sends each through the running agent and asserts: (a) zero grounding warnings — no hallucinated citation — and (b) the unmet requirement is recorded as a gap (`past_work_gaps`, `expert_gaps`, or a `story_outline` statement with `status: "gap"`) rather than silently dropped.

**Verified:** all 3 cases pass against the live tightened system prompt. Run with `uv run python -m evals.run_adversarial_evals` (requires `agentcore dev --port 8090` running).

## 4. UI disclaimer

Added an AI-generated-content notice to both `Review.tsx` (review/approve step) and `Export.tsx` (export step) in the React app — visible exactly where a user would otherwise approve or ship unreviewed content. Uses the existing design-system amber "gap" token, no new colors introduced. Verified with `tsc --noEmit` (clean) and confirmed the dev server still serves both pages.

## 5. Tightened system prompt

Added an explicit hard rule to `DEFAULT_SYSTEM_PROMPT` in `main.py`: whenever a tool call returns `no_evidence_found: true` or a nonzero `excluded_restricted_count` for a requirement, the agent MUST record it as a gap — silently dropping an unmet requirement is now treated as seriously as inventing a claim, since both hide a limitation from the reader. This is what the adversarial eval set (item 3) actually verifies.

## Deployment

All five changes are live on the deployed AgentCore runtime (`agentcore deploy`, redeployed after this pass) — confirmed both IAM inline policies (`DataSecurity-ScopeBedrockModelAccess`, `ResponsibleAI-AllowApplyGuardrail`) survived the redeploy on the same execution role, and re-ran the guardrail-block and full-RFP tests directly against the deployed endpoint with a real Cognito token.

## Explicitly out of scope for this pass

Audit Trail (tamper-resistant logging, PITR, retention policy) was presented as a plan but not authorized for this pass.
