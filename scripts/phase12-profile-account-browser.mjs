// Run only on the disposable auth-enabled local server with no real database.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:8113";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block",
});
const page = await context.newPage();
page.setDefaultTimeout(25000);
await page.route("**/*", (r) =>
  new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
);
const go = async (path) => {
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  if (path === "/profile") await page.locator("[data-app-footer]").waitFor({ state: "attached" });
};
const tag = Date.now().toString(36);
const sign = async (name, create, heading = name) => {
  await go("/login");
  if (create) {
    await page.getByRole("button", { name: "New here? Create an account" }).click();
    await page.getByRole("textbox", { name: "Display name" }).fill(name);
  }
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(name.toLowerCase() + tag + "@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("SyntheticFixtureOnly123!");
  await page
    .getByRole("button", { name: create ? "Create account" : "Sign in", exact: true })
    .click();
  await page.waitForURL(base + "/");
  await go("/profile");
  await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  await page.waitForFunction(
    () => !document.querySelector('input[aria-label="Display name"]')?.disabled,
  );
};
const leave = async () => {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(base + "/");
  await go("/profile");
  await page.getByRole("link", { name: "Sign in", exact: true }).waitFor();
};
const rename = async (name) => {
  await page.getByRole("textbox", { name: "Display name" }).fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("heading", { name, exact: true }).waitFor();
};
const color = async (name) => {
  const b = page.getByRole("button", { name, exact: true });
  await b.click();
  await b.and(page.locator('[aria-pressed="true"]')).waitFor();
};
const owner = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("gamefinder-v2")).state.vaultOwnerId);
try {
  await sign("ProfileAlpha", true);
  const a = await owner();
  await rename("Alpha Edited");
  await color("Moss");
  await page.reload();
  await page.getByRole("heading", { name: "Alpha Edited", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Moss", exact: true })
    .and(page.locator('[aria-pressed="true"]'))
    .waitFor();
  await leave();
  await sign("ProfileBeta", true);
  assert.notEqual(await owner(), a);
  await rename("Beta Edited");
  await color("Sky");
  // Invoke the same server operation with a stale account identifier.
  const denied = await page.evaluate(async (oldOwner) => {
    try {
      const { updateMyProfile } = await import("/src/lib/social.ts");
      await updateMyProfile({ data: { displayName: "Must Not Save", expectedUserId: oldOwner } });
      return false;
    } catch (e) {
      return String(e?.message ?? e).includes("Account changed");
    }
  }, a);
  assert.equal(denied, true, "stale account mutation must reject");
  await page.reload();
  await page.getByRole("heading", { name: "Beta Edited", exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Sky", exact: true })
    .and(page.locator('[aria-pressed="true"]'))
    .waitFor();
  await leave();
  await sign("ProfileAlpha", false, "Alpha Edited");
  assert.equal(await owner(), a);
  await page
    .getByRole("button", { name: "Moss", exact: true })
    .and(page.locator('[aria-pressed="true"]'))
    .waitFor();
  await leave();
  await sign("ProfileBeta", false, "Beta Edited");
  await page
    .getByRole("button", { name: "Sky", exact: true })
    .and(page.locator('[aria-pressed="true"]'))
    .waitFor();
  console.log(
    "PASS authenticated profile name and color isolation, sign-out and restoration, stale account mutation rejected",
  );
} finally {
  await browser.close();
}
