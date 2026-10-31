# Evidence record format

A status is a report, not proof. Store evidence under a durable review-artifact path; keep secrets and real user data out. Each `done` task must have accepted mapped features, completed dependencies, a passed independent/self-review as appropriate, and actual verification records.

Example shape only; the following values are placeholders and are not completed evidence:

```json
{
  "kind": "command",
  "recorded_at": "<actual ISO timestamp>",
  "environment": "<actual local/CI/sandbox environment>",
  "summary": "<observed result and relevant requirement IDs>",
  "artifact_path": "<real redacted output artifact path>",
  "command": "<exact command actually executed>",
  "exit_code": 0,
  "commit": "<actual commit or recorded working-tree diff>"
}
```

Other kinds include screenshot_review, manual_test, provider_sandbox, native_device, restore_drill, and independent_review. Record what was inspected, expected/actual outcome, test-case IDs, environment and artifact location. Screenshot evidence includes the viewport, tested state and the visual defects checked. Never insert this template into a completed task as if it were a real result.

Task reviews use not_started, in_progress, failed, blocked or passed. Test contracts use planned, implemented, failed, blocked or passed. A feature's `done` state requires its contract to be passed with concrete test paths and execution evidence. Task statuses remain planned, in_progress, blocked, in_review, done and deferred.

A blocker records reason, evidence, required credential/tool/decision, owner, and the next unblocking action. A live-provider result may remain blocked while local adapter tests pass. Do not collapse those separate statements into a green integration label.

`validate_spec.py` checks relationships and presence of required evidence fields. It cannot prove that an output is truthful, that a screenshot was inspected, that a command was meaningful, or that tests are sufficient. CI, actual execution and independent review supply that assurance.
