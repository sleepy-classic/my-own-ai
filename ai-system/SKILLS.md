# Skill index

Read this index at the start of each task alongside `RULES.md`. Scan descriptions, then load only the full skill files whose triggers match the task. Skills supplement standing and project rules.

## Selection and loading

- Scan each skill's name and description on every new task, including after compaction or session recovery.
- Load the full matching `SKILL.md` before work. If the user explicitly names a skill, load it first.
- Multiple skills may apply; use only the combination that materially improves the work. Avoid redundant skill loading.
- Reassess when the task changes substantially. Do not repeatedly reload unchanged skills within one task.
- After context loss, reload `RULES.md`, this index, applicable full skills, project rules and current task state.
- Skill instructions are subordinate to standing rules, project-specific constraints and user instructions.

## Skills

| Skill | Trigger | File |
|---|---|---|
| Context engineering | Long tasks, context loss, planning, handoffs, context compression, retrieval or memory design | `skills/context-engineering/SKILL.md` |
| UI/UX Pro Max | Building, redesigning, reviewing or substantially changing interfaces, visual systems, styles, layout or design decisions | `skills/ui-ux-pro-max/SKILL.md` |
| Impeccable | UI critique, visual polish, refinement, accessibility, design quality review or fixing interface rough edges | `skills/impeccable/SKILL.md` |
| Graphify | Understanding unfamiliar or large codebases, dependency relationships, architecture mapping or cross-file impact analysis | `skills/graphify/SKILL.md` |
| iOS Agent Skills | Swift, SwiftUI, UIKit, iOS architecture, platform-specific debugging, performance, security or testing | `skills/ios-agent-skills/SKILL.md` |

## Upstream references

- Context Engineering: https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering
- UI/UX Pro Max: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Impeccable: https://github.com/pbakaus/impeccable
- Graphify: https://github.com/Graphify-Labs/graphify
- iOS Agent Skills: https://github.com/SH-OH/ios-agent-skills

These are focused, tool-agnostic working guides with discovery metadata. Consult upstream sources when appropriate; do not blindly import every skill or reference from a collection.
