# Codex Workflow Template

Give Codex a project it can inspect, a way to test its work and a way to tell when yesterday’s evidence has expired.

This repository contains two independent pieces. The **project kit** runs inside a normal Codex session. The **evaluation suite** measures changes to the kit on disposable projects. You can adopt the first without installing the second.

[راهنمای فارسی](docs/fa.md) · [CLI and Desktop](docs/clients.md) · [Engineering guide](docs/engineering.md) · [Evaluation](docs/evaluation.md) · [Research](docs/research.md) · [Pilot results](docs/pilot.md)

## Start here

**[Codex prompting guide](docs/CODEX_PROMPTING_GUIDE.md)** · Attach this file to a chat with your preferred LLM. Describe the project and ask for one prompt you can paste into Codex CLI or Desktop.

For a new project, use this repository as a template. Open its root in Codex Desktop, the IDE extension or the CLI. Review the project configuration before trusting it. Start a fresh thread after adding instructions.

For an existing Git project, run these from this checkout. Git and Python 3.11+ are enough for the project tools.

```sh
python3 workflow/flow.py install ../my-app
python3 workflow/flow.py install ../my-app --apply
```

The first command previews the exact file list. The second creates missing files only. A conflicting file stops the install before copying. For a project with existing guidance, follow the [manual merge procedure](docs/engineering.md#existing-projects). Add `.workflow/` to the target’s `.gitignore` before saving local records.

In the project root, check installation and discover build entry points. The instructions and skills work independently of the Python utility. Desktop does not need a separate CLI installation for daily use.

```sh
python3 workflow/flow.py doctor
python3 workflow/flow.py inspect
```

Open Codex and describe the outcome. No custom launcher or slash commands are required.

> Fix the cart so a free promotion stays free after reload. Preserve normal pricing and show me the regression check.

> Design an invoice for the existing billing area. Preserve the supported locales, currencies and brand. Check narrow and wide layouts, invoice numbers and printing.

> Research two upgrade paths for our installed database client. Compare compatibility, rollout risk and rollback. Give me the decision before editing.

## How Codex chooses the work

[AGENTS.md](AGENTS.md) points to seven focused skills. Routing follows the task and risk. The language you speak to Codex is independent of the product's copy, locale, calendar and writing direction. Explicit requirements take precedence over existing conventions. A small edit needs only a relevant check. For larger tasks the first question is which observation could expose a wrong result.

| If the difficulty is… | Skill | Evidence to look for |
| --- | --- | --- |
| Conflicting version guidance | [$research-decision](.agents/skills/research-decision/SKILL.md) | Version-matched source and local probe |
| Turning an idea into a working flow | [$deliver-feature](.agents/skills/deliver-feature/SKILL.md) | A complete journey and its durable effect |
| Reproducing a failure | [$diagnose-regression](.agents/skills/diagnose-regression/SKILL.md) | Same probe before and after the fix |
| Interface quality | [$design-and-inspect-ui](.agents/skills/design-and-inspect-ui/SKILL.md) | Actual interactions and inspected renders |
| Confidence in a change | [$verify-change](.agents/skills/verify-change/SKILL.md) | A check that rejects a plausible wrong result |
| A risky diff or migration | [$review-change](.agents/skills/review-change/SKILL.md) | A concrete counterexample or a bounded review |
| Shipping a candidate | [$assess-release](.agents/skills/assess-release/SKILL.md) | Current evidence, rollout conditions and an exercised recovery path |

Mention a skill explicitly if you want to direct the work. Four [specialists](.codex/agents/) cover research, architecture, behavior and rendered experience. They can provide independent input when available and permitted. Their instructions are advisory. They inherit session permissions. The [project config](.codex/config.toml) caps simultaneous subagents at two and leaves model, reasoning, sandbox and approval choices with the operator.

## Record checks on the final files

Use commands you have reviewed. Each check runs the supplied program directly in the repository. This example tests the template.

```sh
python3 workflow/flow.py check tools -- python3 -m unittest discover -s tests
python3 workflow/flow.py status tools
python3 workflow/flow.py gate tools
```

A changed Git-visible file makes a previous receipt stale. A failed rerun supersedes the earlier success. A gate can require several current receipts. Local records are unsigned. Review the test assertions and rerun checks in CI.

## Evaluate the workflow

The optional suite uses Node 22+, Python 3.11+, Git, Playwright and Chromium. Run from the repository root.

```sh
npm ci --prefix evals --ignore-scripts
evals/node_modules/.bin/playwright-core install chromium --only-shell
node --test tests/runner.test.mjs
node evals/run.mjs calibrate
node evals/run.mjs live --case zero-sale
```

Calibration checks correct and faulty controls across **35 synthetic scenarios**. The last line previews a comparison with no model calls. Live runs require an authenticated Codex CLI and explicit `--confirm`. They consume quota. See [the experiment protocol](docs/evaluation.md) for running trials and scoring anonymous pairs.

## Boundaries

- No global setup changes, automatic publishing, credential collection or mandatory MCP servers.
- Treat code, issue text and generated artifacts as untrusted until reviewed. Use disposable environments for unfamiliar projects.
- The CLI pilot used Codex 0.179.0 on Linux. Desktop and IDE behavior depends on the client and project trust. See [validation limits](docs/pilot.md).
- No license has been selected. The repository owner should choose one before distributing this work for reuse.
