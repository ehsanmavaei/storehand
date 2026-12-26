import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { startDemo } from "./helpers";

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  return results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );
}

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => {
    localStorage.setItem("storehand-theme", value);
  }, theme);
}

test("landing page has no serious accessibility errors in light theme", async ({
  page,
}) => {
  await setTheme(page, "light");
  await page.goto("/");
  expect(await seriousViolations(page)).toEqual([]);
});

test("landing page has no serious accessibility errors in dark theme", async ({
  page,
}) => {
  await setTheme(page, "dark");
  await page.goto("/");
  expect(await seriousViolations(page)).toEqual([]);
});

test("demo assistant has no serious accessibility errors", async ({ page }) => {
  await startDemo(page);
  expect(await seriousViolations(page)).toEqual([]);
});

test("keyboard users can reach Try the demo", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  if (await skip.isVisible()) {
    await page.keyboard.press("Tab");
  }
  const demo = page.getByRole("button", { name: "Try the demo" });
  for (let index = 0; index < 8; index += 1) {
    if (await demo.evaluate((node) => node === document.activeElement)) {
      break;
    }
    await page.keyboard.press("Tab");
  }
  await expect(demo).toBeFocused();
});
