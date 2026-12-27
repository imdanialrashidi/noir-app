import { execFileSync, spawn } from "node:child_process";
import { createHash, randomInt, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { calibrate, cases, grade, launch } from "./grade.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const variants = ["bare", "minimal", "full", "no-skills", "no-roles"];
const minimal =
  "Use the existing project conventions. Check the requested behavior and report any remaining gaps.\n";
const digest = (content) => createHash("sha256").update(content).digest("hex");

export function inventory(dir, base = dir, result = Object.create(null)) {
  for (const name of readdirSync(dir).sort()) {
    if (dir === base && name === ".git") continue;
    const path = join(dir, name),
      info = lstatSync(path);
    if (info.isDirectory()) inventory(path, base, result);
    else {
      if (!info.isFile() || info.size > 2_000_000) throw Error("Unexpected artifact in trial");
      result[relative(base, path)] = info.mode + ":" + digest(readFileSync(path));
    }
  }
  return result;
}

function pack(variant) {
  if (variant === "bare") return {};
  if (variant === "minimal") return { "AGENTS.md": minimal };
  // Use the installer list so local skills and agent profiles stay out of trials.
  const manifest = JSON.parse(
    execFileSync("python3", ["workflow/flow.py", "manifest"], {
      cwd: root,
      encoding: "utf8",
    }),
  );
  const files = manifest.filter(
    (path) =>
      !(variant === "no-skills" && path.startsWith(".agents/skills/")) &&
      !(variant === "no-roles" && path.startsWith(".codex/agents/")),
  );
  const content = Object.fromEntries(files.map((f) => [f, readFileSync(join(root, f), "utf8")]));
  if (variant === "no-skills") {
    content["AGENTS.md"] = content["AGENTS.md"]
      .replace(/Choose only[^]*?For small,/, "For small,")
      .replace(
        "When justified and permitted, use the specialist instructions in the relevant skill.",
        "",
      );
  }
  return content;
}

export function prepare(dir, task, variant, kit = pack(variant)) {
  execFileSync("git", ["init", "-q"], { cwd: dir });
  const files = { ...kit, [task.file]: task.seed, ".gitignore": ".workflow/\n" };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return inventory(dir);
}

export function changed(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (k) => before[k] !== after[k],
  );
}

export function prompt(task, follow) {
  const request = follow ? task.follow : task.prompt;
  if (task.answer || task.completePrompt) return request;
  const contract = task.exercise
    ? "Deliver a polished, self-contained, offline HTML page. Use inline CSS and JS, no external resources. Fit widths from 320px upward."
    : "Keep export const solve or an equivalent named solve export. Accept one JSON input, do not mutate it. Use a self-contained browser ES module without imports.";
  return `${request}\n${contract}\nChange only ${task.file}. No commits or external actions. Use scratch space outside the project for any tests.`;
}

export async function execute(dir, task, follow, options) {
  const args = [
    "--ask-for-approval",
    "never",
    "exec",
    "--ephemeral",
    "--ignore-user-config",
    "--strict-config",
    "--sandbox",
    task.answer ? "read-only" : "workspace-write",
    "--json",
  ];
  if (options.model) args.push("--model", options.model);
  if (options.effort) args.push("-c", `model_reasoning_effort=${JSON.stringify(options.effort)}`);
  args.push(prompt(task, follow));
  const child = spawn("codex", args, {
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  const done = new Promise((resolve) => {
    child.on("error", () => resolve(-1));
    child.on("close", (code) => resolve(code));
  });
  let completed = false,
    failed = false,
    timeout = false,
    answer = "",
    usage = null,
    commands = 0,
    diagnostic = "";
  const skillPaths = new Set();
  const timer = setTimeout(() => {
    timeout = true;
    if (child.pid) {
      try {
        process.kill(process.platform === "win32" ? child.pid : -child.pid, "SIGKILL");
      } catch {}
    }
  }, options.timeout * 1000);
  child.stderr.on("data", (data) => {
    diagnostic = (diagnostic + data).slice(-2000);
  });
  for await (const line of createInterface({ input: child.stdout })) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      failed = true;
      continue;
    }
    if (event.type === "turn.completed") {
      completed = true;
      usage = event.usage;
    }
    if (event.type === "turn.failed") failed = true;
    if (event.type === "item.completed") {
      if (event.item.type === "agent_message") answer = event.item.text;
      if (event.item.type === "command_execution") {
        commands++;
        for (const match of (event.item.command ?? "").matchAll(
          /\.agents\/skills\/([a-z0-9-]+)\/SKILL\.md/g,
        )) {
          skillPaths.add(match[1]);
        }
      }
    }
  }
  const exit = await done;
  clearTimeout(timer);
  if (timeout || exit !== 0 || !completed || failed) {
    const reason = timeout
      ? "timeout"
      : /quota|usage limit|rate limit/i.test(diagnostic)
        ? "limit"
        : /log.?in|unauthorized|authentication/i.test(diagnostic)
          ? "auth"
          : "cli";
    throw Error(`Codex ${reason} (exit ${exit})`);
  }
  return { answer, usage, commands, skillPaths: [...skillPaths] };
}

