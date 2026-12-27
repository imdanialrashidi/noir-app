// Blind human review of passing pairs. Open candidate code only as text.
import { randomInt } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cases } from "./grade.mjs";
import { prompt } from "./run.mjs";

const load = (path) => JSON.parse(readFileSync(path, "utf8"));
const write = (path, obj) => writeFileSync(path, JSON.stringify(obj, null, 2), { flag: "wx" });
const choices = ["A", "B", "tie", "unknown"];

export function prepareReview(dir) {
  const { rows, options, briefs } = load(join(dir, "report.json"));
  if (options.variants.length !== 2) throw Error("Review requires exactly two variants");
  const folder = join(dir, "blind");
  const key = {},
    ballot = {};
  for (const a of rows.filter((r) => r.variant === options.variants[0] && r.status === "pass")) {
    const b = rows.find(
      (r) =>
        r.variant === options.variants[1] &&
        r.id === a.id &&
        r.run === a.run &&
        r.status === "pass",
    );
    const task = cases.find((t) => t.id === a.id);
    if (!b || !task || task.answer) continue;
    if (!Number.isSafeInteger(a.run)) throw Error("Invalid run");
    const id = task.id + "-" + a.run;
    const pair = randomInt(2) ? [a, b] : [b, a];
    const path = join(folder, id);
    mkdirSync(path, { recursive: true });
    const criteria = task.exercise
      ? ["hierarchy", "responsive layout", "legibility", "product fit"]
      : ["clarity", "edge behavior", "ease of change"];
    ballot[id] = { ratings: Object.fromEntries(criteria.map((c) => [c, ""])), evidence: "" };
    key[id] = { A: pair[0].variant, B: pair[1].variant };
    writeFileSync(
      join(path, "task.txt"),
      briefs?.[a.id] ?? [prompt(task, false), task.follow].filter(Boolean).join("\n"),
      { flag: "wx" },
    );
    for (const [i, row] of pair.entries()) {
      if (!/^[a-z0-9-]+$/.test(row.key)) throw Error("Invalid artifact key");
      const name = i ? "B" : "A";
      const source = join(dir, row.key);
      if (task.exercise) {
        for (const width of [320, 1280])
          for (const state of ["before", "after"]) {
            const suffix = `-${width}-${state}.png`;
            copyFileSync(source + suffix, join(path, name + suffix));
          }
      } else {
        const code = readFileSync(source + (task.follow ? "-final" : "") + "-" + task.file);
        writeFileSync(join(path, name + ".txt"), code, { flag: "wx" });
      }
    }
  }
  if (!Object.keys(key).length) throw Error("No passing, reviewable pairs");
  write(join(dir, "key.json"), { key, template: ballot });
  write(join(folder, "ballot.json"), ballot);
  return folder;
}

export function score(dir) {
  const { key, template } = load(join(dir, "key.json"));
  const ballot = load(join(dir, "blind", "ballot.json"));
  const result = {};
  for (const [id, pair] of Object.entries(key)) {
    const row = ballot[id];
    if (!row?.evidence?.trim()) throw Error("Missing evidence for " + id);
    for (const criterion of Object.keys(template[id].ratings)) {
      const choice = row.ratings[criterion];
      if (!choices.includes(choice)) throw Error(`${id} / ${criterion} needs A, B, tie or unknown`);
      const winner = pair[choice] ?? choice;
      const counts = (result[criterion] ??= {});
      counts[winner] = (counts[winner] ?? 0) + 1;
    }
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, dir] = process.argv.slice(2);
  if (!dir || !["prepare", "score"].includes(action))
    throw Error("Expected prepare|score RUN_DIRECTORY");
  console.log(action === "prepare" ? prepareReview(dir) : score(dir));
}
