# Independent adversarial review

Review the selected task or phase in a fresh context where possible. Your job is to verify the implemented behavior, not accept the implementer's summary. Read the requirement IDs, permission/state-machine contracts, changed files and actual test outputs.

Inspect the real app, API and database paths. Run relevant tests yourself where tools permit. For visible changes, open the application, exercise the controls and inspect screenshots. Distinguish a test that asserts the intended outcome from one that merely reproduces the implementation's current behavior.

Prioritize:

- Unauthorized access through alternate IDs, server-rendered data, cache, media, metadata, exports and calendars.
- Last-seat races, plus-one edits, approval/waitlist interactions and worker retries.
- Payment webhook authenticity, duplicates, account scope, hold expiry, refunds and one-time admission.
- Missing loading/error/empty states, unusable mobile controls, keyboard problems and motion/contrast failures.
- Fake integrations, placeholder handlers, overly permissive roles, disabled tests, unsafe casts, hard-coded demo data, hidden TODOs and unsupported provider claims.
- Migration/recovery behavior, external spend, secret handling and dependency provenance.

For every finding, give severity, requirement ID, exact file/route, reproduction, observed result, expected result and a minimal fix direction. Separate verified defects from concerns that need investigation. Do not produce generic warnings without a code or behavior reference.

Return pass, fail, or blocked for each requested acceptance condition. A missing environment, key, device or test is blocked, not pass. Do not approve publication or live money on the owner's behalf. Update review evidence without silently rewriting the implementation or its requirements.
