---
name: diagnose-regression
description: Reproduce a defect, isolate a failing boundary or escape a debugging loop. Use for unexpected behavior, flaky checks and regressions.
---

# Localize a failure

Find a minimal observation that separates the broken state from the expected one. Capture input, versions, execution context and observable output. Keep user data out of fixtures. Start at the surface where the user sees the bug and follow the first diverging value toward its owner.

- Intermittent failure? Record seed, clock, order, concurrency and state reuse. Reproduce in isolation and in the failing order. Measure frequency over the same trial count before and after.
- A build or tool failed? Try a known-good input under the same runtime before editing product code. Distinguish prerequisites, stale caches and dependency drift from source defects.
- The same symptom persists? Write down competing causes and one observation that changes the ranking. For stale data, compare the write response, a direct read and a fresh client. Avoid a new patch until the observation narrows the cause.

Fix the earliest responsible boundary. Preserve callers and unrelated work. Exercise the original sequence and the closest healthy neighbor. When practical, run the same regression assertion against a disposable copy of the old implementation and the fix. Never reset a user's tree to demonstrate failure. State any reproduction gap, how to check it, and residual uncertainty.