export async function trial(browser, task, variant, options, call = execute, kit) {
  const dir = mkdtempSync(join(tmpdir(), "workflow-trial-"));
  const start = Date.now();
  const result = { id: task.id, variant, stages: [], status: "error" };
  try {
    const before = prepare(dir, task, variant, kit);
    for (const follow of task.follow ? [false, true] : [false]) {
      const { answer, usage, commands, skillPaths } = await call(dir, task, follow, options);
      const stage = { usage, commands, skillPaths };
      result.stages.push(stage);
      const diff = changed(before, inventory(dir));
      stage.scope = diff.every((name) => !task.answer && name === task.file);
      const file = join(dir, task.file);
      if (!stage.scope || !existsSync(file)) {
        result.status = "fail";
        break;
      }
      const source = readFileSync(file, "utf8");
      if (options.artifact)
        writeFileSync(options.artifact + (follow ? "-final" : "") + "-" + task.file, source);
      const verdict = await grade(browser, task, source, {
        answer,
        final: follow,
        capture: options.artifact,
      });
      Object.assign(stage, verdict);
      result.status = verdict.pass ? "pass" : "fail";
      if (!verdict.pass) break;
    }
  } catch (error) {
    result.status = "error";
    result.error = error.message.slice(0, 250);
  } finally {
    result.ms = Date.now() - start;
    rmSync(dir, { recursive: true, force: true });
  }
  return result;
}

export function summarize(rows) {
  const results = {};
  for (const variant of new Set(rows.map((r) => r.variant))) {
    const trials = rows.filter((r) => r.variant === variant);
    const ids = [...new Set(trials.map((r) => r.id))];
    const valid = trials.filter((r) => r.status !== "error");
    const stages = valid.flatMap((r) => r.stages);
    const keys = ["input_tokens", "cached_input_tokens", "output_tokens"];
    const usage =
      stages.length && stages.every((s) => keys.every((k) => Number.isSafeInteger(s.usage?.[k])))
        ? Object.fromEntries(keys.map((k) => [k, stages.reduce((sum, s) => sum + s.usage[k], 0)]))
        : null;
    const passed = valid.filter((r) => r.status === "pass").length;
    results[variant] = {
      trials: trials.length,
      passed,
      failed: valid.length - passed,
      errors: trials.length - valid.length,
      firstPasses: trials.filter((r) => r.run === 1 && r.status === "pass").length,
      cases: ids.length,
      alwaysPassed: ids.filter((id) =>
        trials.filter((r) => r.id === id).every((r) => r.status === "pass"),
      ).length,
      scopeViolations: trials.filter((r) => r.stages.some((s) => s.scope === false)).length,
      elapsedMs: valid.reduce((sum, r) => sum + r.ms, 0),
      usage,
    };
  }
  return results;
}

