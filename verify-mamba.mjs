import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(60000);
  await page.goto("http://localhost:5173/#ssm");
  await page.click(".runModel button");
  await page.waitForSelector(".verified");
  await page.selectOption(".scale", "row");
  await page.click("[data-play]");
  await page.waitForFunction(() =>
    document.querySelector(".position b").textContent.includes("T3 /"),
  );
  await page.click("[data-play]");
  await page.click(".channels summary");
  await page.locator(".channels canvas").press("ArrowRight");
  await page.locator(".channels canvas").press("Enter");
  await page.waitForFunction(() =>
    document.querySelector(".readout").textContent.startsWith("c = 1 "),
  );
  await page.click(".channels summary");
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page
      .locator(".probe")
      .screenshot({ path: "/tmp/probe" + width + ".png" });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.click('.heat [data-layer="23"][data-token="0"]');
    await page.waitForFunction(() =>
      document
        .querySelector(".position b")
        ?.textContent.startsWith("L24 · T1 "),
    );
    await page.click("[data-peak]");
    await page.waitForSelector(".probeResults:not([inert])");
    await page.click('[data-j="15"]');
    await page.click('[data-move="1"]');
    assert.match(await page.textContent(".readout"), /j = 15/);
    for (let i = 0; i < 8; i++) {
      await page.click('[data-stage="' + i + '"]');
      assert((await page.textContent(".python")).length > 8);
      assert(!/NaN|undefined/.test(await page.textContent(".values")));
    }
    await page.fill(".probe textarea", "你好 <svg onload=alert(1)>");
    await page.click(".runModel button");
    await page.waitForSelector(".verified");
    assert.equal(await page.locator(".position svg").count(), 0);
    await page.selectOption(".indexes select", "0");
    await page.waitForFunction(() =>
      document.querySelector(".position b")?.textContent.startsWith("L1 · T2 "),
    );
  }
  await page.fill(".probe textarea", " a".repeat(65));
  await page.click(".runModel button");
  await page.waitForFunction(() =>
    document.querySelector(".status")?.textContent.includes("65 个 Token"),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
