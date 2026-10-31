# Continue from the recorded state

Read CLAUDE.md, tasks/HANDOFF.md, tasks/PROGRESS.md and the current task records. Inspect git status, recent diffs and unresolved failures before making changes. Do not assume the previous agent's done status is correct: sample its evidence and rerun the relevant checks when the environment or code has changed.

Select the earliest dependency-satisfied task in the current phase. Read its requirement IDs and focused docs. Preserve the chosen architecture and user changes. Do not restart the app from scratch, replace working components for stylistic preference, or conduct another general stack search without a concrete reason.

Implement and verify a complete slice, including negative paths and permissions. Use scoped subagents only when available and beneficial; isolate concurrent changes. Never run agents against the same migration or shared contract simultaneously without an integration owner.

After repeated failures without new evidence, preserve a reproducible case, investigate the root cause and request an independent review rather than looping. Mark genuine external blockers and work on another ready branch. Do not edit acceptance criteria to make the task pass.

At a context boundary, record the exact last command/results, uncommitted changes, unresolved hypothesis, and next action. Update tasks/features.json, tasks/backlog.json, tasks/PROGRESS.md and tasks/HANDOFF.md consistently. Do not claim the next session will run by itself.
