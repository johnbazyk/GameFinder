import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:8112";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(20000);
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const go = async (path) => {
    await page.goto(base + path, { waitUntil: "domcontentloaded" });
    await page.locator("[data-app-footer]").waitFor({ state: "attached" });
  };
  const plan = async (name) => {
    await go("/profile");
    await page.getByRole("heading", { name: "Subscription testing" }).waitFor();
    const b = page.getByRole("button", { name, exact: true });
    await b.click();
    await page.waitForLoadState("domcontentloaded");
    await page
      .getByRole("button", { name, exact: true })
      .and(page.locator('[aria-pressed="true"]'))
      .waitFor();
    await page
      .locator('[data-ad-plan="' + (name === "Premium" ? "premium" : "free") + '"]')
      .waitFor({ state: "attached" });
  };
  const chart = page.locator("svg[aria-labelledby]").filter({ has: page.locator("desc") });
  const desc = () => chart.locator("desc").textContent();
  await plan("Premium");
  await go("/game/3931");
  await page.getByRole("button", { name: "Adjust my ratings", exact: true }).waitFor();
  assert.match(await desc(), /Social Interaction: 1 out of 5/);
  assert.match(await desc(), /Resource Management: 2.5 out of 5/);
  await page.getByRole("button", { name: "Adjust my ratings", exact: true }).click();
  await page.getByLabel("Strategy personal rating").selectOption("1.5");
  await page.getByRole("button", { name: "Save my ratings" }).click();
  assert.match(await desc(), /Strategy: 1.5 out of 5/);
  await page.getByRole("button", { name: "GameFinder profile", exact: true }).click();
  assert.match(await desc(), /Strategy: 4 out of 5/);
  await page.reload();
  await page.getByRole("button", { name: "My profile", exact: true }).click();
  assert.match(await desc(), /Strategy: 1.5 out of 5/);
  console.log("PASS capitalization, personal edit, canonical separation, reload persistence");
  await plan("Free");
  await go("/game/3931");
  await page.getByRole("button", { name: "Premium · Adjust my ratings", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "My profile", exact: true }).count(), 0);
  assert.match(await desc(), /Strategy: 4 out of 5/);
  await plan("Premium");
  await go("/game/3931");
  await page.getByRole("button", { name: "My profile", exact: true }).click();
  assert.match(await desc(), /Strategy: 1.5 out of 5/);
  await page.getByRole("button", { name: "Adjust my ratings", exact: true }).click();
  await page.getByRole("button", { name: "Reset to GameFinder" }).click();
  assert.match(await desc(), /Strategy: 4 out of 5/);
  assert.equal(await page.getByRole("button", { name: "My profile", exact: true }).count(), 0);
  console.log("PASS downgrade, restoration, reset");
  await go("/discover");
  const rec = page.getByRole("list", { name: "Discover recommendations" });
  await rec.waitFor();
  assert.equal(await rec.getByRole("listitem").count(), 3);
  assert.ok((await rec.getByRole("listitem").first().locator("p").count()) >= 3);
  await go("/game/3931");
  assert.equal(await page.locator('[aria-label="Similar game recommendations"] a').count(), 3);
  console.log("PASS Discover explanations and recommendation limits");
  await go("/wizard");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.getByRole("button", { name: "Advanced exact-score filters", exact: true }).click();
  await page.getByRole("checkbox", { name: "Strategy", exact: true }).check();
  await page.getByLabel("Strategy comparison").selectOption("exact");
  await page.getByLabel("Strategy score").fill("4");
  await page.getByRole("button", { name: "Sniff it out" }).click();
  await page.getByText("Strategy: exactly 4", { exact: true }).waitFor();
  assert.equal(await page.locator("article").count(), 3);
  await plan("Free");
  await go("/results");
  await page.getByText("Run a new search", { exact: true }).waitFor();
  assert.equal(await page.getByText("Strategy: exactly 4", { exact: true }).count(), 0);
  console.log("PASS exact-target result chips and downgrade blocks cached advanced search");
  console.log("ALL PASS");
} finally {
  await browser.close();
}
