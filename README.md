# Headstart (PitchPilot)

An AI agent that turns an unseen RFP into a reviewed, branded pitch pack — built on Amazon Bedrock AgentCore.

## The business case

Responding to an RFP is slow and manual: find relevant past case studies and proposals, match the right
experts, write a narrative response tied to the client's actual ask, then format it into a client-ready
deck — usually under a tight deadline. Two risks compound the time pressure:

- **Inconsistent quality.** Evidence gets missed or misremembered under time pressure.
- **Unchecked AI is worse, not better.** An LLM that drafts proposal content can confidently invent case
  studies, expert credentials, or statistics that don't exist — a serious risk when the output goes to a
  client.

**The ask:** cut first-draft time dramatically, without trading away accuracy — every claim in the output
must be traceable to real, approved evidence, with a human sign-off before anything is sent to a client.

## The solution

Upload an RFP → the agent researches it against an approved evidence library and live industry data →
a human reviewer approves or flags every statement → export a branded, presentation-ready deck.

```
RFP upload → Agent analysis (cited evidence + flagged gaps) → Human review/approval → Branded PPT/PDF export
                                   │
                                   └── Industry Insights (live web research, on demand)
```

## What we built

| Area | What it does |
|---|---|
| **Pitch pack generation** | Strands agent on Bedrock AgentCore Runtime (Claude Sonnet) extracts the RFP's goals and criteria, searches an approved case-study/proposal/resume library, and drafts a cited story outline — never inventing a claim without a real source. |
| **Grounding enforcement** | A server-side check cross-references every citation in the agent's output against what its tools actually returned that session, flagging anything ungrounded before it reaches the reviewer. |
| **Human review gate** | Every statement is shown with its source; a reviewer must approve or flag it as a gap before it's eligible for export. |
| **Branded export** | Real Merkle/Dentsu theme colors, fonts, and logos (pulled from the client's own templates) applied to PPT/PDF export, with auto-split overcrowded slides and page footers. |
| **Export formatting tool** | A second agent pass condenses/tightens approved content to fit slides properly (≤6 bullets, no overflow) — presentation fitting only, never changing facts. |
| **Industry Insights** | On-demand live web research (Bedrock AgentCore Web Search) surfacing the client's industry trends, opportunities, and pitch recommendations — every source link is verified against the actual search results, nothing invented. |
| **Data security** | Permission-aware retrieval (restricted documents are counted, never surfaced), least-privilege IAM, scoped Bedrock model access. |
| **Responsible AI** | Bedrock Guardrails (PII, prompt-injection), adversarial-input evals, grounding checks, an in-app AI-content disclaimer. |
| **Audit trail** | DynamoDB point-in-time recovery, a tamper-resistant activity mirror (Streams → Lambda → append-only table the browser can't write to), log retention policy. |

Full details: [`docs/DATA_SECURITY.md`](docs/DATA_SECURITY.md), [`docs/RESPONSIBLE_AI.md`](docs/RESPONSIBLE_AI.md),
[`docs/AUDIT_TRAIL.md`](docs/AUDIT_TRAIL.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## How it's built

| Layer | Tech |
|---|---|
| Agent | Strands agent on Amazon Bedrock AgentCore Runtime, Claude Sonnet |
| Knowledge | SQLite + Titan embeddings, permission-filtered retrieval |
| Research | Bedrock AgentCore Web Search (live, IAM-authorized, no external API key) |
| Persistence | DynamoDB (packs, approvals, activity log), Cognito-scoped per user |
| Frontend | React + Vite, calls the agent directly over SSE — no backend server |
| Auth | Amazon Cognito (User Pool for sign-in, Identity Pool for AWS credentials) |

## Project structure

```
PitchPilotAgent/   agent code, tools, evals, tests  (agentcore dev / agentcore deploy)
headstart-ui/      React frontend (Vite dev server)
docs/              architecture, security, responsible-AI, audit-trail write-ups
brand-templates-reference/   client-provided PPT templates (source of theme/logo data)
```

## Getting started

```bash
# Agent — local dev
cd PitchPilotAgent && agentcore dev --port 8090

# Agent — deploy
agentcore deploy

# Frontend
cd headstart-ui && npm install && npm run dev
```