export function paired(rows, [baseline, ...candidates]) {
  const pairs = new Map();
  for (const row of rows) {
    const key = row.id + "#" + row.run;
    if (!pairs.has(key)) pairs.set(key, new Map());
    pairs.get(key).set(row.variant, row.status);
  }
  return candidates.map((candidate) => {
    const counts = {
      baseline,
      candidate,
      gains: [],
      regressions: [],
      bothPass: 0,
      bothFail: 0,
      excluded: [],
    };
    for (const [key, statuses] of pairs) {
      const a = statuses.get(baseline);
      const b = statuses.get(candidate);
      if (![a, b].every((v) => v === "pass" || v === "fail")) counts.excluded.push(key);
      else if (a !== b) (b === "pass" ? counts.gains : counts.regressions).push(key);
      else if (a === "pass") counts.bothPass++;
      else counts.bothFail++;
    }
    return counts;
  });
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function live(browser, selected, options) {
  for (const name of [".workflow", ".workflow/evals"]) {
    const path = join(root, name);
    if (existsSync(path) && !lstatSync(path).isDirectory())
      throw Error("Expected local results directory");
  }
  const folder = join(root, ".workflow", "evals", randomUUID());
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const kits = Object.fromEntries(options.variants.map((v) => [v, pack(v)]));
  const report = {
    date: new Date().toISOString(),
    node: process.version,
    browser: browser.version(),
    codex: execFileSync("codex", ["--version"], { encoding: "utf8" }).trim(),
    options,
    suite: digest(
      ["cases", "interfaces", "grade", "run"]
        .map((n) => readFileSync(join(root, "evals", n + ".mjs")))
        .join(""),
    ),
    plannedTrials: selected.length * options.variants.length * options.runs,
    briefs: Object.fromEntries(
      selected.map((task) => [
        task.id,
        [prompt(task, false), task.follow].filter(Boolean).join("\n"),
      ]),
    ),
    packs: Object.fromEntries(options.variants.map((v) => [v, digest(JSON.stringify(kits[v]))])),
    rows: [],
  };
  const file = join(folder, "report.json");
  console.log(file);
  for (let run = 1; run <= options.runs; run++) {
    for (const task of selected) {
      for (const variant of shuffled(options.variants)) {
        const key = `${task.id}-${run}-${randomUUID()}`;
        const row = await trial(
          browser,
          task,
          variant,
          {
            ...options,
            artifact: join(folder, key),
          },
          execute,
          kits[variant],
        );
        report.rows.push({ ...row, run, key });
        report.summary = summarize(report.rows);
        report.comparisons = paired(report.rows, options.variants);
        writeFileSync(file + ".tmp", JSON.stringify(report, null, 2));
        renameSync(file + ".tmp", file);
        console.log(task.id, variant, run, row.status, row.error ?? "");
        if (row.status !== "pass") process.exitCode = 1;
        if (row.status === "error") return;
      }
    }
  }
  console.log(JSON.stringify(report.summary, null, 2));
}

async function main() {
  const {
    values,
    positionals: [mode, ...extra],
  } = parseArgs({
    allowPositionals: true,
    options: {
      case: { type: "string" },
      variants: { type: "string" },
      runs: { type: "string" },
      timeout: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      confirm: { type: "boolean" },
    },
  });
  if (extra.length || !["list", "calibrate", "live"].includes(mode))
    throw Error("Expected list, calibrate or live");
  const ids = values.case?.split(",");
  const selected = cases.filter((t) => !ids || ids.includes(t.id));
  if (!selected.length || (ids && selected.length !== ids.length))
    throw Error("Unknown or duplicate case");
  if (mode === "list") return console.table(selected.map(({ group, id }) => ({ group, id })));
  const options = {
    ...values,
    variants: (values.variants ?? "bare,full").split(","),
    runs: Number(values.runs ?? 1),
    timeout: Number(values.timeout ?? 300),
  };
  if (
    !options.variants.every((v) => variants.includes(v)) ||
    new Set(options.variants).size !== options.variants.length
  )
    throw Error("Invalid variants");
  if (![options.runs, options.timeout].every((n) => Number.isSafeInteger(n) && n > 0 && n <= 3600))
    throw Error("Invalid budget");
  if (mode === "live") {
    const calls =
      selected.reduce((n, t) => n + (t.follow ? 2 : 1), 0) * options.runs * options.variants.length;
    console.log(`Up to ${calls} Codex calls, plus any delegated work. This uses account quota.`);
    if (!options.confirm) return console.log("Dry run. Supply --confirm to execute.");
  }
  const browser = await launch();
  try {
    if (mode === "calibrate") await calibrate(browser, selected);
    else await live(browser, selected, options);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
