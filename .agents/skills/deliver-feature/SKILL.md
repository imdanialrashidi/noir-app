---
name: deliver-feature
description: Turn a product idea or multi-step feature into a working user journey, including recovery across sessions and changes to existing projects.
---

# Deliver a feature

Identify the actor, triggering action, durable effect and most painful failure. For an open brief, choose a concrete first outcome and explicitly bound it. Resolve only consequential unknowns with the user. For plan-only requests, stop before changes.

Inspect the closest existing path including its data owner and actual validation commands. On a new project, favor a runnable end-to-end example that tests the riskiest assumption early. On an existing one, check consumers and compatibility before changing a public shape. Reuse real boundaries and realistic sample data. Keep demos visibly distinct from production integrations.

Pick the next increment by uncertainty. If persistence is in doubt, save and reopen from a fresh session before refining presentation. If interaction design dominates, use design-and-inspect-ui early. Implement loading, interruption and recovery where the journey can encounter them. Prove the outcome at the receiving boundary. Check an existing journey that shares it.

## Work that spans sessions

Use the project's plan format if one exists. In a handoff, preserve the accepted scope, last proven behavior, relevant source and evidence paths, open risks and next probe. Ignored records are local to one checkout. When switching worktrees or clients, pass a sanitized summary through the existing task record. Verify the base revision, dependencies and pending edits in the destination before trusting prior results. When the local helper is installed, Git is available and .workflow/ is ignored, run
`python3 workflow/flow.py checkpoint NAME --goal "..." --done "..." --next "..."`
from the root. Record decisions and failed hypotheses in --done, distinguishing evidence from assumptions. Replace NAME with a task slug. Omit private details. Before continuing run
`python3 workflow/flow.py resume NAME`. Reconcile changed files, a moved HEAD, earlier failures and new user direction. Re-run a small acceptance probe even on a matching tree. Resume at the first unproven outcome. Do not replay old commands blindly.

For independent work, separate ownership by package or worktree. Integrate and verify the combined result. Stop at the requested delivery boundary.
