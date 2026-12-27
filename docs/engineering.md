# Engineering guide

## Existing projects

Run the installer from a reviewed copy of this template. Start with a clean target worktree or preserve the current diff. The target must be a Git root. Installation does not edit your project manifest, CI, existing settings or ignore rules.

If the preview reports conflicts, compare each named path. For a manually managed project, copy the missing paths in the preview and merge the conflicts yourself. For `AGENTS.md`, keep the target’s build commands and add the routing section. Keep each skill name so `doctor` can check discovery. For `.codex/config.toml`, merge the agents setting into the existing table if desired. Preserve local permission policy. Resolve role or skill name collisions explicitly. The installer will continue to report locally customized files as different on future updates. It has no force mode.

Add `.workflow/` to the target’s ignore file, review all changes and start a fresh Codex thread. Run `doctor` to check the required files, simple skill headers, role fields and TOML syntax. This cannot establish that the current client loaded a policy, invoked a skill, or accepted every version-specific setting. Ask the client which instructions apply and inspect the skill picker. If the client rejects an optional configuration key, use its supported equivalent or remove that setting.

To remove the kit, use the adoption diff. Remove only unmodified template files and undo the merged sections. Keep product guidance and user edits. Local receipts can be discarded once no one relies on them.

## First session

Try this prompt in a newly adopted project.

> Inspect the current project without changing it. Trace one customer action from entry to durable state. Find the canonical development and validation commands from CI and manifests. Identify one high-risk assumption and the cheapest experiment that would test it. Flag anything you could not verify.

`inspect` lists common manifests, CI files, browser configuration and npm script names. It includes nested packages and leaves command execution to the operator. Inspect package-specific instructions, generated files, service dependencies and the working diff before choosing a check. On a new project, record only the non-obvious conventions once a runnable path exists.

## Decide how much work is useful

| Signal | Increase confidence by | Stop when |
| --- | --- | --- |
| Local text change | Checking the actual output and affected references | Content is right and neighbors still render |
| Unclear defect | Comparing competing explanations with one discriminating probe | Original reproduction and neighboring behavior pass |
| External dependency | Checking installed surface and versioned primary evidence | A local test settles the decision or a limitation is explicit |
| Cross-package contract | Tracing a producer and consumer, including mixed versions | Compatibility and recovery are exercised |
| State or money | Checking idempotency, rounding, authorization and partial failure where applicable | Durable state satisfies the invariant |
| Interface | Using actual renders and an end-to-end action | The outcome and materially affected states are inspected |

Use the narrowest boundary that can expose the failure. A test of a mocked repository cannot demonstrate persistence. A unit test can demonstrate a rounding rule. A visual judgment requires an image the reviewer actually saw. Keep operational checks separate from personal preference.

## A worked example

A promotion has a zero sale amount. A buyer sees full price after reload.

1. Compare the saved record, API response and rendered price for no sale, a free sale and a nonzero sale. Identify the first place zero turns into the list amount.
2. Run the same assertion against the original and the change in separate fixtures. If the defect is in serialization, a component snapshot alone will miss it.
3. Exercise the real read after saving. Check that adjacent products and nonpromotional orders are unchanged.
4. For a change to shared pricing, ask `behavior_reviewer` to challenge the behavior using the brief and raw diff. Reproduce findings before editing. A solo pass must be described as a self-review.
5. Record the relevant project commands. Report the price cases, persistence observation and any gap, such as a browser that could not launch.

## Local check records

```sh
python3 workflow/flow.py check unit -- npm test
python3 workflow/flow.py check types -- npm run typecheck
python3 workflow/flow.py gate unit types
```

Replace the example commands with real project scripts. The utility forwards output and stores command arguments, timestamps, elapsed time, exit code, HEAD and a digest over Git-visible working files, including untracked files, paths, modes and symlink targets. It excludes ignored untracked files and `.workflow/`. It refuses special files, submodule directories and redirected state paths. Use project-native checks for those worktrees. A complete snapshot reads all included files. Prefer direct focused tests during rapid edits in a large monorepo.

Checks use an argument vector without a shell. They have the same authority as the caller. Never pass secrets on the command line. A writing check is stale until the changed files stabilize. Do not run two checks with the same slug concurrently. Changes to HEAD invalidate a receipt even if the files match. The gate cannot see changes to external services, environment variables, ignored outputs or dependency caches. Use fresh environments for release evidence. CI should rerun commands from reviewed source.

## Long work and recovery

```sh
python3 workflow/flow.py checkpoint billing --goal "Persist a free promotion" \
  --done "Storage retains 0. The client fallback still needs a regression test." \
  --next "Compare a fresh browser read with the saved amount."
python3 workflow/flow.py resume billing
```

A stale checkpoint still prints its contents and returns a failing exit status. Reconcile it with the current worktree. Checkpoints are local to this checkout and overwrite the same slug. Put shared decisions in the project’s existing architecture record. For another checkout, transfer a sanitized plan through the team’s normal review process. Never copy raw session histories or credentials. If the client offers Goal mode, set an observable goal and a stopping condition. The kit requires no continuous background loop.

## Autonomy and review

The project assigns specialist questions through skills. The main thread retains integration responsibility. Specialists inherit permissions. A no-edit instruction cannot enforce filesystem isolation. Use native read-only sessions for enforceable review boundaries. Keep write tasks in separate worktrees when parallelism is useful. Review combined behavior after integration. Do not enable automatic trust, broad network access or publication for convenience.

When checks fail, distinguish product failures from infrastructure problems. If the next attempt would repeat the same observation, change one variable or revisit the premise. Preserve a minimal failing example. Promote recurring defects to a test or structural check. Keep a proposed workflow change only after a controlled comparison.

## Release and verification decisions

For a verification request, inspect the candidate and collect missing evidence without changing the product. For test design alone, propose a failure-sensitive test and stop. A request to implement and verify includes in-scope repairs. Verify the repaired path and review affected findings. If the next attempt would add no information, isolate a disputed assumption before editing again.

The command gate reports `failed` for current failed commands, `incomplete` for missing, invalid, stale or unfinished checks without a current failure, and `passed` when every named receipt is current and successful. Both negative outcomes exit nonzero. The gate cannot see whether the test runner selected any relevant tests.

Use `$assess-release` for a release decision. Identify the candidate, environment, required behavior, monitoring criteria and recovery path. For example, an export API can return success while a retry writes the file twice. A failed once-only requirement blocks release even when other evidence is absent. A backup from an older revision leaves a required current recovery test incomplete. Reassess after observing the repaired candidate. A readiness assessment grants no deployment authority.

The installer preflights destination files and directories. A temporary `.workflow-install.lock` directory prevents concurrent installers. A preview creates no lock. If interrupted, inspect the target and verify no installation is running before removing an abandoned empty lock. Existing custom files stay under your control.
