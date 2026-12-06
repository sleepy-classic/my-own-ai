---
name: context-engineering
description: Use for long or multi-stage tasks, context compression and recovery, retrieval, handoffs, context persistence or reducing context waste. Not needed for trivial single-step requests.
---

# Context engineering

## Working context
- Treat context as a limited working set. Retrieve relevant excerpts and state, not whole repositories or chat logs.
- Keep established requirements, constraints, decisions, evidence and next actions explicit. Separate verified facts from hypotheses.
- Use project and source files as durable truth; conversation recall is supplementary.

## The project handover system
A project-specific rules repository is normally a self-contained copy of the central rules system plus clearly marked project-specific additions. It should declare one canonical location for project handover state.

Treat these three files as a coordinated set:
- `RULES.md`: instructions for working in the project, including when and how to maintain and recover handover state.
- `HANDOVER.md`: stable project scope, architecture, durable constraints and authoritative references.
- `handover/ACTIVE.md`: the latest complete snapshot of the current substantial task, including objective, constraints, decisions, progress, changed files, verification, unresolved issues and next action.

`SKILLS.md` indexes relevant methods; `skills/` contains full skill guidance; `workflows/` contains repeatable procedures. These support the three core files rather than replacing them.

## Recovery and handoff
- On compaction, reset or session reconstruction, reload the operative project rules and skill index, scan skill descriptions, load matching skills, read both handover files, and inspect relevant artifacts and Git status.
- Resume from the last verified checkpoint. Preserve requirements, negative constraints, decisions, failed attempts, unresolved risks and the next action.
- Update `handover/ACTIVE.md` after material progress or decisions and before foreseeable context loss or handoff. Maintain a complete state snapshot, not a prompt-by-prompt transcript.
- Mark substantial tasks completed when finished. Archive dated snapshots only when they have lasting value; do not create an archive for every compaction.
- Do not create handovers for trivial tasks. Do not claim to have updated state at the exact compaction instant when the platform does not expose that event.

## Retrieval
- Search semantically or by exact terms, then inspect only relevant source ranges.
- Prefer authoritative source files, test results and project artifacts over generated summaries.
- Avoid duplicating context that can be retrieved reliably. Summarise large outputs and retain actionable references.
- Do not let compression remove requirements, important negative constraints, unresolved risks or the next step.

## Upstream
https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering
