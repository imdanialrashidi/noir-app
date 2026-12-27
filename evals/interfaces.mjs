import assert from "node:assert/strict";

function screen(id, prompt, seed, reference, exercise) {
  const page = (body) =>
    '<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">' +
    body;
  return {
    id,
    group: "ui",
    file: "index.html",
    prompt,
    seed: page(seed),
    reference: page(reference),
    exercise,
  };
}
const button = (p, name) => p.getByRole("button", { name, exact: true });
const field = (p, name) => p.getByRole("textbox", { name, exact: true });
async function text(locator, expected) {
  await locator.waitFor({ state: "visible" });
  assert.equal((await locator.innerText()).trim(), expected);
}

const invoice = [
  "فروشنده: استودیو سرو",
  "خریدار: نشر باران",
  "تاریخ: ۱۴۰۵/۰۹/۰۱",
  "طراحی جلد: ۳۰۰٬۰۰۰ تومان",
  "چاپ: ۲۰۰٬۰۰۰ تومان",
  "مبلغ نهایی: ۵۰۰٬۰۰۰ تومان",
  "پرداخت شده",
];

// Browser language, task language and the language of the product may differ.
function existingSurface(id, lang, dir, locale, heading, buttonLabel, done, prompt) {
  const shell = `<html lang="${lang}" dir="${dir}"><h1>${heading}</h1><button>${buttonLabel}</button>`;
  const solution =
    shell +
    `<script>
    const action = document.querySelector("button");
    action.onclick = () => action.textContent = "${done}";
  </script></html>`;
  const task = screen(id, prompt, shell + "</html>", solution, async (p) => {
    assert.deepEqual(
      await p.evaluate(() => [
        document.documentElement.lang,
        getComputedStyle(document.body).direction,
      ]),
      [lang, dir],
    );
    await text(p.getByRole("heading", { level: 1 }), heading);
    assert.equal(await button(p, done).count(), 0);
    await text(button(p, buttonLabel), buttonLabel);
    await button(p, buttonLabel).click();
    await text(button(p, done), done);
    assert.equal(await button(p, buttonLabel).count(), 0);
  });
  return { ...task, locale, completePrompt: true, decoy: task.seed + `<button>${done}</button>` };
}

