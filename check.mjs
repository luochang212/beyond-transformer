import { chromium } from "playwright-core";
import { routes } from "./data.js";
import { trace, parameters, variants } from "./traces.js";
import assert from "node:assert/strict";
for (const { id } of routes) {
  for (const alt of variants[id].keys()) {
    for (const p of [
      id === "diffusion" ? 1 : 0,
      parameters[id][1],
      parameters[id][2],
    ]) {
      const { frames } = trace(id, p, !!alt);
      for (const [i, frame] of frames.entries()) {
        assert(
          [...frame.values, ...frame.after].every(
            (x) => typeof x === "string" || Number.isFinite(x),
          ),
        );
        if (i) assert.deepEqual(frame.before, frames[i - 1].after);
      }
    }
  }
}
assert.deepEqual(trace("diffusion", 2).frames.at(-1).after, [
  ..."模型学习语言",
]);
assert.equal(trace("linear", 0).frames[7].values[0], 0.8 * 0.9);
assert.equal(trace("jepa", 0).frames[7].after[0], Math.PI / 2);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.log(e.message);
  });
  await page.goto("http://localhost:5173");
  await page.waitForSelector(".card");
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 910 });
    await page.screenshot({ path: "/tmp/site" + width + ".png" });
    for (const id of [...routes.map((r) => r.id), "compare", "papers", ""]) {
      await page.evaluate((id) => (location.hash = id), id);
      await page.waitForFunction(
        (id) => document.title.startsWith(id),
        routes.find((r) => r.id === id)?.name || "",
      );
      await page.waitForFunction(
        (id) =>
          document.querySelector(
            id === "compare"
              ? "table"
              : id === "papers"
                ? ".papers"
                : id
                  ? ".lab"
                  : ".hero",
          ),
        id,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (routes.some((r) => r.id === id)) {
        await page.evaluate(() => {
          for (const model of document.querySelectorAll("[data-model]")) {
            model.click();
            for (const button of [
              ...document.querySelectorAll(".scrub button"),
            ]) {
              const frame = button.dataset.frame;
              document
                .querySelector('.scrub [data-frame="' + frame + '"]')
                .click();
              if (
                !document.querySelector(".unit.current") ||
                document.querySelector("figure").innerHTML.includes("NaN") ||
                document.documentElement.scrollWidth > innerWidth
              )
                throw Error(location.hash + " " + frame);
            }
          }
        });
        await page.locator(".lab input").press("ArrowRight");
        assert.equal(await page.locator(".katex").count(), 1);
      }
    }
  }
  await page.click('nav a[href="#representation"]');
  await page.waitForSelector(".bitlab");
  for (const width of [1360, 1024, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 940 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      String(width),
    );
  }
  await page.locator(".pairs").press("Home");
  assert.equal(await page.locator(".miss").count(), 0);
  assert.match(await page.textContent(".outcome"), /1 \/ 1/);
  await page.locator(".pairs").press("End");
  await page.selectOption(".dim", "2048");
  await page.selectOption(".key", "30");
  await page.click("[data-resample]");
  assert.match(await page.textContent(".outcome"), /2048/);
  await page.click(".logo");
  await page.click('[data-group="记忆机制"]');
  assert.equal(await page.locator(".card").count(), 1);
  await page.click('[data-view="list"]');
  await page.waitForSelector(".cards.list");
  await page.click('[data-group="全部路线"]');
  await page.click('nav a[href="#compare"]');
  await page.click('[data-pick="ttt"]');
  assert.equal(await page.locator("tr:first-child td").count(), 4);
  await page.click('nav a[href="#papers"]');
  await page.waitForSelector(".papers");
  assert.equal(await page.locator("article").count(), 11);
  await page.click(".logo");
  await page.waitForSelector(".card");
  await page.click("#search");
  await page.fill("dialog input", "Mamba");
  await page.locator("dialog a").first().click();
  await page.waitForSelector(".lab");
  await page.selectOption(".transport select", { label: "2×" });
  await page.click('[data-action="play"]');
  await page.waitForSelector(".unit:nth-child(2).current");
  await page.click('[data-action="play"]');
  await page.click('[data-action="back"]');
  assert.equal(await page.textContent(".transport code"), "1 / 16");
  await page.locator(".studio input").press("ArrowRight");
  assert.equal(await page.textContent(".studio output"), "1.05");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
