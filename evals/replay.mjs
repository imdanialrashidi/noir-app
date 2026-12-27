// Recheck saved UI artifacts without changing the original verdicts or calling Codex.
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cases, grade, launch } from "./grade.mjs";
import { paired, prompt, summarize } from "./run.mjs";

const dir = process.argv[2];
if (!dir) throw Error("Supply a local trial directory");
const original = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
const candidates = original.rows.filter((row) => {
  const task = cases.find((t) => t.id === row.id);
  if (!task?.exercise || row.status === "error" || !row.stages[0]?.scope) return false;
  if (original.briefs?.[row.id] !== prompt(task, false)) throw Error("Task brief changed");
  if (!/^[a-z0-9-]+$/.test(row.key)) throw Error("Invalid artifact key");
  return true;
});
if (!candidates.length) throw Error("No eligible UI artifacts");
const output = mkdtempSync(join(dir, "replay-"));
const browser = await launch();
const rows = [];
try {
  for (const row of candidates) {
    const task = cases.find((t) => t.id === row.id);
    const file = join(dir, row.key + "-index.html");
    if (!lstatSync(file).isFile()) throw Error("Expected a regular HTML artifact");
    const html = readFileSync(file, "utf8");
    const result = await grade(browser, task, html, { capture: join(output, row.key) });
    rows.push({
      ...row,
      originalStatus: row.status,
      status: result.pass ? "pass" : "fail",
      artifactDigest: createHash("sha256").update(html).digest("hex"),
      stages: [{ ...row.stages[0], error: undefined, width: undefined, ...result }],
    });
  }
} finally {
  await browser.close();
}
const report = {
  sourceSuite: original.suite,
  options: original.options,
  briefs: original.briefs,
  browser: browser.version(),
  replayedAt: new Date().toISOString(),
  rows,
  summary: summarize(rows),
  comparisons: paired(rows, original.options.variants),
};
writeFileSync(join(output, "report.json"), JSON.stringify(report, null, 2));
console.log(output);
if (rows.some((r) => r.status !== "pass")) process.exitCode = 1;
