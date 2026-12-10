# PitchPilotAgent / Headstart — Audit Trail

Three controls, implemented and verified against the real deployed resources. A fourth item (CloudTrail) was discussed but intentionally skipped — see below.

## 1. DynamoDB Point-in-Time Recovery (PITR)

`PitchPilotApp` now has continuous backups enabled with a 35-day recovery window:

```
aws dynamodb update-continuous-backups --table-name PitchPilotApp --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true
```

Confirmed via `describe-continuous-backups`: `PointInTimeRecoveryStatus: ENABLED`, `RecoveryPeriodInDays: 35`. Protects against accidental overwrite or delete of pitch packs, review decisions, or activity entries — any point in the last 35 days can be restored to a new table. No cost unless a restore is actually performed.

## 2. CloudWatch log retention

The agent's log group (`/aws/bedrock-agentcore/runtimes/PitchPilotAgent_PitchPilotAgent-0D8HaJEu5T-DEFAULT`) previously retained logs indefinitely by default. Set to 90 days:

```
aws logs put-retention-policy --log-group-name "/aws/bedrock-agentcore/runtimes/PitchPilotAgent_PitchPilotAgent-0D8HaJEu5T-DEFAULT" --retention-in-days 90
```

Confirmed via `describe-log-groups`. Only this project's log group was touched — the other agent log groups on the shared instance (`harness_harness_...`, `harness_test_agent...`) were left untouched since they belong to other tracks.

## 3. Tamper-resistant activity logging

**The gap this closes:** `logActivity` (in `headstart-ui/src/lib/dynamo.ts`) writes activity-log rows directly from the browser, using the signed-in user's own temporary AWS credentials. Those same credentials have write access to the user's own `USER#<id>` partition — which means a user could, in principle, edit or delete their own activity-log history after the fact. An audit trail that the subject of the audit can edit isn't much of an audit trail.

**The fix — mirror-on-write, not write-directly:**
1. Enabled a DynamoDB Stream on `PitchPilotApp` (`NEW_IMAGE` view type).
2. Created a second table, `PitchPilotActivityAudit` (same `pk`/`sk` schema, KMS-encrypted), that **no browser-facing IAM role has any permission on at all** — not even read.
3. Deployed a Lambda function (`PitchPilotActivityAuditMirror`) wired to that stream via an event source mapping. It filters for `INSERT` events where `sk` begins with `ACTIVITY#`, and copies them into `PitchPilotActivityAudit`, stamped with `mirroredAt` and the source DynamoDB stream event id.

The Lambda's own execution role (`PitchPilotActivityAuditMirrorRole`) is the only identity that can write to the audit table — scoped to exactly `dynamodb:PutItem` on that one table, plus reading the one source stream. The browser's identity-pool role was not touched and has no grant on `PitchPilotActivityAudit` (confirmed by inspecting its policy document — no reference to the new table).

Net effect: once an activity entry is written, the user who wrote it can still see/use it in their own working table as before, but cannot alter the mirrored copy — only pack data and their own live activity rows are user-writable; the audit mirror is not.

**Verified live:** wrote a real `ACTIVITY#...` item directly to `PitchPilotApp`, confirmed it appeared in `PitchPilotActivityAudit` with a `mirroredAt` timestamp within ~1 second, then cleaned up both the source and mirrored test rows.

## Explicitly skipped: CloudTrail

Full API-level audit logging (who called DynamoDB/Cognito/AgentCore, from where, when) is CloudTrail's job — but CloudTrail is outside this workshop's allowed-services list (Bedrock, AgentCore, Lambda, S3, DynamoDB, DuckDB/SQLite only), so it was not set up. AgentCore's own built-in CloudWatch/X-Ray observability (already enabled) still covers agent-invocation history; it just doesn't cover the Cognito/DynamoDB side the way CloudTrail would. Revisit this only with explicit approval to use a service outside the allowed list.
