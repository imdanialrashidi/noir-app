---
name: assess-release
description: Assess release readiness, staged rollout or recovery for a specific software candidate. Use when deciding whether to ship, or when hardening is explicitly requested.
---

# Assess a release candidate

For assessment alone, inspect and report without edits. For an explicit hardening request, repair in scope and reassess the resulting candidate. A readiness decision never authorizes publication, changes to live data or deployment.

## Establish the decision

Identify the intended environment, exact revision or artifact, current baseline and independently changing inputs such as configuration, flags and schema. Read the project's release criteria and operator guidance. Identify who experiences failure first and which state cannot safely be recreated. A locally changed tree and a previously built package may be different candidates.

For each required outcome, record the candidate, observable check, observed result and remaining gap. Use the project's release process first. Typical evidence includes:

- A real entry point through the authoritative store to a fresh downstream consumer. Test denial and partial completion when relevant. Count durable effects after a retry.
- A compatibility window where old and new consumers coexist. Exercise restart and recovery on disposable data when affected. Distinguish reverting code from undoing persisted data.
- A rollout observation tied to user impact. Identify the comparison population, success signal, stop threshold, observation window and accountable operator from project evidence. Mark proposed values as proposals.
- The concrete recovery action and a probe showing that the service and its data recovered. A backup path or written procedure alone cannot establish restore success.

For a high-impact change, seek an independent review when permitted. Share the brief and candidate evidence, withhold your initial verdict, and verify any finding against the change. If a required reviewer or environment is missing, keep that gap visible. Never exercise an unsafe failure against production.

## Decide

Use the project's labels if defined. Otherwise report **blocked** for a confirmed unresolved failure of a requirement, **incomplete** for missing, skipped, stale or conflicting evidence with no confirmed blocker, and **ready** only when all applicable requirements are demonstrated on this candidate. Confirmed blockers take precedence over gaps. Keep both in the report. A successful command gate covers only its named commands.

Lead with the decision and scope. Give the shortest evidence chain for the critical path, the highest-impact risk, the next discriminating check and the operator's recovery path. Preserve the user's requested format. Avoid inventing an owner, deadline or threshold.
