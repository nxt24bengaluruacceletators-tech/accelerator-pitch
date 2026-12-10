# Calling PitchPilotAgent from the React frontend

The deployed agent accepts two inbound auth methods:

- **IAM (SigV4)** — for backend services / CLI with AWS credentials.
- **CUSTOM_JWT (Cognito)** — for the browser frontend, which can't hold AWS credentials. Use this one.

## Cognito User Pool (agent auth + sign-in)

| Field | Value |
|---|---|
| Region | `us-west-2` |
| User Pool ID | `us-west-2_VnROKLpbw` |
| App Client ID | `4bb31p5uuet02a6lka1tjcdknf` (public client, no secret) |
| Discovery URL | `https://cognito-idp.us-west-2.amazonaws.com/us-west-2_VnROKLpbw/.well-known/openid-configuration` |

A demo user exists for testing (username `pitchpilot-demo` — get the password out of band, not from this file). Sign-up/login UI is on the frontend team — any Cognito client library (Amplify, amazon-cognito-identity-js, or raw `InitiateAuth`) works against this pool. **Use the ID token** (not the access token) for calling the agent — it carries the `aud` claim the runtime is configured to check.

## Cognito Identity Pool (DynamoDB persistence — pitch packs, approvals, activity log)

The agent itself is stateless — it analyzes an RFP and returns a pack. Anything that needs to persist (saved pitch packs, approval decisions, activity log) lives in DynamoDB, written directly from the browser using temporary AWS credentials federated from the same User Pool login. No backend server needed for this.

| Field | Value |
|---|---|
| Identity Pool ID | `us-west-2:859eb77e-e3a5-4c37-906f-c8c32eedcf3b` |
| Federated from | User Pool `us-west-2_VnROKLpbw`, client `4bb31p5uuet02a6lka1tjcdknf` |
| DynamoDB table | `PitchPilotApp` (region `us-west-2`) |

After logging in and getting an ID token, exchange it for temporary AWS credentials:

```js
import { CognitoIdentityClient } from "@aws-sdk/client-cognito-identity";
import { fromCognitoIdentityPool } from "@aws-sdk/credential-provider-cognito-identity";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";

const REGION = "us-west-2";
const IDENTITY_POOL_ID = "us-west-2:859eb77e-e3a5-4c37-906f-c8c32eedcf3b";
const USER_POOL_PROVIDER = "cognito-idp.us-west-2.amazonaws.com/us-west-2_VnROKLpbw";

const credentials = fromCognitoIdentityPool({
  client: new CognitoIdentityClient({ region: REGION }),
  identityPoolId: IDENTITY_POOL_ID,
  logins: { [USER_POOL_PROVIDER]: idToken }, // the same ID token used to call the agent
});

const ddb = new DynamoDBClient({ region: REGION, credentials });
```

**Access is locked per-user at the IAM policy level**, not just in application code: the authenticated role's policy only allows access to items whose partition key equals `USER#<cognito-sub>` for the calling user's own `sub` (enforced via a `dynamodb:LeadingKeys` condition). A user literally cannot read or write another user's items, even with a bug in frontend code.

### Table schema (single table, `pk`/`sk`, both String)

All of a user's items share partition key `USER#<sub>` — query with `KeyConditionExpression: "pk = :pk"` and a `sk` prefix to get one entity type.

| Entity | pk | sk | Notable attributes |
|---|---|---|---|
| Pitch pack | `USER#<sub>` | `PACK#<packId>` | `title`, `status` (`draft`/`approved`/`exported`), `rfpFilename`, `pack` (the full structured pack JSON from the agent — see below), `createdAt`, `updatedAt` |
| Activity log entry | `USER#<sub>` | `ACTIVITY#<isoTimestamp>#<ulid>` | `action` (e.g. `pack_created`, `item_approved`, `pack_exported`), `packId`, `detail` |
| Approved library entry | `USER#<sub>` | `APPROVAL#<itemId>` | `itemId` (a `LIB-####`/`EXP-####` id), `packId` it came from, `approvedAt` |

Use `<sub>` from the decoded ID token's `sub` claim (don't invent your own user id — that's what the IAM condition checks against). Generate `packId`/`ulid` client-side (e.g. `crypto.randomUUID()`).

