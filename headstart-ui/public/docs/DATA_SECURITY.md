# PitchPilotAgent / Headstart — Data Security

Six controls, implemented and verified against the real deployed resources (not just local dev).

## 1. IAM least privilege on the agent's execution role

The CDK-managed execution role (`AgentCore-PitchPilotAgent-ApplicationRuntimePitchPi-gon2Pslhg2ZC`) ships with broad `bedrock:InvokeModel*` access (`foundation-model/*`, `inference-profile/*`) by default.

**Control:** a separate inline policy, `DataSecurity-ScopeBedrockModelAccess`, adds an explicit `Deny` with `NotResource` covering only the three model/profile ARNs this agent actually calls (Claude Sonnet, Titan embeddings, the cross-region inference profile). Explicit deny always wins over the CDK-managed allow, and because it's a separate policy object, it survives future `agentcore deploy` runs rather than being reverted by CDK drift reconciliation.

Validated with `aws accessanalyzer validate-policy` (zero findings) before applying. Verified post-change against the live deployed runtime: a plain prompt still returns correctly, and `search_case_studies_and_proposals` still returns real relevance scores — confirming both the Claude Sonnet call and the Titan embedding call work under the scoped-down role.

## 2. Secrets audit

Searched `PitchPilotAgent/app`, `headstart-ui/src`, and `test-harness` for hardcoded secrets (`sk-...`, `AKIA...`, literal `password=`/`api_key=`/`secret=` assignments), for `os.getenv`/`os.environ` calls implying a secret, and for the exact demo passwords used in this session. Zero hits across all patterns — no credential is checked into the repository.

## 3. Input validation at the agent entrypoint

`main.py`'s `_extract_prompt` now rejects, with a clean error (not a stack trace), any payload where:
- `rfp` exceeds `MAX_RFP_CHARS` (200,000 chars, ~110 pages — real RFPs are far shorter)
- `prompt` exceeds `MAX_PROMPT_CHARS` (10,000 chars)
- either field is present but not a string

Accepted text has control characters stripped (`_strip_control_chars`) before being added to the prompt, closing off control-character smuggling while preserving the whitespace/newline layout `_paginate` depends on for citation markers.

The `invoke` entrypoint catches `ValueError` from this validation and yields `{"event": {"error": {"message": ...}}}` instead of letting an unhandled exception surface a stack trace to the caller.

Verified: an oversized (250,000-char) RFP payload correctly returns the length-limit error over SSE (HTTP 200, error event — not a transport failure); a normal RFP payload still produces a valid `pitchPack` event, both locally (`agentcore dev`) and against the deployed runtime.

## 4. Encryption at rest — DynamoDB

`PitchPilotApp` was upgraded from DynamoDB's default AWS-owned-key encryption (which reports `SSEDescription: null` in `describe-table` — a documented quirk, not "unencrypted") to an explicit AWS-managed KMS key:

```
aws dynamodb update-table --table-name PitchPilotApp --sse-specification Enabled=true,SSEType=KMS
```

Confirmed via `describe-table`:
```json
{ "Status": "ENABLED", "SSEType": "KMS", "KMSMasterKeyArn": "arn:aws:kms:us-west-2:077870616908:key/dda1cb40-46b3-4cea-9b1a-0d84eae315f2" }
```
No added cost or key-policy maintenance burden (AWS-managed key), but the encryption is now auditable instead of implicit.

## 5. Encryption in transit

No code change — all three hops the app makes are AWS service HTTPS endpoints, which only accept TLS by default:
- Browser → Cognito User Pool / Identity Pool (`cognito-idp.*.amazonaws.com`, `cognito-identity.*.amazonaws.com`)
- Browser → AgentCore Runtime invoke endpoint (`bedrock-agentcore.*.amazonaws.com`)
- Browser → DynamoDB (`dynamodb.*.amazonaws.com`)

None of these endpoints offer a plaintext HTTP option, so there's nothing to misconfigure here — this item is a confirmation, not a fix.

## 6. Restricted-document isolation (two layers)

**Layer 1 — retrieval never surfaces restricted text.** `knowledge/retrieval.py`'s `KnowledgeBase.search()` filters out any document with `permission_level != "public"` unless `include_restricted=True` is explicitly passed internally. `excluded_count()` calls `search(..., include_restricted=True)` only to compute a `len()` — it has no code path that returns a `Document` or its `full_text`. `knowledge/tools.py`'s `_format_hit()` only ever receives documents already filtered to public by `search()`.

This is now covered by an automated test, `knowledge/test_permission_isolation.py`, run against the real `knowledge.db` (330 documents, including the real restricted set — `Credential-13.docx`, `Credential-77.docx`, `ProposalResponse-5.docx`, `Resource-9.docx` — and real Titan embedding calls, no mocks):
- `search()` never returns a restricted document when queried by its own title (the case most likely to leak if the filter broke)
- `excluded_count()`'s source contains only `return len(...)`, never a reference to `full_text`
- both tools' (`search_case_studies_and_proposals`, `match_experts`) JSON output never contains a restricted filename, permission level, or a substring of restricted full text — checked both per-field and against the fully serialized response
- the exclusion mechanism actually engages for a restricted-matching query (`excluded_restricted_count >= 1`), not just vacuously passing

All 5 assertions pass. Run with `uv run python -m pytest knowledge/test_permission_isolation.py -v`.

**Layer 2 — per-user DynamoDB row isolation.** Separately from document permissions, each signed-in user's own data (pitch packs, review decisions, activity log) in `PitchPilotApp` is isolated at the IAM layer, not just in application code. The Cognito Identity Pool's authenticated role (`PitchPilotIdentityPoolAuthRole`) carries a policy condition:

```
"Condition": { "ForAllValues:StringEquals": {
  "dynamodb:LeadingKeys": ["USER#${cognito-identity.amazonaws.com:sub}"]
}}
```

`cognito-identity.amazonaws.com:sub` resolves to the Cognito **Identity Pool**'s `IdentityId` (format `region:uuid`) — distinct from the Cognito User Pool JWT's `sub` claim. The frontend (`src/lib/aws.ts`) resolves this explicitly via `GetIdCommand` + `GetCredentialsForIdentityCommand` and partitions every row under `USER#<identityId>`, so a user's AWS credentials are only ever authorized to read/write their own rows — enforced by IAM, independent of any application-level check. Verified with a raw CLI reproduction: `initiate-auth` → `get-id` → `get-credentials-for-identity` → `put-item` succeeds with the correct key and would be denied (as originally observed) with the wrong one.

## Explicitly out of scope for this pass

Responsible AI (guardrails, grounding checks, adversarial evals) and Audit Trail (tamper-resistant logging, PITR, retention policy) were presented as plans but not authorized — only the Data Security pass was approved. Do not treat this document as covering those.
