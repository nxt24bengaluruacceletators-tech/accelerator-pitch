# Headstart (PitchPilot)

An AI agent that turns an unseen RFP into a reviewed, branded pitch pack — built on Amazon Bedrock AgentCore.

## Team

| | |
|---|---|
| **Team name** | Accelerator |
| **Location** | Bengaluru |
| **Community** | Accelerator |

## Live demo

| App | URL | Notes |
|---|---|---|
| **UI v2** (current, `headstart-ui-2/`) | **https://d3m5b2p8kjdagx.cloudfront.net** | Persistent — hosted on S3 + CloudFront, independent of this workshop environment. |
| **UI v1** (`headstart-ui/`) | `$WORKSHOP_URL/app/8511/` (resolves to a URL like `https://d2j2kp2ys0nxqi.cloudfront.net/app/8511/`) | Only reachable while this workshop instance and its local dev server are running — not a persistent link. |

Sign in with the shared demo Cognito user (see [`PitchPilotAgent/docs/UI_INTEGRATION.md`](PitchPilotAgent/docs/UI_INTEGRATION.md) — credentials are intentionally kept out of the repo).

## What we built, in short

Upload an RFP → the agent researches it against an approved evidence library and live industry data,
citing every claim and flagging anything it can't back up → a human reviewer approves or flags each
statement → export a branded, presentation-ready PPT/PDF deck. See **What we built** below for the full
breakdown, and **How it's built** for the stack.

## How to run it

```bash
# Agent (backend) — local dev
cd PitchPilotAgent && agentcore dev --port 8090
# Agent — deploy to AWS
agentcore deploy

# UI v1 — React/Vite SPA, calls the agent + DynamoDB directly from the browser
cd headstart-ui && npm install && npm run dev

# UI v2 — independent rewrite of the same UI, same backend contract
cd headstart-ui-2 && npm install && npm run dev -- --port 8512
# UI v2 — build + deploy to its own S3/CloudFront stack
cd headstart-ui-2 && npm run deploy
```

## AWS services used

- **Amazon Bedrock** — model invocation (Claude, via AgentCore Runtime)
- **Amazon Bedrock AgentCore** — agent hosting/runtime, memory, web search, observability
- **Amazon Cognito** — User Pool (sign-in) + Identity Pool (temporary AWS credentials for the browser)
- **Amazon DynamoDB** — pitch packs, approvals, activity log; Streams → Lambda mirror for the audit trail
- **AWS Lambda** — DynamoDB Streams processing for the tamper-resistant activity log
- **Amazon S3** — static hosting for the UI v2 build, deployment artifacts
- **Amazon CloudFront** — CDN/HTTPS in front of the S3-hosted UI v2, and in front of this workshop environment itself
- **AWS CDK** — infrastructure as code for both the agent runtime (`PitchPilotAgent/agentcore/cdk`) and the UI v2 hosting stack (`headstart-ui-2/infra`)

## Other services / libraries used

- **Strands Agents SDK** — the agent framework running on AgentCore Runtime
- **React + Vite + TypeScript + Tailwind CSS** — both frontends
- **pptxgenjs / jsPDF** — client-side PPT/PDF export generation
- **SQLite + Titan embeddings** — local permission-filtered knowledge retrieval
- **amazon-cognito-identity-js / AWS SDK for JavaScript v3** — auth + DynamoDB access from the browser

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
headstart-ui/      React frontend v1 (Vite dev server, served via $WORKSHOP_URL/app/8511/)
headstart-ui-2/    React frontend v2 — independent rewrite, same backend, hosted on its own S3/CloudFront
docs/              architecture, security, responsible-AI, audit-trail write-ups
brand-templates-reference/   client-provided PPT templates (source of theme/logo data)
```

## Getting started

See **How to run it** above for the quick version. In short:

```bash
# Agent — local dev
cd PitchPilotAgent && agentcore dev --port 8090

# Agent — deploy
agentcore deploy

# Frontend v1
cd headstart-ui && npm install && npm run dev

# Frontend v2
cd headstart-ui-2 && npm install && npm run dev -- --port 8512
```
