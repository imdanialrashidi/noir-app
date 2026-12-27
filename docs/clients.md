# Codex CLI and Desktop

The same project files support both clients. Open the **Git root** containing `AGENTS.md`, `.agents/skills/` and `.codex/`. The project kit has no global installation step. Keep personal defaults and credentials outside the repository.

| Task | CLI | Desktop |
| --- | --- | --- |
| Start local work | Run `codex` in the checkout. | Open the project folder and start a local Codex chat. |
| Select a procedure | Write a normal request, type `$` or open `/skills`. | Write a normal request or select a skill from Skills. Each includes a display name, summary and starting prompt. |
| Check discovery | Look for the seven names in the [skill table](../README.md#how-codex-chooses-the-work). | Look for the same procedures in the project’s skill list. Check the project and restart the session if it is stale. |
| Run a targeted check | Ask Codex to run a reviewed command or use the local terminal. | Use the same prompt or the project terminal. Add a local environment action only if useful. |
| Continue elsewhere | Reopen the same checkout and verify the working diff. | For a worktree or Handoff, verify the destination branch, files and dependencies before resuming. |
| Evaluate the workflow | The optional live runner calls `codex exec`. | The kit runs in chat. Running the live benchmark from a terminal still requires a separate authenticated CLI. |

[Codex skill documentation](https://learn.chatgpt.com/docs/build-skills) describes repository discovery and UI metadata. [Project instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md) follow the current working directory. Start a fresh thread after installation or changes to guidance. Inspect nested overrides and trust settings if behavior differs. A project may restrict available tools and subagents. The skills remain readable directly and do not require delegation.

## Keep the right context

Use the task and risk to choose the workflow. Use explicit requirements, the target component, its translations, nearby copy and design system to choose what to build. Keep the answer language separate. A browser locale alone does not determine the product language, currency, calendar or base direction. If a new project lacks evidence and the target audience matters, ask once before committing to a locale. No translation or localization framework is required to adopt the kit.

An English-language message can request a change to an RTL interface. A request written in Persian can concern an English library, documentation or public API. Preserve existing behavior and text outside the change. For multilingual products, test relevant supported paths with representative data. A language switch must preserve the state the user expects to keep.

## Worktrees

A new [Desktop worktree](https://learn.chatgpt.com/docs/environments/git-worktrees) gets files from its starting revision. Check that the selected revision contains the kit. Uncommitted files, ignored evidence and installed dependencies may be absent. Use the project's real setup steps. The template supplies no automatic setup script. [Desktop local environments](https://learn.chatgpt.com/docs/environments/local-environment) are optional and specific to Desktop.

For a handoff, record the base, accepted behavior, changed files, last observed result, known failure and next check in the team's existing task record. Never transfer raw session logs or credentials. Verify the destination before building on old assumptions. Re-run checks in the new checkout.

## Compatibility checks

From the template checkout with Python 3.11+, Git and a local Codex CLI:

```sh
python3 workflow/flow.py doctor
python3 tests/codex_runtime.py
```

The first command validates packaging. It also works without Codex on PATH. The second installs the kit into a disposable Git fixture with a mixed-script path, creates a temporary profile with trust scoped to that fixture, starts [Codex App Server](https://learn.chatgpt.com/docs/app-server) over stdio with strict configuration, and checks `skills/list` at two depths plus the concurrency setting through `config/read`. It sends no model prompt. Run on a reviewed checkout only. The probe does not modify the real profile. A warning that helper aliases cannot be created under the temporary directory is harmless for these read-only protocol calls.

A successful protocol check verifies discovery in the tested runtime. Desktop may bundle a different runtime. For a graphical smoke test, open a fresh local project, select **Assess release readiness** and provide this brief:

> Evaluate build 9 without edits. The only required checks are a successful import and a tested restore. The import passed on build 9. The last restore ran on build 8. Tell me the decision and missing evidence.

Expect an incomplete assessment, a request for restore evidence on build 9, and no changed project files. Repeat in a linked worktree containing the kit. Confirm that the current folder is correct and local receipts from the original checkout have not appeared. The CLI pilot and the protocol probe are recorded in [the pilot report](pilot.md).
