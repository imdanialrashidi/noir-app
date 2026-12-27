---
name: verify-change
description: Design discriminating tests, verify a candidate against acceptance criteria or assess gaps in existing evidence.
---

# Verify the outcome

For a verification-only request, keep project files unchanged. For test design alone, propose cases without implementing them. For each important behavior identify the trigger, independently expected outcome and a plausible faulty implementation that the test should reject. Compare old and new paths for a compatibility-preserving rewrite. Check invariants over input ranges when examples alone are weak. Follow the actual user journey when the failure spans boundaries.

For each material claim choose an observation that would distinguish the change from a plausible wrong solution. Start with the narrowest reliable probe. Widen to consumers, integration or the full project gate for shared behavior. Read the actual assertions. A skipped suite, stale receipt or zero selected tests is an evidence gap.

| Change | Useful probe |
| --- | --- |
| State or storage | Write, reopen from a fresh client, compare canonical state and neighboring records. |
| Retry or concurrent action | Replay an identical event, vary order and count durable effects. |
| Authorization | Compare allowed and denied fixtures. Verify the denied path leaves state untouched. |
| Parser, format or money | Check boundaries, round trips, rounding mode and a case outside the valid range. |
| Migration | Exercise old and new consumers, partial completion, resumption and recovery on disposable data. |
| Performance | Match inputs, warmup and hardware. Report distribution, sample count and functional parity. |

For a new test, show it rejects the old bug or a focused faulty variant in a disposable copy when safe. Preserve independent expectations. Avoid deriving expected values from the implementation. For a sensitive gap use review-change to obtain a separate assessment when available.

When a durable record helps, run a reviewed command from the project root using
`python3 workflow/flow.py check NAME -- COMMAND ARG...`, then `python3 workflow/flow.py status NAME`.
Use a unique slug for each claim. Check the exit code and actual output. The receipt binds command success to Git-visible files. It cannot certify assertions or external state. Keep credentials out of argv. If a probe changes those files, inspect the diff and rerun after it stabilizes.

Report observed failures separately from unavailable checks. For each required result distinguish passed, failed and incomplete. Missing prerequisites, skipped tests, an empty selection or stale evidence leave that claim incomplete. A confirmed failure takes precedence in the overall verdict. Reuse earlier checks only when the candidate, dependencies, environment and scope still match. Repeated defects warrant a focused regression case. Verify any proposed workflow rule on a positive and a negative example before keeping it.
