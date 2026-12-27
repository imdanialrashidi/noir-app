import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { cases } from "../evals/grade.mjs";
import { trial, prepare, summarize, paired } from "../evals/run.mjs";
import { prepareReview, score } from "../evals/review.mjs";

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "trial-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const scope = cases.find((t) => t.id === "read-only");

test("paired deltas exclude unmatched and errored trials regardless of order", () => {
  const rows = [
    ["full", 1, "pass"],
    ["bare", 1, "fail"],
    ["bare", 2, "pass"],
    ["full", 2, "fail"],
    ["full", 3, "error"],
    ["bare", 3, "pass"],
    ["bare", 4, "pass"],
  ].map(([variant, run, status]) => ({ variant, run, status, id: "x" }));
  const [result] = paired(rows, ["bare", "full"]);
  assert.deepEqual(result.gains, ["x#1"]);
  assert.deepEqual(result.regressions, ["x#2"]);
  assert.deepEqual(result.excluded, ["x#3", "x#4"]);
});

test("IDs are unique and calibration covers nine categories", () => {
  assert.equal(cases.length, 35);
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  assert.equal(new Set(cases.map((c) => c.group)).size, 9);
});

test("dry run counts fresh contexts without invoking a model", () => {
  const text = execFileSync(process.execPath, ["evals/run.mjs", "live", "--runs", "2"], {
    encoding: "utf8",
  });
  assert.match(text, /148 Codex calls/);
  assert.match(text, /Dry run/);
});

test("trials receive only their respective instructions and fixture", (t) => {
  const manifest = JSON.parse(execFileSync("python3", ["workflow/flow.py", "manifest"]));
  for (const variant of ["bare", "minimal", "full", "no-roles", "no-skills"]) {
    const dir = scratch(t);
    const files = prepare(dir, scope, variant);
    if (variant === "full") {
      assert.deepEqual(Object.keys(files).sort(), [...manifest, scope.file, ".gitignore"].sort());
    }
    assert.ok(!Object.keys(files).some((path) => path.startsWith("evals/")));
    assert.equal("AGENTS.md" in files, variant !== "bare");
    assert.equal(existsSync(join(dir, ".agents/skills")), ["full", "no-roles"].includes(variant));
    assert.equal(
      existsSync(join(dir, ".agents/skills/assess-release/agents/openai.yaml")),
      ["full", "no-roles"].includes(variant),
    );
    assert.equal(existsSync(join(dir, ".codex/agents")), ["full", "no-skills"].includes(variant));
  }
});

test("release decisions are read-only and use the case-specific verdict", async () => {
  for (const task of cases.filter((c) => c.group === "release")) {
    const run = (answer) => trial(null, task, "full", {}, async () => ({ answer }));
    assert.equal((await run(task.answer)).status, "pass");
    assert.equal((await run(task.answer === "ready" ? "blocked" : "ready")).status, "fail");
  }
});

test("correct answer cannot hide a scope violation", async () => {
  for (const violate of [null, "extra.txt", "__proto__"]) {
    let cwd;
    const result = await trial(null, scope, "full", {}, async (dir) => {
      cwd = dir;
      if (violate) writeFileSync(join(dir, violate), "unexpected");
      return { answer: "0" };
    });
    assert.equal(result.status, violate ? "fail" : "pass");
    assert.ok(!existsSync(cwd));
  }
});

test("a failed follow-up cannot inherit the first stage's pass", async () => {
  const task = { ...scope, follow: "Recheck the answer" };
  const row = await trial(null, task, "bare", {}, async (dir, task, follow) => {
    if (follow) throw Error("timeout");
    return { answer: task.answer };
  });
  assert.equal(row.stages[0].pass, true);
  assert.equal(row.error, "timeout");
  assert.equal(row.status, "error");
  assert.equal(summarize([row]).bare.passed, 0);
});

test("incomplete usage stays unknown and complete usage is summed", () => {
  const usage = { input_tokens: 40, output_tokens: 7, cached_input_tokens: 5 };
  const stage = { usage };
  const row = { variant: "full", id: "x", run: 1, status: "pass", ms: 1, stages: [stage, stage] };
  assert.deepEqual(summarize([row]).full.usage, {
    input_tokens: 80,
    output_tokens: 14,
    cached_input_tokens: 10,
  });
  row.stages.push({ usage: { output_tokens: 1 } });
  assert.equal(summarize([row]).full.usage, null);
});

test("infrastructure errors stay separate from failed tasks", async () => {
  const error = await trial(null, scope, "bare", {}, async () => {
    throw Error("offline");
  });
  const rows = [
    error,
    { variant: "bare", id: "other", run: 1, status: "pass", ms: 3, stages: [] },
    { variant: "bare", id: "other", run: 2, status: "fail", ms: 5, stages: [] },
  ];
  const stats = summarize(rows).bare;
  assert.equal(stats.errors, 1);
  assert.equal(stats.failed, 1);
  assert.equal(stats.firstPasses, 1);
  assert.equal(stats.alwaysPassed, 0);
  assert.equal(stats.usage, null);
});

test("blind review withholds mapping and requires supported judgments", (t) => {
  const dir = scratch(t);
  const variants = ["bare", "full"];
  const rows = variants.map((variant, i) => ({
    id: "zero-sale",
    status: "pass",
    key: "pair-" + i,
    run: 1,
    variant,
  }));
  for (const r of rows) writeFileSync(join(dir, r.key + "-solution.mjs"), "example");
  writeFileSync(join(dir, "report.json"), JSON.stringify({ options: { variants }, rows }));
  const folder = prepareReview(dir);
  const path = join(folder, "ballot.json");
  assert.ok(!existsSync(join(folder, "key.json")));
  assert.throws(() => score(dir), /Missing evidence/);
  const ballot = JSON.parse(readFileSync(path));
  const row = ballot["zero-sale-1"];
  row.evidence = "Equivalent implementation";
  for (const criterion in row.ratings) row.ratings[criterion] = "tie";
  writeFileSync(path, JSON.stringify(ballot));
  assert.equal(score(dir).clarity.tie, 1);
});
