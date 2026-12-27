---
name: review-change
description: Review a diff, design a compatible refactor or assess architecture, migration risk and concrete regressions.
---

# Inspect a change

For a review request, stay read-only. Determine the comparison point and include staged, unstaged and relevant new files. Separate pre-existing issues. Trace a changed producer through an actual consumer and its failure handling.

For an architectural choice, compare the smallest compatible change against a broader design. Look for an existing owner of the invariant. Examine one direction of dependency, one mixed-version interaction and one rollback. Prefer a reversible seam for uncertain requirements. Include migration order and recovery for persistent state.

When delegation is available and permitted, use architecture_reviewer for a consequential cross-package decision or behavior_reviewer for a high-impact behavioral change. Give the specialist the original request, constraints, base, diff scope and raw observations. Withhold your own verdict. Wait for the review. Validate findings against source or reproduction before acting. Without an independent context, label the review a self-review.

Prioritize reachable correctness, lost data, permissions, compatibility and operational cost. Lead with the most consequential finding. Give its path and line, triggering sequence, consequence and smallest useful remedy. Separate open questions and testing gaps. Drop findings disproved by evidence or unrelated to the change. In an implementation task, fix confirmed issues within scope, verify their consequences and revisit only affected findings. If the same finding recurs without new evidence, isolate the disputed premise before another repair. If nothing actionable remains, say which paths were checked and what remains uncertain.
