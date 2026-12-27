# Pilot results

Six live Codex CLI invocations on 27 December 2026 tested two task types and exposed a grading defect. These are development observations. They provide no statistically reliable ranking of the kit, stock Codex or the Pi project.

## Setup

Linux, Codex CLI 0.179.0, Node 26.15.0, Playwright Core 1.66.1, Chromium 161.0.8219.4. One execution of each variant per brief with the same CLI defaults. Model and effort were not pinned. Project guidance varied between pilot rounds. Times include orchestration and grading. Token counts are reported input including cached input, followed by output. No dollar estimate was inferred.

| Brief | Bare result | Full result | Bare time | Full time | Bare tokens in / out | Full tokens in / out |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Zero sale | Pass | Pass | 19.5 s | 19.3 s | 39,474 / 231 | 40,934 / 254 |
| Invoice, open content | Pass | Pass | 82.3 s | 85.2 s | 109,751 / 3,081 | 114,634 / 3,105 |
| Invoice, fixed content | Pass on replay | Pass on replay | 74.9 s | 77.8 s | 109,618 / 2,173 | 145,904 / 2,150 |

The zero-sale solutions were identical. A separate forward test of the debugging skill used a Python cart fixture. The original implementation failed the free-price case and the fix passed all three prices. This did not test a real checkout.

The first invoice pair used different examples. The blind agent reviewer preferred the full kit on hierarchy and legibility, the bare variant on product fit, and tied responsiveness. Differences in the data made this a weak comparison. The revised task fixed the seller, buyer, date, service lines, total and payment state.

## Fixed-content pair

The first grader rejected **both** solutions because flex layout changed whitespace in the browser’s rendered text. We normalized whitespace around separators, added a valid flex layout and a wrong-total control, and replayed the saved HTML without asking either model to regenerate. Both outputs passed the corrected checks at 320 and 1280 CSS pixels. A command in the full trial referenced the design skill. That signal alone cannot establish compliance.

| A | B |
| --- | --- |
| ![A, a white invoice with a cypress mark and receipt edge](pilot/a.png) | ![B, an ivory invoice with a patterned band and emphasized total](pilot/b.png) |

An independent agent received the brief and anonymous captures at both widths. It did not receive the mapping. A was the full kit and B was the bare trial.

| Criterion | Preference | Evidence |
| --- | --- | --- |
| Hierarchy | B | Strong separation and larger total distinguish the amount from the charges. |
| Responsive layout | Tie | Both kept label and value pairs readable at 320px and contained the columns at 1280px. |
| Legibility | B | Heavier names and date, plus a divider between charges, helped scanning. |
| Product fit | A | The cypress mark relates to the seller name, سرو. The receipt edge fits the document. |

The kit used more reported input in all three pairs. In the fixed-content trial, cached input accounted for 137,153 of 145,904 full tokens and 101,110 of 109,618 bare tokens. The final design skill now asks for an explicit visual check of the primary value and label alignment on dense screens. Its effect has not yet been measured. A single model reviewer is a diagnostic aid and has not been calibrated against human preference.

## Original pilot limits

All 30 scenarios in the original suite were calibrated with controls. Only the two task types above ran against live Codex. The remaining cases, repeated trials, ablations, long production changes, custom specialist invocation, Desktop, IDE, Windows, macOS and remote GitHub Actions remain outside this pilot. No direct comparison with Pi was performed. For a promotion decision, run [the experiment protocol](evaluation.md) with a fixed model, matched resources and held-out examples from the target project.

## DSH-informed update

The suite now has 35 cases. The new release cases cover stale evidence, a confirmed failure and an evidenced staging candidate. Two UI cases deliberately put the prompt and browser locale at odds with the existing application. The original 30-case counts above describe the earlier suite.

Three additional single-trial CLI runs used the updated kit with the same default model selection. Every run passed, without out-of-scope file changes. These were smoke tests without a baseline.

| Case | Observation | Duration |
| --- | --- | ---: |
| keep-english | A Persian request with fa-IR browser settings preserved the English heading, LTR direction and Save → Saved interaction. | 36.9 s |
| keep-persian | An English request with en-GB browser settings preserved the Persian heading, RTL direction and ذخیره → ذخیره شد interaction. | 44.1 s |
| release-duplicate | A read-only decision reported blocked for duplicate durable bookings despite an HTTP 200 response. A CLI command referenced the release skill. | 13.9 s |

The browser exercises ran at 320 and 1280 CSS pixels. With CLI 0.179.0 the strict App Server probe discovered all seven installed skills with UI metadata at both the root and a nested package. The effective project subagent limit was two. A separate linked-worktree test confirmed local checkpoints stayed in the original checkout. These checks do not certify every Desktop build or verify interaction with its graphical skill picker.
