---
name: graphify
description: Use when mapping architecture, tracing dependencies, understanding unfamiliar or large codebases, analysing cross-file impact or exploring relationships among code, documentation and schemas. Not for simple isolated edits.
---

# Graphify and codebase mapping

- Map relationships only to answer the task: module boundaries, dependency paths, ownership, callers, duplicated implementations and data or control flow.
- Use Graphify or another graph-based tool if available and useful; otherwise trace with repository search and inspection.
- Treat graphs as navigation aids, not authoritative proof. Confirm conclusions in actual source files.
- Avoid full-repository graphing for narrow changes.
- Identify affected counterparts, tests, interfaces and regression risks.

## Upstream
https://github.com/Graphify-Labs/graphify
