// Local-only layout and interaction regression; no external requests.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:8112";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const failures = [];
const check = (ok, label) => {
  if (!ok) {
    failures.push(label);
    console.log("FAIL", label);
  }
};
const dimensions = [
  [320, 568],
  [390, 844],
  [768, 1024],
  [1280, 800],
];
let original;
const go = async (page, path) => {
  const r = await page.goto(base + path, { waitUntil: "domcontentloaded" });
  assert.equal(r.status(), 200);
  await page.locator("[data-app-footer]").waitFor({ state: "attached" });
  await page.waitForFunction(
    () => document.querySelector("[data-app-footer]")?.getAttribute("data-ad-plan") !== "unknown",
  );
};
const plan = async (page, name) => {
  await go(page, "/profile");
  await page.getByRole("heading", { name: "Subscription testing" }).waitFor();
  const b = page.getByRole("button", { name, exact: true });
  if ((await b.getAttribute("aria-pressed")) !== "true") {
    await b.click();
    await b.and(page.locator('[aria-pressed="true"]')).waitFor();
  }
};
const inspect = async (page, label, expectedAd) => {
  const metrics = await page.evaluate(() => {
    const root = document.documentElement;
    const visible = (e) =>
      e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const w = root.clientWidth;
    const overflow = [...document.querySelectorAll("main *,header *,footer *")]
      .filter((e) => {
        if (!visible(e) || e.closest("svg")) return false;
        const r = e.getBoundingClientRect();
        return r.right > w + 2 || r.left < -2;
      })
      .slice(0, 5)
      .map((e) => e.tagName + ":" + e.textContent.trim().slice(0, 45));
    return {
      overflow: root.scrollWidth > w + 1,
      offenders: overflow,
      main: [...document.querySelectorAll("main")].filter(visible).length,
      nav: [...document.querySelectorAll('nav[aria-label="Primary navigation"]')].filter(visible)
        .length,
      ads: document.querySelectorAll('[aria-label="Advertisement"]').length,
    };
  });
  check(!metrics.overflow, label + " horizontal overflow " + JSON.stringify(metrics.offenders));
  check(metrics.main === 1, label + " main landmark count " + metrics.main);
  check(metrics.ads === expectedAd, label + " ad count " + metrics.ads);
  if (!label.includes("/wizard"))
    check(metrics.nav === 1, label + " primary navigation count " + metrics.nav);
};
const admin = await browser.newPage({ viewport: { width: 390, height: 844 } });
await admin.route("**/*", (r) =>
  new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
);
try {
  await go(admin, "/profile");
  await admin.getByRole("heading", { name: "Subscription testing" }).waitFor();
  original = await admin
    .locator('button[aria-pressed="true"]')
    .filter({ hasText: /^(Actual|Free|Premium)$/ })
    .innerText();
  for (const mode of ["Free", "Premium"]) {
    await plan(admin, mode);
    for (const [width, height] of dimensions) {
      const ctx = await browser.newContext({
        viewport: { width, height },
        isMobile: width < 640,
        hasTouch: width < 640,
        serviceWorkers: "block",
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) =>
        new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
      );
      const label = mode + " " + width + "x" + height;
      for (const path of [
        "/",
        "/vault",
        "/discover",
        "/profile",
        "/premium",
        "/table-setup",
        "/recently-played",
        "/scoreboard",
        "/game/13",
        "/game/13/teach",
        "/game/13/score",
      ]) {
        await go(page, path);
        await inspect(page, label + " " + path, mode === "Free" ? 1 : 0);
      }
      await go(page, "/");
      const menu = page.getByRole("button", { name: "Open navigation menu" });
      await menu.click();
      await page.getByRole("navigation", { name: "Secondary navigation" }).waitFor();
      await page.keyboard.press("Escape");
      check((await menu.getAttribute("aria-expanded")) === "false", label + " menu Escape");
      check(await menu.evaluate((e) => document.activeElement === e), label + " menu focus return");
      await menu.click();
      await page.getByRole("navigation", { name: "Secondary navigation" }).waitFor();
      await page.mouse.click(4, Math.min(height - 100, 350));
      check((await menu.getAttribute("aria-expanded")) === "false", label + " menu outside tap");
      const skip = page.getByRole("link", { name: "Skip to main content" });
      await skip.focus();
      await page.keyboard.press("Enter");
      check(
        await page.locator("#main-content").evaluate((e) => document.activeElement === e),
        label + " skip main focus",
      );
      const surprise = page.getByRole("button", { name: "Surprise Me", exact: true });
      await surprise.click();
      const dialog = page.getByRole("dialog", { name: "Surprise Me" });
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      check(
        await surprise.evaluate((e) => document.activeElement === e),
        label + " Surprise dialog focus return",
      );
      await go(page, "/vault");
      const scanButton = page.getByRole("button", { name: "Scan Games", exact: true });
      await scanButton.click();
      const scan = page.getByRole("dialog", { name: "Scan games" });
      await scan.waitFor();
      const manualButton = scan.getByRole("button", { name: "Search or add a missing title" });
      await manualButton.click();
      const manual = page.getByRole("dialog", { name: "Search by title" });
      await manual.waitFor();
      await manual.getByRole("textbox", { name: "Search the catalog" }).fill("Catan");
      await page.keyboard.press("Escape");
      await manual.waitFor({ state: "hidden" });
      await scan.waitFor();
      await page.waitForFunction(
        () => document.activeElement?.textContent?.trim() === "Search or add a missing title",
      );
      check(
        await manualButton.evaluate((e) => document.activeElement === e),
        label + " manual focus restoration",
      );
      await page.keyboard.press("Escape");
      await scan.waitFor({ state: "hidden" });
      await page.waitForFunction(
        () => document.activeElement?.textContent?.trim() === "Scan Games",
      );
      check(
        await scanButton.evaluate((e) => document.activeElement === e),
        label + " scanner focus restoration",
      );
      await go(page, "/wizard");
      for (let step = 0; step < 4; step++) {
        await inspect(page, label + " /wizard step " + (step + 1), mode === "Free" ? 1 : 0);
        const bar = page.getByRole("progressbar", { name: "Find a Game progress" });
        check(
          (await bar.getAttribute("aria-valuenow")) === String(step + 1),
          label + " wizard progress " + step,
        );
        check((await bar.locator("span").count()) === 4, label + " four pills");
        if (step < 3) await page.getByRole("button", { name: "Skip", exact: true }).click();
      }
      await page.getByRole("button", { name: "Skip", exact: true }).click();
      await page.waitForURL(base + "/results");
      await inspect(page, label + " /results", mode === "Free" ? 1 : 0);
      check(errors.length === 0, label + " page errors " + JSON.stringify(errors));
      console.log("CHECKED", label);
      await ctx.close();
    }
  }
} finally {
  try {
    if (original) await plan(admin, original);
  } finally {
    await browser.close();
  }
}
assert.deepEqual(failures, []);
console.log("PASS all viewport and interaction checks");
