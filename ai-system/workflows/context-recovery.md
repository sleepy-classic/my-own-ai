# Context recovery

Run automatically after context compaction, reset, session reconstruction or task resumption:

1. Identify the operative project rules repository. Read its latest `RULES.md` and `SKILLS.md`. For this repository, that is `ai-system/`.
2. Scan skill descriptions and load only matching full skills.
3. Read `ai-system/HANDOVER.md` for stable scope and architecture, then `ai-system/handover/ACTIVE.md` for the latest substantial task state.
4. Inspect relevant artifacts, the current Git branch and status, and existing changes without overwriting or discarding work.
5. Recover the objective, requirements, constraints, decisions, completed work, files changed, verified evidence, unresolved issues and immediate next action.
6. Resume at the next actionable step. Ask only if a material ambiguity cannot be resolved.

## Maintaining task state

For substantial or context-risky work, keep `handover/ACTIVE.md` as a complete, concise snapshot of the current task. Update it after meaningful progress or decisions and before a foreseeable handoff or context loss. Do not log every prompt or tool call.

When a substantial task finishes or is replaced, mark the snapshot completed. Archive it with a date only when it contains useful lasting context, then reset the active file for the next substantial task. Avoid creating an archive for every compaction.

## File responsibilities

- `RULES.md`: working instructions and the rules governing handover.
- `HANDOVER.md`: stable project scope, architecture, constraints and authoritative references.
- `handover/ACTIVE.md`: current task state and next action.
- `SKILLS.md` and `skills/`: skill discovery and task-specific methods.
- `workflows/`: repeatable procedures, including this recovery process.

These files form one system. Read them together as needed; none is a substitute for the others.
