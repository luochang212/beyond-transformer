import "./training/check-jepa.mjs";
import "./training/check-ssd.mjs";
import "./training/check-memory.mjs";
import "./training/check-ttt.mjs";
import "./training/check-denoiser.mjs";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { slugs } from "./lessons.js";
import { routes } from "./data.js";
import { trace, parameters, variants } from "./traces.js";
import assert from "node:assert/strict";
const formulasPerLesson = {
  mamba: 8,
  "mamba-2": 4,
  "rwkv-7": 5,
  xlstm: 5,
  "gated-deltanet": 5,
  "kimi-linear": 5,
  "ttt-linear": 4,
  "ttt-mlp": 4,
  llada: 3,
  illada: 3,
  "llm-jepa": 4,
  "vl-jepa": 4,
};
for (const r of routes)
  assert.equal(
    slugs[r.id].length,
    r.models.length,
    r.id + " 的 slugs 与 models 数量不一致",
  );
async function serving(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(800) });
    return true;
  } catch {
    return false;
  }
}
async function serverUp() {
  for (const url of [
    "http://localhost:5173/",
    "http://127.0.0.1:5173/",
    "http://[::1]:5173/",
  ])
    if (await serving(url)) return true;
  return false;
}
async function startServer() {
  if (await serverUp()) return null;
  const child = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "5173", "--strictPort"],
    { cwd: new URL(".", import.meta.url), stdio: "ignore" },
  );
  const deadline = Date.now() + 15000;
  while (!(await serverUp())) {
    if (Date.now() > deadline) {
      child.kill();
      throw Error("dev server 未能在 15 秒内启动");
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return child;
}
const devServer = await startServer();
for (const { id } of routes) {
  for (const alt of variants[id].keys()) {
    for (const p of [
      id === "diffusion" ? 1 : 0,
      parameters[id][1],
      parameters[id][2],
    ]) {
      const { frames } = trace(id, p, !!alt);
      assert.equal(
        frames.length % 4,
        0,
        id + " 的帧数不是 4 的倍数（每轮应为 4 帧）",
      );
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
assert.notDeepEqual(
  trace("jepa", 0).frames[3].before,
  trace("jepa", 0).frames[3].after,
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.log(e.message);
  });
  const shell = await browser.newPage({ javaScriptEnabled: false });
  await shell.goto("http://localhost:5173");
  assert.equal(
    await shell
      .locator("nav a")
      .first()
      .evaluate((a) => getComputedStyle(a).textDecorationLine),
    "none",
  );
  assert.equal(await shell.locator("footer").isVisible(), false);
  await shell.close();
  await page.goto("http://localhost:5173");
  await page.waitForSelector(".card");
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 910 });
    await page.screenshot({ path: "/tmp/site" + width + ".png" });
    const models = routes.flatMap((r) =>
      r.models.map((name, i) => [slugs[r.id][i], name]),
    );
    for (const [id, name] of [
      ...models,
      ["compare", ""],
      ["papers", ""],
      ["", ""],
    ]) {
      await page.evaluate((id) => (location.hash = id), id);
      await page.waitForFunction(
        (name) => document.title.startsWith(name),
        name,
      );
      await page.waitForFunction(
        (id) =>
          document.querySelector(
            id === "compare"
              ? "table"
              : id === "papers"
                ? ".papers"
                : id
                  ? ".studio"
                  : ".hero",
          ),
        id,
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (name) {
        await page.waitForSelector(".captions span");
        assert(!/加载/.test(await page.textContent(".sceneLegend")));

        await page.evaluate(() => {
          for (let view = 0; view < 2; view++) {
            document.querySelector('[data-action="mode"]').click();
            for (const button of [
              ...document.querySelectorAll(".scrub button"),
            ]) {
              const frame = button.dataset.frame;
              document
                .querySelector('.scrub [data-frame="' + frame + '"]')
                .click();
              if (
                !document.querySelector('[data-stage][aria-current="true"]') ||
                /NaN|undefined/.test(
                  document.querySelector(".studio").innerHTML,
                ) ||
                document.documentElement.scrollWidth > innerWidth
              )
                throw Error(location.hash + " " + frame);
            }
          }
        });
        assert.equal(
          await page.locator(".reader .math .katex").count(),
          formulasPerLesson[id],
        );
        assert.equal(await page.locator(".probe,.lab,.katex-error").count(), 0);
        await page.click('[data-action="math"]');
        await page.waitForSelector(".walk");
        const formulas = await page.locator(".walk option").count();
        assert.ok(formulas >= 3);
        for (let op = 0; op < formulas; op++) {
          await page.selectOption(".walk select", String(op));
          const legend = await page.textContent(".sceneLegend");
          await page.click('[data-walk="next"]');
          assert.notEqual(await page.textContent(".sceneLegend"), legend);
          await page.click('[data-walk="prev"]');
          assert.equal(await page.textContent(".sceneLegend"), legend);
        }
        if (id === "ttt-mlp") {
          const legend = await page.textContent(".sceneLegend");
          await page.click('[data-walk="run"]');
          await page.waitForFunction(
            (s) => document.querySelector(".sceneLegend").textContent !== s,
            legend,
          );
          await page.click('[data-walk="run"]');
        }
        await page.click('[data-action="math"]');
        if (id === "llm-jepa") {
          await page.click('[data-round="0"]');
          await page.click('[data-stage="3"]');
          assert.match(await page.textContent(".learnValues"), /0.69663/);
          await page.selectOption(".pairMode", "4");
          assert.match(await page.textContent(".learnValues"), /0.65573/);
          await page.fill(".studio input", "0");
          assert.match(await page.textContent(".learnValues"), /0.66697/);
          await page.click("[data-example]");
          assert.equal(await page.inputValue(".pairMode"), "0");
        }
        if (id === "vl-jepa") {
          await page.click('[data-round="2"]');
          await page.click('[data-stage="3"]');
          assert.match(await page.textContent(".learnValues"), /橙色　✓/);
          await page.selectOption(".viewInput", "1");
          assert.match(await page.textContent(".learnValues"), /横向　✓/);
          await page.click('[data-round="3"]');
          assert.match(await page.textContent(".learnValues"), /纵向　✓/);
          await page.fill(".studio input", "0.65");
          assert.match(await page.textContent(".learnValues"), /漏掉变化/);
          await page.click("[data-example]");
          assert.equal(await page.inputValue(".viewInput"), "0");
        }
        if (id === "mamba-2") {
          await page.click('[data-round="2"]');
          await page.click('[data-stage="2"]');
          assert.match(
            await page.textContent(".learnValues"),
            /1.0415　-0.075/,
          );
          await page.selectOption(".chunkSize", "4");
          assert.match(await page.textContent(".learnValues"), /0　0.9665/);
          await page.click("[data-example]");
          assert.equal(await page.inputValue(".chunkSize"), "2");
        }
        if (id.startsWith("ttt-")) {
          await page.click("[data-example]");
          assert.equal(await page.textContent(".transport code"), "7 / 16");
          const details = page.locator(".learnValues");
          const mlp = id === "ttt-mlp";
          assert.match(
            await details.textContent(),
            mlp ? /1.0871 → 0.9059/ : /0.6258 → 0.4899/,
          );
          await page.click('[data-action="terrain"]');
          assert.match(await page.textContent(".sceneLegend"), /损失/);
          await page.selectOption(".rateScope", "step");
          await page.locator(".studio input").fill("0.15");
          if (mlp) assert.match(await details.textContent(), /1.0871 → 0.876/);
          await page.click('[data-stage="3"]');
          if (mlp) assert.match(await details.textContent(), /0.1744/);
          await page.click('[data-round="0"]');
          assert.equal(await page.textContent(".studio output"), "0.1");
          await page.click('[data-round="1"]');
          assert.equal(await page.textContent(".studio output"), "0.15");
          await page.click('[data-action="restore"]');
          assert.match(await details.textContent(), mlp ? /1.0636/ : /0.9544/);
        }
        if (id === "llada" || id === "illada") {
          await page.click('[data-round="0"]');
          await page.click('[data-stage="0"]');
          await page.click('[data-action="tensors"]');
          await page.click('[data-position="2"]');
          assert.match(await page.textContent(".captions"), /位置 3 →/);
          assert.match(await page.textContent(".captions"), /注意力/);
          await page.click('[data-action="plus"]');
          await page.click('[data-action="pan"]');
          await page.locator(".orbit canvas").scrollIntoViewIfNeeded();
          const box = await page.locator(".orbit canvas").boundingBox();
          const style = () =>
            page.locator(".captions span").first().getAttribute("style");
          const old = await style();
          await page.mouse.move(box.x + 90, box.y + 100);
          await page.mouse.down();
          await page.mouse.move(box.x + 120, box.y + 105, { steps: 3 });
          await page.mouse.up();
          assert.notEqual(await style(), old);
          await page.click('[data-action="home"]');
          await page.click('[data-action="pan"]');
          await page.click('[data-action="tensors"]');
        }
        if (id === "llada") {
          await page.click('[data-round="0"]');
          await page.click('[data-stage="1"]');
          await page.click('[data-position="2"]');
          assert.match(await page.textContent(".ranked"), /^学78.5%/);
          await page.selectOption(".context", "1");
          assert.match(await page.textContent(".ranked"), /^阅99/);
          assert.equal(await page.textContent(".transport code"), "2 / 8");
        }
        if (id === "illada") {
          await page.selectOption(".context", "1");
          assert.equal(await page.locator("[data-round]").count(), 1);
          assert.match(await page.textContent(".predictions"), /好啊终/);
        }
        if (await page.locator(".memoryMode").count()) {
          await page.click('[data-round="2"]');
          await page.selectOption(".lookup", "A");
          const read = () =>
            page.locator(".learnValues div").nth(1).textContent();
          const before = await read();
          assert.equal(
            before.split("　")[0],
            {
              "rwkv-7": "-0.4659",
              xlstm: "-0.3241",
              "gated-deltanet": "-0.4738",
              "kimi-linear": "-0.473",
            }[id],
          );
          await page.selectOption('[data-second="2"]', "1");
          assert.notEqual(await read(), before);
          assert.equal((await read()).split("　")[0], before.split("　")[0]);
          await page.selectOption('[data-key="2"]', "C");
          assert.ok(parseFloat(await read()) > 0);
          await page.selectOption(".lookup", "B");
          assert.match(await page.textContent(".learnValues"), /最近写入 B/);
          await page.click("[data-example]");
          assert.equal(await page.inputValue(".memoryMode"), "manual");
        }
        await page.locator(".studio input").press("ArrowRight");
        const results = await page.locator(".trial b").allTextContents();
        assert.equal(new Set(results).size, 2, id);
        for (const i of [1, 0]) {
          await page.click(i ? '[data-trial="1"]' : '[data-case="0"]');
          assert.equal(
            await page.getAttribute('[data-case="' + i + '"]', "aria-pressed"),
            "true",
          );
          const detail = await page.textContent(".detail");
          if (id === "illada") {
            assert.equal(
              (await page.locator("[data-round]").count()) + " 轮",
              results[i],
            );
          } else {
            assert.ok(
              detail.includes(results[i].replace(" ", "")),
              id + " " + results[i] + " " + detail,
            );
          }
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await page.click('[data-action="network"]');
        await page.waitForSelector(".netInfo");
        assert.match(
          await page.textContent(".sceneLegend"),
          id === "mamba" ? /24 层实测/ : /教学网络/,
        );
        await page.click('[data-action="play"]');
        await page.waitForFunction(
          () =>
            parseFloat(
              document.querySelector(".netProgress").style.transform.slice(7),
            ) > 0,
        );
        await page.click('[data-action="play"]');
        const paused = await page.getAttribute(".netProgress", "style");
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        assert.equal(await page.getAttribute(".netProgress", "style"), paused);
        await page.evaluate(() => {
          for (const b of document.querySelectorAll("[data-frame]")) {
            b.click();
            const label = document.querySelector(".netInfo").textContent;
            if (
              !label ||
              /NaN|undefined/.test(label) ||
              document.documentElement.scrollWidth > innerWidth
            )
              throw Error(location.hash + " " + label);
          }
        });
        if (id === "mamba") {
          assert.match(await page.textContent(".netInfo"), /Paris/);
          await page.locator(".layerBars button").nth(11).click();
          assert.match(await page.textContent(".netInfo"), /第 12 层/);
          assert.equal(await page.locator(".topWord").count(), 3);
        }
        await page.click('[data-action="network"]');
        assert.equal(await page.locator(".netInfo").count(), 0);
        assert.equal(await page.locator(".bridge").count(), 1);
      }
    }
  }
  await page.click('nav a[href="#notes"]');
  await page.waitForSelector(".noteList");
  assert.ok((await page.locator(".noteList a").count()) >= 2);
  await page.click('.noteList a[href="#ssd-chunks"]');
  await page.waitForSelector(".boundary");
  await page.reload();
  await page.waitForSelector(".boundary");
  assert.equal(await page.locator(".boundary .lost").count(), 0);
  await page.uncheck(".boundary input");
  assert.equal(await page.locator(".boundary .lost").count(), 2);
  await page.selectOption(".boundary select", "4");
  assert.equal(await page.locator(".boundary .lost").count(), 0);
  await page.click("#search");
  await page.fill("dialog input", "切开序列");
  assert.equal(
    await page.locator("dialog a").first().getAttribute("href"),
    "#ssd-chunks",
  );
  await page.keyboard.press("Escape");
  await page.click(".fieldnote .next");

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
  await page.waitForSelector(".mambaText");
  await page.selectOption(".transport select", { label: "2×" });
  await page.click('[data-action="play"]');
  await page.waitForSelector('[data-stage="1"][aria-current="true"]');
  await page.click('[data-action="play"]');
  await page.click('[data-action="back"]');
  assert.equal(await page.textContent(".transport code"), "1 / 16");
  await page.locator(".studio input").press("ArrowRight");
  assert.equal(await page.textContent(".studio output"), "1.05");
  await page.click('[data-action="restore"]');
  await page.click('[data-stage="2"]');
  await page.click('[data-round="1"]');
  assert.equal(await page.textContent(".transport code"), "7 / 16");
  const result = page.locator(".detail div").first();
  const original = await result.textContent();
  await page.selectOption('[data-x="1"]', "-1");
  assert.notEqual(await result.textContent(), original);
  assert.equal(await page.textContent(".transport code"), "7 / 16");
  await page.click('[data-action="restore"]');
  assert.equal(await result.textContent(), original);
  await page.setViewportSize({ width: 1360, height: 960 });
  const canvas = page.locator(".space canvas");
  await canvas.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await canvas.boundingBox();
  const projected = await page
    .locator(".captions span")
    .filter({ hasText: /^T2$/ })
    .boundingBox();
  const position = {
    x: projected.x + projected.width / 2 - x,
    y: projected.y + projected.height / 2 - y + height * 0.065,
  };
  await canvas.hover({ position });
  await page.waitForSelector(".valueTip:not([hidden])");
  await canvas.click({ position });
  assert.equal(await page.textContent(".transport code"), "5 / 16");
  const snapshot = () =>
    page.locator(".captions span").first().getAttribute("style");
  const before = await snapshot();
  await page.mouse.down();
  await page.mouse.move(x + width * 0.8, y + height * 0.6, { steps: 6 });
  await page.mouse.up();
  assert.notEqual(await snapshot(), before);
  await page.click('[data-action="home"]');
  assert.equal(await snapshot(), before);
  await page.click("[data-example]");
  assert.equal(await page.textContent(".transport code"), "19 / 20");
  assert.equal(await result.textContent(), "0.0036073");
  await page.selectOption(".componentPick select", "15");
  assert.equal(await result.textContent(), "0.0000270");
  await page.click('[data-action="mode"]');
  assert.match(await page.textContent(".overview"), /0.000027/);
  await page.click('[data-phase="3"]');
  assert.match(await page.textContent(".detail"), /分量 15 的贡献/);
  await page.click('[data-action="mode"]');
  assert.match(await page.textContent(".scope"), /分量 15/);

  await page.click('[data-action="replay"]');
  assert.equal(await page.textContent(".transport code"), "1 / 16");
  const fallbackPage = await browser.newPage({
    viewport: { width: 320, height: 850 },
  });
  fallbackPage.on("pageerror", (e) => errors.push(e));
  await fallbackPage.route("**/spatial.js*", (route) => route.abort());
  await fallbackPage.goto("http://localhost:5173/#mamba");
  await fallbackPage.waitForSelector(".overview svg");
  await fallbackPage.click("[data-example]");
  assert.match(await fallbackPage.textContent(".overview"), /France/);
  assert.match(await fallbackPage.textContent(".detail"), /0.0036073/);
  await fallbackPage.selectOption(".componentPick select", "15");
  assert.match(await fallbackPage.textContent(".scope"), /分量 15/);
  assert.doesNotMatch(await fallbackPage.textContent(".detail"), /0.0036073/);
  await fallbackPage.click('[data-case="0"]');
  assert.match(await fallbackPage.textContent(".detail"), /0.603/);
  await fallbackPage.close();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  devServer?.kill();
}
