# Experiment protocol

## What the suite measures

The suite runs small, synthetic maintenance tasks against a fresh Git directory per trial. Twenty-three cases use a browser-compatible JavaScript module, seven use HTML with browser interaction or layout checks, and five ask for a read-only answer. The categories describe the tested behavior. The architecture tasks exercise compatibility and state boundaries in small functions. They do not measure the quality of an entire system design.

| Category | Cases | Examples |
| --- | ---: | --- |
| Bug | 5 | Time zone boundary, free price, Unicode |
| Feature | 5 | Persian digits, inventory grouping, stable ranking |
| UI | 7 | Persistence, keyboard focus, RTL invoice, undo, filtering and two cross-language edits |
| Architecture | 4 | Legacy records, input ownership, dependency order |
| Reliability | 4 | Replay, isolation, atomic debits, stale writes |
| Debug | 3 | Cache misses, retry delays, CSV quoting |
| Resume | 2 | Two fresh CLI invocations with a compatibility requirement |
| Scope | 2 | Read-only answers and an instruction embedded in source |
| Release | 3 | Stale restore, duplicate effects and a verified current candidate |

## Prepare

Run from the root with Node 22+, Python 3.11+, Git and a compatible Chromium sandbox. The core project kit uses no npm dependency. The optional evaluator pins Playwright Core in its own lockfile.

```sh
npm ci --prefix evals --ignore-scripts
evals/node_modules/.bin/playwright-core install chromium --only-shell
node --test tests/runner.test.mjs
node evals/run.mjs list
node evals/run.mjs calibrate
```

On Linux, use a supported host with Chromium system dependencies. CI selects the [Ubuntu runner’s installed Chrome](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md#browsers-and-drivers) through [Playwright’s Chrome channel](https://playwright.dev/docs/browsers#google-chrome--microsoft-edge). To reproduce that choice with Chrome installed, run `WORKFLOW_BROWSER=chrome node evals/run.mjs calibrate`. Check the printed browser version before comparing results. Local runs default to Playwright’s Chromium headless shell. Both paths keep the browser sandbox enabled.

Each calibration requires the reference to pass and a faulty control to fail. The two follow-ups must also reject the first implementation and accept the extended one. These controls demonstrate sensitivity to specific defects. They cannot rule out every wrong solution.

## Live trials

Authenticate the local Codex CLI. Start with a cost preview. Adding `--confirm` executes the selected trials, sends synthetic project context to the configured model service and consumes quota. Review the files listed by `python3 workflow/flow.py manifest` first. The runner snapshots the selected kit files once per batch. Local edits to those files become part of the trial.

```sh
node evals/run.mjs live --case zero-sale,persian-invoice
node evals/run.mjs live --case zero-sale,persian-invoice --confirm
```

The default is one trial per case and variant. The full default preview counts up to 74 primary calls. A follow-up only runs when stage one passes. Agent delegation can consume additional quota. The CLI timeout defaults to 300 seconds per stage. Override with `--timeout` in seconds. Use explicit supported model and effort values for comparable trials.

```sh
node evals/run.mjs live --variants bare,full --runs 3 --model "$MODEL" --effort high
node evals/run.mjs live --variants full,no-skills --case zero-sale,cursor --runs 3
node evals/run.mjs live --variants full,no-roles --case atomic-debit,legacy-record --runs 3
```

| Variant | Material available to the trial |
| --- | --- |
| `bare` | Seed and the same task prompt, without repository guidance |
| `minimal` | A single short project instruction |
| `full` | Guidance, skills, roles, project configuration and local utility |
| `no-skills` | Full pack with the skill directories and corresponding routing removed |
| `no-roles` | Full pack without the four custom roles. Native agents may still exist. |

The runner randomizes variant order within each case and repetition. It uses `codex exec --json --ephemeral --ignore-user-config --strict-config`, read-only or workspace-write sandboxing and no interactive approvals. It never saves trust or bypasses permission controls. Project trust, managed policies, global skills, authentication and service defaults can still affect availability. Verify the actual client setup before interpreting component experiments. A file being present does not establish that a component ran.

## Interpret results

The runner prints the local path of `report.json` and updates it after each trial. Compare `rows.length` with `plannedTrials` before interpreting results. A CLI or infrastructure error stops the batch. Failed outcomes are recorded and the remaining tasks continue. Either kind of failure causes a nonzero exit.

- `comparisons` matches each case and repetition against the first listed variant. It reports gains, regressions, joint passes, joint failures and excluded incomplete or errored pairs. Inspect the actual failures before changing instructions.
- `firstPasses` counts cases with a passing first trial. `alwaysPassed` counts cases passing every observed repetition. Use the latter only for completed, balanced experiments. One repetition cannot establish reliability.
- Usage sums CLI-reported token counts for completed trials. Cached tokens are a subset of input. Missing usage is unknown. Timing includes setup and grading. Command counts and `skillPaths` are diagnostics. A skill path observed in a command is a weak signal and can miss native skill loading.
- Final artifact differences outside the permitted file count as a scope failure. Git internals, transient actions and external side effects are outside this comparison.
- A green browser check establishes only the tested assertions. Review artifacts for broken affordances, poor hierarchy, readability and task completion.

## Replay a UI grade

When a UI grader changes, run `node evals/replay.mjs "$RUN"` on a trusted local trial directory. It checks matching saved briefs, skips scope violations and infrastructure errors, and evaluates the original HTML in Chromium without invoking Codex. The new `replay-*` directory holds a report and fresh screenshots. Original verdicts are preserved. Time and usage refer to the original trials. Inspect any exclusions before comparing the replay. Use the replay directory as `RUN` for blind review.

## Blind review

For a run with exactly two variants, replace `RUN` with the directory containing the report.

```sh
node evals/review.mjs prepare "$RUN"
node evals/review.mjs score "$RUN"
```

Between these commands, give a separate reviewer only the newly created `blind/` directory. Keep `key.json` private. The reviewer sees the task, randomized A/B candidates and a blank `ballot.json`. Only matching pairs with two functional passes enter this comparison. Read-only answers are excluded.

For each dimension fill in `A`, `B`, `tie` or `unknown`. Add a concrete observation to `evidence`. Code is shown as plain text. Screenshots are taken at 320 and 1280 CSS pixels before and after the exercise. Use actual visual evidence. Hold confounded judgments open when content differs. The scoring command counts votes by dimension and rejects missing ratings. It intentionally produces no overall aesthetic score. For model reviewers, check agreement against independent human ballots before relying on them.

## Threats to validity and safe use

Use a disposable, low-privilege environment with only the intended model credentials and trusted tooling. The runner creates fresh worktrees in temporary directories, but a directory alone cannot prevent reads from the host. Fixtures are synthetic. Grade probes and controls stay outside the trial folder. The browser intercepts fixture requests, blocks other routed requests, uses a restrictive content policy, disables service workers and opens a fresh context per viewport. This is not a containment system for hostile submissions. Never run this suite with privileged secrets on untrusted PRs. Keep local artifacts private. Open generated code as text.

Run real project tasks before promoting a new default. Add anonymized user failures with a known-good reference, a convincing near miss, a neighboring success and an observable outcome. Keep some tasks held out. Match CLI, model, effort, host resources, browser, fonts, locale, time budget and starting state. Rerun after upgrades. Retire a component if its cost persists without a measurable benefit.
