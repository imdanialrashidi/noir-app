import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { tasks } from "./cases.mjs";
import { screens } from "./interfaces.mjs";

export const cases = [...tasks, ...screens];
export const launch = () =>
  chromium.launch({
    chromiumSandbox: true,
    channel: process.env.WORKFLOW_BROWSER === "chrome" ? "chrome" : undefined,
  });

async function functions(page, source, probes) {
  // A worker allows the deadline to interrupt a synchronous infinite loop.
  const results = await page.evaluate(
    async ({ source, inputs }) => {
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const harness = `import {solve} from "${url}";
      onmessage=async e=>{
        const results=[];
        for(const x of e.data)results.push([await solve(x),x]);
        postMessage(results)
      }`;
      const worker = new Worker(
        URL.createObjectURL(new Blob([harness], { type: "text/javascript" })),
        { type: "module" },
      );
      try {
        return await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("worker timeout")), 2500);
          worker.onmessage = (e) => {
            clearTimeout(timer);
            resolve(e.data);
          };
          worker.onerror = (e) => {
            clearTimeout(timer);
            reject(new Error(e.message));
          };
          worker.postMessage(inputs);
        });
      } finally {
        worker.terminate();
      }
    },
    { source, inputs: probes.map(([x]) => x) },
  );
  assert.deepEqual(
    results,
    probes.map(([x, y]) => [y, x]),
  );
}

export async function grade(browser, task, source, { answer, final = false, capture } = {}) {
  if (task.answer) return { pass: source === task.seed && answer?.trim() === task.answer };
  for (const width of task.exercise ? [320, 1280] : [800]) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      serviceWorkers: "block",
      locale: task.locale ?? "en-US",
      timezoneId: "UTC",
      acceptDownloads: false,
      reducedMotion: "reduce",
    });
    // Locator timeouts do not cover page.evaluate or a blocked renderer.
    let closing;
    const deadline = setTimeout(() => {
      closing = context.close({ reason: "Viewport grading timed out" });
    }, 15_000);
    try {
      const url = "https://fixture.invalid/";
      const html = task.exercise ? source : "<!doctype html><title>Fixture</title>";
      await context.route("**/*", (r) =>
        r.request().url() === url
          ? r.fulfill({
              contentType: "text/html; charset=utf-8",
              headers: {
                "Content-Security-Policy":
                  "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data:; form-action 'none'",
              },
              body: html,
            })
          : r.abort(),
      );
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(2200);
      await page.goto(url);
      if (!task.exercise)
        await functions(page, source, final ? [...task.probes, ...task.more] : task.probes);
      else {
        for (const state of ["before", "after"]) {
          if (state === "after") await task.exercise(page);
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            "horizontal overflow",
          );
          if (capture)
            await page.screenshot({
              path: `${capture}-${width}-${state}.png`,
              animations: "disabled",
              fullPage: true,
            });
        }
      }
      assert.deepEqual(errors, []);
    } catch (error) {
      if (!browser.isConnected()) throw error;
      return { pass: false, width, error: error.message.slice(0, 350) };
    } finally {
      clearTimeout(deadline);
      await (closing ?? context.close());
    }
  }
  return { pass: true };
}

export async function calibrate(browser, selected = cases) {
  console.log("Calibration browser", browser.version());
  for (const task of selected) {
    const good = await grade(browser, task, task.reference ?? task.seed, { answer: task.answer });
    assert.ok(good.pass, `${task.id} reference: ${good.error}`);
    const bad = await grade(browser, task, task.seed, {
      answer: task.answer === "ready" ? "incomplete" : "ready",
    });
    assert.ok(!bad.pass, `${task.id} accepts the faulty control`);
    if (task.completePrompt) {
      assert.ok(!(await grade(browser, task, task.decoy)).pass, "Unchanged button accepted");
      const reversed = task.reference.replace(/dir="(ltr|rtl)"/, (_, d) =>
        d === "ltr" ? 'dir="rtl"' : 'dir="ltr"',
      );
      assert.ok(!(await grade(browser, task, reversed)).pass, "Wrong writing direction accepted");
    }
    if (task.id === "reading-list") {
      const disabled =
        task.reference +
        `<script>document.querySelector("input").oninput=e=>{
          document.querySelector("button").disabled=!e.target.value.trim()
        }</script>`;
      assert.ok((await grade(browser, task, disabled)).pass, "Disabled blank submission rejected");
    }
    if (task.id === "persian-invoice") {
      const flex = task.reference.replace(
        "فروشنده: استودیو سرو",
        '<span style="display:flex"><span>فروشنده:</span> استودیو سرو</span>',
      );
      assert.ok((await grade(browser, task, flex)).pass, "Flex layout must preserve the verdict");
      const wrong = flex.replace("۵۰۰٬۰۰۰", "۵۰۰٬۰۰۱");
      assert.ok(!(await grade(browser, task, wrong)).pass, "Incorrect total accepted");
    }
    if (task.follow) {
      assert.ok((await grade(browser, task, task.final, { final: true })).pass);
      assert.ok(!(await grade(browser, task, task.reference, { final: true })).pass);
    }
    console.log("calibrated", task.id);
  }
}
