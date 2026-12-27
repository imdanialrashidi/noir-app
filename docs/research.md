# Evidence behind the design

Research snapshot dated 27 December 2026. Target client for local checks was Codex CLI 0.179.0. Product documentation describes behavior that may change. Engineering reports are case studies. Neither establishes that the same configuration will improve every project.

## Codex integration

| Source | Design consequence | How to challenge it |
| --- | --- | --- |
| [Codex best practices](https://learn.chatgpt.com/guides/best-practices) and [repository instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md) | A short root entry point identifies project-specific tools, decision points and acceptance expectations. | Compare with bare and minimal guidance. Check for contradictory nested instructions. |
| [Build skills](https://learn.chatgpt.com/docs/build-skills) | CLI 0.176.0 and later can omit descriptions from the initial skill list. Task names carry meaning. Detailed procedures load on demand. | Try natural requests and explicit mentions separately. Inspect both activation and output. |
| [Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) | Four optional specialists inherit permissions. Set a modest concurrency limit and leave the model unset. | Compare against the no-roles variant. Verify actual delegation before attributing an effect. Two is a local starting value. |
| [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) and [Codex as a platform](https://developers.openai.com/blog/codex-as-a-platform) | Use the CLI for batch experiments. Keep the interactive client in charge of tools, permissions and session state. | Recheck flags, event parsing, trust and real authentication after upgrades. |
| [Hooks](https://learn.chatgpt.com/docs/hooks) | Avoid mandatory hooks that require separate trust. Run checks explicitly and repeat them in CI. | Introduce a targeted hook only for a demonstrated recurring failure, then measure interruptions and false blocks. |
| [Long-running work](https://learn.chatgpt.com/docs/long-running-work) and [long-horizon Codex tasks](https://developers.openai.com/blog/run-long-horizon-tasks-with-codex) | Persist the next observable objective outside chat for long projects. Check tree identity on resume. | Alter a file after a checkpoint. Test compatibility in a fresh session. |

## Context and implementation

OpenAI’s [Harness engineering](https://openai.com/index/harness-engineering/) describes a team making its application, logs, tests and architectural constraints legible to Codex. The kit borrows the principle of accessible feedback. Each project must supply its real commands and domain invariants. A universal validation command could silently skip a service.

Anthropic’s [context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) supports retrieving specific evidence when needed. [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) found higher average inference cost and no general success benefit in the evaluated settings. These findings motivated a small routing file, on-demand inspection and a comparison against less guidance. The template’s size check is a maintenance budget, not an empirically optimal token limit.

[Claude Code best practices](https://code.claude.com/docs/en/best-practices) emphasizes observable checks. Anthropic’s [long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) documents premature completion and failure to exercise full journeys. The kit distinguishes code execution, durable outcomes and user-visible effects. A receipt records execution and source identity. The other claims require their own observations.

Anthropic’s [harness experiments](https://www.anthropic.com/research/harness-design-long-running-apps) show that the usefulness of extra planning and evaluation depends on model capability and task difficulty. [Evidence from scaling agents](https://www.anthropic.com/institute/scaling-agents) reports time benefits for parallel teams in the tasks studied. Neither result predicts the best team size for a local product repository. Start with an independent question where another perspective could affect the result. Reassess after model changes.

## Evaluating the evaluator

- OpenAI’s [Testing Agent Skills Systematically](https://developers.openai.com/blog/eval-skills) motivates checking outcomes, process and efficiency separately. The runner captures bounded diagnostics and examines artifacts. It does not award points for following an exact tool sequence.
- Anthropic’s [Demystifying evals](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) distinguishes occasional success from consistent performance. Fresh projects and repeated paired trials make that distinction observable. [Infrastructure noise](https://www.anthropic.com/research/infrastructure-noise) explains why host resource changes can confound the scores.
- OpenAI’s [SWE-bench Verified analysis](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) and [follow-up on coding evaluations](https://openai.com/index/separating-signal-from-noise-coding-evaluations/) document coverage gaps, overly restrictive tests and ambiguous tasks. [Mutation-guided diagnosis](https://arxiv.org/abs/2604.01518) motivates the deliberate faulty controls. Detecting one faulty implementation is a lower bound on sensitivity.
- OpenAI’s [evaluation guidance](https://developers.openai.com/api/docs/guides/evaluation-best-practices) discusses pairwise judgments, position bias and human calibration. The kit randomizes A/B order, allows abstention and keeps the evidence for each decision. Human and model assessments can disagree.
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use) informs the pinned checkout action, read-only repository permissions and omission of model credentials from CI.

## Interface work

[OpenAI frontend guidance](https://developers.openai.com/api/docs/guides/frontend-prompt) and [Anthropic’s design experiment](https://www.anthropic.com/research/harness-design-long-running-apps) informed the product brief, deliberate visual direction and separate render critique. The kit avoids imposing a house style on unrelated products.

[Playwright best practices](https://playwright.dev/docs/best-practices) supports isolated browser contexts and user-facing locators. [Visual comparisons](https://playwright.dev/docs/test-snapshots) explains rendering variability across environments. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) provides criteria for reflow, keyboard use and visible focus. The browser cases exercise a subset of behaviors. A full accessibility assessment still requires manual review and broader coverage.

## DSH comparison and decisions

The current reference is [DSH Workflow](https://github.com/imdanialrashidi/dsh-workflow). The earlier Pi comparison is historical. We reviewed DSH’s [execution model](https://github.com/imdanialrashidi/dsh-workflow/blob/main/docs/WORKFLOW.md), [quality policy](https://github.com/imdanialrashidi/dsh-workflow/blob/main/docs/QUALITY-POLICY.md), [release procedure](https://github.com/imdanialrashidi/dsh-workflow/blob/main/skills/production/SKILL.md) and [runtime checks](https://github.com/imdanialrashidi/dsh-workflow/blob/main/tests/dsh-load.mjs) as design examples. The following choices use independent primary sources.

| Question suggested by DSH | Evidence and decision |
| --- | --- |
| Can a clean test run justify release? | [Google SRE on canary releases](https://sre.google/workbook/canarying-releases/) discusses signals, exposure and rollback. The release skill ties findings to a specific artifact and separates operator readiness from passing commands. |
| How can reviews avoid noise? | [Claude Code team review practices](https://claude.dev/blog/solving-code-review-at-anthropic/) describe checking findings before surfacing them. The review skill validates reachable problems and limits another pass to affected findings. We do not require multiple agents to vote on each issue. |
| Should test design always be separate? | [Claude Code team verification practices](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/) distinguish whole journeys, properties and differential tests. The verification skill selects among them and supports a case-design-only request. A quick fix needs no new skill. |
| How do we know the runtime sees the kit? | The [App Server API](https://learn.chatgpt.com/docs/app-server) exposes actual discovery. The local probe checks enabled names, paths, UI metadata and effective configuration using a temporary profile. DSH-specific commands and global instruction paths would be unreliable here. |
| What survives a new session? | [Codex worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees) isolate working files. The linked-worktree test checks that versioned guidance travels and ignored state stays local. Project inspection points to existing decisions, runbooks and locale resources instead of generating parallel documents. |
| What determines interface language? | [W3C guidance on direction](https://www.w3.org/International/questions/qa-html-dir.en.html) distinguishes language declaration and directionality. The workflow preserves target conventions. Two browser fixtures vary prompt and browser locale independently from product language. |
