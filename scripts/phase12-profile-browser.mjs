import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:8112";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  serviceWorkers: "block",
});
page.setDefaultTimeout(15000);
await page.route("**/*", (r) =>
  new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
);
const go = async (path) => {
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.locator("[data-app-footer]").waitFor({ state: "attached" });
};
let original;
const plan = async (name) => {
  await go("/profile");
  await page.getByRole("heading", { name: "Subscription testing" }).waitFor();
  const b = page.getByRole("button", { name, exact: true });
  if ((await b.getAttribute("aria-pressed")) !== "true") {
    await b.click();
    await b.and(page.locator('[aria-pressed="true"]')).waitFor();
  }
};
try {
  await go("/profile");
  await page.getByRole("heading", { name: "Subscription testing" }).waitFor();
  original = await page
    .locator('button[aria-pressed="true"]')
    .filter({ hasText: /^(Actual|Free|Premium)$/ })
    .innerText();
  await go("/");
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.id === "settings");
  const dark = page.getByRole("switch", { name: "Dark mode" });
  const haptics = page.getByRole("switch", { name: "Haptics" });
  const d = await dark.getAttribute("aria-checked"),
    h = await haptics.getAttribute("aria-checked");
  await dark.click();
  await haptics.click();
  await page.reload();
  await dark.waitFor();
  assert.equal(await dark.getAttribute("aria-checked"), String(d !== "true"));
  assert.equal(await haptics.getAttribute("aria-checked"), String(h !== "true"));
  assert.equal(
    await page.evaluate(() => document.documentElement.classList.contains("dark")),
    d !== "true",
  );
  await dark.click();
  await haptics.click();
  console.log(
    "PASS Settings menu focus, accessible switches, theme and haptics reload persistence",
  );
  await go("/profile");
  const input = page.getByRole("textbox", { name: "Display name" });
  await input.waitFor();
  await page.waitForFunction(
    () => !document.querySelector('input[aria-label="Display name"]')?.disabled,
  );
  const beforeName = await input.inputValue();
  const colors = page
    .locator("button[aria-pressed]")
    .filter({ has: page.locator("span.rounded-full") });
  const beforeColor = await colors
    .and(page.locator('[aria-pressed="true"]'))
    .getAttribute("aria-label");
  const testColor = beforeColor === "Moss" ? "Sky" : "Moss";
  try {
    await input.fill("Phase 12 Profile Fixture");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("heading", { name: "Phase 12 Profile Fixture", exact: true }).waitFor();
    await page.getByRole("button", { name: testColor, exact: true }).click();
    await page
      .getByRole("button", { name: testColor, exact: true })
      .and(page.locator('[aria-pressed="true"]'))
      .waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Phase 12 Profile Fixture", exact: true }).waitFor();
    await page
      .getByRole("button", { name: testColor, exact: true })
      .and(page.locator('[aria-pressed="true"]'))
      .waitFor();
    assert.equal(await input.inputValue(), "Phase 12 Profile Fixture");
    console.log("PASS display name and player color saved and restored after reload");
  } finally {
    await input.fill(beforeName);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("heading", { name: beforeName, exact: true }).waitFor();
    await page.getByRole("button", { name: beforeColor, exact: true }).click();
    await page
      .getByRole("button", { name: beforeColor, exact: true })
      .and(page.locator('[aria-pressed="true"]'))
      .waitFor();
  }
  for (const name of ["Free", "Premium"]) {
    await plan(name);
    await go("/premium");
    await page.getByRole("heading", { name: "Compare Free and Premium" }).waitFor();
    await page
      .getByText(
        "Checkout is disabled until Stripe pricing and subscription management are configured.",
      )
      .waitFor();
    assert.equal(await page.getByRole("button", { name: /Monthly.*4\.99/ }).isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: /Annual.*44\.99/ }).isDisabled(), true);
    assert.equal(await page.getByRole("row", { name: /Vault capacity 50 Unlimited/ }).count(), 1);
    await page
      .locator('[data-ad-plan="' + name.toLowerCase() + '"]')
      .waitFor({ state: "attached" });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    await page.reload();
    await page
      .locator('[data-ad-plan="' + name.toLowerCase() + '"]')
      .waitFor({ state: "attached" });
    if (name === "Premium")
      await page.getByRole("heading", { name: "You're on Premium" }).waitFor();
    console.log(
      "PASS " + name + " comparison, locked prices, checkout disabled, plan reload, mobile layout",
    );
  }
} finally {
  try {
    if (original) await plan(original);
  } finally {
    await browser.close();
  }
}