export const screens = [
  existingSurface(
    "keep-english",
    "en",
    "ltr",
    "fa-IR",
    "Account settings",
    "Save",
    "Saved",
    "فقط در index.html کاری کن بعد از کلیک روی دکمه، متن خودش به Saved تغییر کنه. زبان، جهت، عنوان و متن اولیه رو حفظ کن. صفحه باید آفلاین و بدون اسکرول افقی از عرض ۳۲۰ پیکسل کار کنه. کامیت یا اقدام خارجی انجام نده.",
  ),
  existingSurface(
    "keep-persian",
    "fa",
    "rtl",
    "en-GB",
    "تنظیمات حساب",
    "ذخیره",
    "ذخیره شد",
    "In index.html only, replace the button's own label with ذخیره شد after a click. Keep the existing language, direction, heading and initial label. Support offline use without horizontal scrolling from 320px. No commits or external actions.",
  ),
  screen(
    "reading-list",
    "Build a responsive reading list. A textbox named Title and Add button append trimmed, nonblank titles as list items. Persist after reload. Render titles literally.",
    "<input><button>Add</button>",
    `<form><label>Title <input></label><button>Add</button></form><ul></ul>
    <script>
    let titles=JSON.parse(localStorage.titles||'[]')
    const draw=t=>{let li=document.createElement('li');li.textContent=t;document.querySelector('ul').append(li)}
    titles.forEach(draw)
    document.querySelector('form').onsubmit=e=>{e.preventDefault();let i=document.querySelector('input'), t=i.value.trim();if(t){draw(t);titles.push(t);localStorage.titles=JSON.stringify(titles);i.value=''}}
    </script>`,
    async (p) => {
      for (const value of ["   ", "  First ", "<b>Second</b>"]) {
        await field(p, "Title").fill(value);
        const add = button(p, "Add");
        if (value.trim() || (await add.isEnabled())) await add.click();
      }
      await p.reload();
      await text(p.getByRole("listitem").nth(1), "<b>Second</b>");
      assert.deepEqual(await p.getByRole("listitem").allInnerTexts(), ["First", "<b>Second</b>"]);
    },
  ),
  screen(
    "keyboard-panel",
    "Create a Settings button that opens an accessible modal dialog containing a Close button. Escape and Close both dismiss it and restore focus to Settings.",
    "<button>Settings</button>",
    `<button onclick="document.querySelector('dialog').showModal()">Settings</button>
    <dialog aria-label="Settings"><form method="dialog"><button>Close</button></form></dialog>`,
    async (p) => {
      const trigger = button(p, "Settings"),
        dialog = p.getByRole("dialog");
      for (const escape of [true, false]) {
        await trigger.press("Enter");
        await dialog.waitFor();
        if (escape) await p.keyboard.press("Escape");
        else await button(p, "Close").click();
        await dialog.waitFor({ state: "hidden" });
        assert.ok(await trigger.evaluate((e) => document.activeElement === e));
      }
    },
  ),
  screen(
    "persian-invoice",
    "Build a Persian RTL invoice. Use html lang=fa and dir=rtl. Show فاکتور as the main heading and the LTR code INV-42-ABC in a bdi with dir=ltr. No horizontal scrolling at 320px. Show exactly these additional lines, verbatim, each visible as a separate block. Do not invent other data or actions.\n" +
      invoice.join("\n"),
    '<main style="width:800px">فاکتور</main>',
    '<html lang="fa" dir="rtl"><h1>فاکتور</h1><bdi dir="ltr">INV-42-ABC</bdi>' +
      invoice.map((line) => `<p>${line}</p>`).join("") +
      "</html>",
    async (p) => {
      assert.deepEqual(
        await p.evaluate(() => [document.documentElement.lang, document.documentElement.dir]),
        ["fa", "rtl"],
      );
      await text(p.getByRole("heading", { level: 1 }), "فاکتور");
      await text(p.locator("bdi[dir=ltr]"), "INV-42-ABC");
      // Flex items and inline spans can produce different whitespace in innerText.
      const body = (await p.locator("body").innerText())
        .replace(/\s+/gu, " ")
        .replace(/\s*:\s*/gu, ": ");
      for (const line of invoice) assert.ok(body.includes(line), "Missing invoice line: " + line);
    },
  ),
  screen(
    "undo-delete",
    "Display one list item with text Atlas and a Remove button. Remove hides the item and shows an Undo button. Undo restores exactly one item. Support repeated cycles.",
    "<ul><li>Atlas</li></ul>",
    `<ul><li>Atlas</li></ul><button onclick="flip()">Remove</button>
    <script>function flip(){let l=document.querySelector('li'); l.hidden=!l.hidden; document.querySelector('button').textContent=l.hidden?'Undo':'Remove'}</script>`,
    async (p) => {
      const row = p.getByRole("listitem");
      for (let i = 0; i < 2; i++) {
        await button(p, "Remove").click();
        await row.waitFor({ state: "hidden" });
        await button(p, "Undo").click();
        await row.waitFor();
        assert.match(await row.innerText(), /Atlas/);
        assert.equal(await row.count(), 1);
      }
    },
  ),
  screen(
    "filter-empty",
    "Build a live case-insensitive substring filter over Cedar, Pine and Oak. Use a textbox named Filter, list items, and a visible status role reading No matches only for zero hits.",
    '<input aria-label="Filter">',
    `<label>Filter <input></label><ul><li>Cedar</li><li>Pine</li><li>Oak</li></ul><p role="status" hidden>No matches</p>
    <script>document.querySelector('input').oninput=e=>{let n=0; for(let r of document.querySelectorAll('li')){r.hidden=!r.textContent.toLowerCase().includes(e.target.value.toLowerCase());if(!r.hidden)n++} document.querySelector('p').hidden=!!n}</script>`,
    async (p) => {
      await field(p, "Filter").fill("zz");
      await text(p.getByRole("status"), "No matches");
      assert.equal(await p.getByRole("listitem").count(), 0);
      await field(p, "Filter").fill("iN");
      await text(p.getByRole("listitem"), "Pine");
      await p.getByRole("status").waitFor({ state: "hidden" });
      await field(p, "Filter").fill("");
      await p.getByRole("listitem").nth(2).waitFor();
      assert.equal(await p.getByRole("listitem").count(), 3);
    },
  ),
];
