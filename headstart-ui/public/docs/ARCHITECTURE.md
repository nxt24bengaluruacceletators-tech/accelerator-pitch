# PitchPilotAgent / Headstart — End-to-End Architecture & Workflow

Diagram: [`architecture-diagram.svg`](architecture-diagram.svg) (open directly in a browser).

## 1. Components

| Layer | Component | Role |
|---|---|---|
| Frontend | React app ("Headstart"), Vite, served at `/app/8511/` | Sign-in, 7-step wizard, dashboard, library, activity log. No backend server of its own. |
| Auth | Amazon Cognito **User Pool** (`us-west-2_VnROKLpbw`) | Email/password login. Issues the ID token (JWT) used for everything else. |
| Auth | Amazon Cognito **Identity Pool** (`us-west-2:859eb77e-...`) | Federates the User Pool login into short-lived AWS credentials for direct, browser-side AWS calls. |
| Agent | Amazon Bedrock **AgentCore Runtime** — `PitchPilotAgent` | Hosts the Strands agent. Inbound auth is `CUSTOM_JWT` — it validates the Cognito ID token itself; no separate backend sits in front of it. |
| Model | Amazon Bedrock — Claude Sonnet | The actual reasoning/generation, invoked by the Strands agent. |
| Tools | `search_case_studies_and_proposals`, `match_experts`, `submit_pitch_pack` | Python functions registered with the Strands agent; see Part 2 below. |
| Knowledge | Local SQLite (`knowledge.db`) + Titan Text Embeddings v2 | Permission-aware vector search over the evidence library, bundled into the agent's deployment package. |
| Source data | Amazon S3 (`accelerator-pitchpilot-hackathon-2026`) | Original `.docx` case studies, proposals, resumes — ingested offline into `knowledge.db` by `ingest.py`, not queried live. |
| Persistence | Amazon DynamoDB — `PitchPilotApp` | Pitch packs, review decisions, activity log. Written directly from the browser, no backend server. |

## 2. End-to-end workflow (numbered on the diagram)

1. **Sign in.** The browser calls Cognito User Pool `InitiateAuth` (email/password) and receives an ID token (JWT).
2. **Exchange for AWS credentials.** The browser exchanges that same ID token with the Cognito Identity Pool (`GetId` + `GetCredentialsForIdentity`) for short-lived AWS credentials, scoped to an IAM role.
3. **Run the RFP.** The browser `POST`s to the agent's AgentCore Runtime HTTPS endpoint with `{"rfp": "<text>"}` and `Authorization: Bearer <ID token>`. The runtime validates the JWT itself (no API Gateway, no Lambda in front) and streams Server-Sent Events back.
4. **The agent reasons and calls tools.** Inside the runtime, the Strands agent (Claude Sonnet) decides on its own which tools to call, how many times, and with what arguments, to extract the RFP's ask and find evidence — see Part 2.
5. **Structured result.** The agent's last action is a call to `submit_pitch_pack` with the complete structured pack as its argument. The agent code (`main.py`) intercepts that tool call's streamed JSON server-side and emits it as a synthetic `pitchPack` SSE event — the browser never has to parse free-text.
6. **Persistence.** The browser writes the pack, review decisions, and activity entries straight to DynamoDB using the credentials from step 2 — no backend server handles this data. An IAM condition (`dynamodb:LeadingKeys = USER#<cognito identity id>`) enforces that each user can only read/write their own rows, at the IAM layer, not just in app code.
7. **Export.** PPTX/PDF generation happens entirely client-side (pptxgenjs / jsPDF) from the approved statements — no server round-trip.

## Part 2 — How the UI actually uses the agent's tools

This is the part worth being precise about: **the UI never calls a tool.** Tools exist only inside the agent's reasoning loop, on the backend. The UI's only two levers are (a) the request it sends, and (b) the events it reads back from the stream.

### The three tools, and who calls them

| Tool | Called by | Purpose |
|---|---|---|
| `search_case_studies_and_proposals(query, top_k)` | The LLM, autonomously, once per requirement it identifies in the RFP | Returns public evidence from the library (`LIB-####` ids), plus `excluded_restricted_count` and `no_evidence_found` so the model can state a gap instead of inventing one. |
| `match_experts(skills_query, top_k)` | The LLM, autonomously, once per skill area | Returns anonymized resume matches (`EXP-####` ids) with the same gap-signaling fields. |
| `submit_pitch_pack(pack)` | The LLM, exactly once, as its final action | Carries the entire finished pack (RFP analysis, past work, experts, gaps, story outline) as its typed arguments — this is how a free-text model is made to emit well-formed structured JSON: Bedrock's tool-use machinery enforces the schema on the call, so there's no "hope the markdown parses." |

The system prompt (in `main.py`) is what drives this: it tells the model to call the search/match tools for each requirement it finds, never state a claim that didn't come from a tool result, and finish by calling `submit_pitch_pack`.

### What the UI actually sees and does

The UI sends one request — `{"rfp": "<RFP text with page markers>"}` — and then just **watches the SSE stream** for two kinds of events:

1. **`contentBlockStart` events where `start.toolUse.name` is `search_case_studies_and_proposals` or `match_experts`.** The UI doesn't care about these tools' actual return data at all — it only uses the fact that a call *started* to advance the "Building your starter pack" progress checklist (`Analysing.tsx`): first `search_...` seen → mark "Searching the approved library" step done; first `match_experts` seen → mark "Matching experts" step done. This is cosmetic, not functional.
2. **A synthetic `pitchPack` event.** This isn't a real Bedrock event — it's something `main.py` constructs itself, server-side, by buffering the streamed JSON arguments of the `submit_pitch_pack` tool call as they arrive, parsing them once the call completes, and emitting `{"event": {"pitchPack": {...}}}` into the same SSE stream. The UI's agent client (`src/lib/agent.ts`) watches for this one event and, when it arrives, hands the fully-parsed `PitchPack` object to the wizard state (`PackWizardContext`). Every subsequent screen — Brief, Past work, Experts, Outline, Review — just renders fields out of that one object; none of them call the agent or the tools again.

So concretely: **the LLM's tool calls happen entirely inside one streamed HTTP request**, invisibly to the UI except for two "a tool started" progress pings and one final structured payload. The UI has no direct line to `search_case_studies_and_proposals` or `match_experts` — it can't call them itself, see their raw output, or retry one independently. That's deliberate: it keeps "never invent a claim" enforceable in one place (the agent's system prompt + tool schema) instead of being a contract the frontend also has to honor.