For the Pitch Packs dashboard, Query `pk = USER#<sub>` with `sk` `begins_with "PACK#"`. For the Activity Log screen, Query with `sk` `begins_with "ACTIVITY#"` (sort key is time-ordered, so results come back chronologically for free). For the Approved Library, `begins_with "APPROVAL#"`.

## Agent endpoint

```
POST https://bedrock-agentcore.us-west-2.amazonaws.com/runtimes/arn%3Aaws%3Abedrock-agentcore%3Aus-west-2%3A077870616908%3Aruntime%2FPitchPilotAgent_PitchPilotAgent-0D8HaJEu5T/invocations?qualifier=DEFAULT
```

(That's the URL-encoded runtime ARN: `arn:aws:bedrock-agentcore:us-west-2:077870616908:runtime/PitchPilotAgent_PitchPilotAgent-0D8HaJEu5T`.)

## Request

Send the RFP text under the `rfp` key (not `prompt`) to get the structured pitch-pack behavior — the agent wraps it with approximate page markers and ends the run by submitting a structured pack. (`prompt` still works for freeform/casual messages, but won't produce a `pitchPack` event.)

```js
const idToken = /* from Cognito login */;
const sessionId = crypto.randomUUID(); // reuse across turns of the same conversation

const response = await fetch(AGENT_URL, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${idToken}`,
    "Content-Type": "application/json",
    "X-Amzn-Bedrock-AgentCore-Runtime-Session-Id": sessionId,
  },
  body: JSON.stringify({ rfp: rfpText }),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = "";
let pitchPack = null;
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.startsWith("data: ")) continue;
    const { event } = JSON.parse(line.slice(6));
    if (event.pitchPack) pitchPack = event.pitchPack; // the final structured result
    // event.contentBlockStart?.start?.toolUse?.name — tool call started, for a progress checklist
  }
}
```

## Response shape

Server-Sent Events, each line `data: {"event": {...}}`. Relevant event types:

- `contentBlockStart` with `start.toolUse.name` — a tool call started. Values: `search_case_studies_and_proposals`, `match_experts` (drive a "searching evidence..." / "matching experts..." progress checklist), or `submit_pitch_pack` (final step — safe to ignore, its payload arrives via the synthetic event below).
- **`pitchPack`** (synthetic event, not from Bedrock directly) — the complete structured result, emitted once near the end of the stream. This is what the frontend should render; don't try to parse it out of text. Shape:

```json
{
  "rfp_analysis": {
    "client_goals": [{ "text": "...", "page": 1 }],
    "scope_of_work": [{ "text": "...", "page": 2 }],
    "evaluation_criteria": [{ "label": "...", "weight_percent": 30, "page": 3 }],
    "key_dates": [{ "label": "Proposal due", "value": "2026-02-01", "page": 1 }]
  },
  "past_work": [
    { "id": "LIB-0040", "type": "case_study", "title": "...", "note": "...", "matched_to": ["..."] }
  ],
  "past_work_gaps": [
    { "title": "...", "matched_to": ["..."], "reason": "..." }
  ],
  "experts": [
    { "id": "EXP-0018", "role_title": "...", "documented_skills": ["..."], "matched_to": ["..."], "evidence": ["EXP-0018"] }
  ],
  "expert_gaps": [
    { "skill": "...", "reason": "..." }
  ],
  "story_outline": [
    {
      "title": "...",
      "criterion_label": "...",
      "statements": [{ "text": "...", "sources": ["LIB-0040"], "status": "verified" }]
    }
  ]
}
```

`id`s (`LIB-####`, `EXP-####`) are stable citation identifiers from the evidence library — they're real but intentionally anonymized (experts are never given invented names, per the "never invent" requirement). `statements[].status` is one of `verified` / `needs_review` / `gap` — a `gap` statement has empty `sources`, meaning there's no real evidence backing it, which the UI should render distinctly (per the Figma's "Headstart will not invent one" copy), not hide.
- `messageStop` — turn finished.

## Notes

- A full RFP run takes 30–60 seconds (multiple tool calls + a long generation) — the UI should show a persistent loading/streaming state, not a short spinner. Use the `toolUse` events to drive the "Analysing" step checklist while waiting for `pitchPack`.
- This Cognito setup is workshop-grade (one shared demo user, no hosted sign-up flow). Treat it as a demo credential, not a production auth system.
- Persistence (saved packs, approvals, activity log) is DynamoDB accessed directly from the browser via the Identity Pool above — see that section for the schema and access pattern. There is no separate backend API for this.
