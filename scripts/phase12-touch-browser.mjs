/** Local-only mobile Chrome gesture acceptance, no external network or saved test data. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.GAMEFINDER_TEST_URL ?? "http://127.0.0.1:8115";
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const cdp = await page.context().newCDPSession(page);
  const go = async (path) => {
    const res = await page.goto(base + path, { waitUntil: "domcontentloaded" });
    assert.equal(res.status(), 200);
    await page.locator("[data-app-footer]").waitFor({ state: "attached" });
    await page.waitForFunction(
      () => document.querySelector("[data-app-footer]")?.getAttribute("data-ad-plan") !== "unknown",
    );
  };
  const scale = () => page.evaluate(() => visualViewport.scale);
  const touch = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const point = (x, y, id) => ({ x, y, id, radiusX: 2, radiusY: 2, force: 1 });
  const pinch = async (x, y) => {
    await touch("touchStart", [point(x - 22, y, 0), point(x + 22, y, 1)]);
    for (let gap = 32; gap <= 112; gap += 10) {
      await touch("touchMove", [point(x - gap, y, 0), point(x + gap, y, 1)]);
      await page.waitForTimeout(24);
    }
    await touch("touchEnd", []);
    await page.waitForTimeout(300);
  };
  const noZoom = async (label, x, y) => {
    const before = await scale();
    await pinch(x, y);
    const after = await scale();
    assert.ok(Math.abs(after - before) < 0.025, label + ": " + before + " → " + after);
    console.log("PASS", label, "scale", before, "→", after);
  };
  await go("/");
  await page.getByRole("button", { name: "Find a Game" }).waitFor();
  // Positive control: the same input must be capable of zooming when the
  // CSS policy is deliberately relaxed in this disposable page only.
  const override = await page.addStyleTag({
    content: "html, body, body * { touch-action: auto !important; }",
  });
  await pinch(195, 320);
  assert.ok((await scale()) > 1.1, "Gesture positive control did not zoom");
  console.log("PASS positive control: pinch zooms when app policy is relaxed");
  await override.evaluate((el) => el.remove());
  await go("/");
  await noZoom("Home pinch", 195, 320);
  const find = page.getByRole("button", { name: "Find a Game" });
  await find.tap();
  await page.waitForURL("**/wizard");
  console.log("PASS touch navigation");
  await go("/discover");
  await noZoom("Discover pinch", 195, 320);
  await touch("touchStart", [point(195, 620, 0)]);
  for (let y = 590; y >= 260; y -= 30) {
    await touch("touchMove", [point(195, y, 0)]);
    await page.waitForTimeout(22);
  }
  await touch("touchEnd", []);
  await page.waitForFunction(() => window.scrollY > 50);
  console.log("PASS vertical touch scrolling");
  await go("/vault");
  await page
    .getByRole("button", { name: /Search by title/ })
    .first()
    .tap();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const input = dialog.getByRole("textbox", { name: "Search the catalog" });
  await input.waitFor();
  assert.equal(await input.evaluate((el) => getComputedStyle(el).touchAction), "pan-x pan-y");
  assert.ok(await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 16));
  await input.tap();
  await input.fill("Catan");
  await dialog
    .getByRole("button", { name: /Details for Catan/i })
    .first()
    .waitFor();
  assert.ok(Math.abs((await scale()) - 1) < 0.025, "input zoomed");
  const box = await dialog.boundingBox();
  await noZoom("Portaled search dialog pinch", 195, Math.min(680, Math.max(170, box.y + 100)));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  console.log("PASS input focus, typing and dialog dismissal");
  assert.deepEqual(errors, []);
  console.log("ALL PASS");
} finally {
  await browser.close();
}
