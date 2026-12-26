import { expect, test } from "@playwright/test";
import { askAssistant, startDemo } from "./helpers";

const sizes = [
  { name: "phone", width: 360, height: 800 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

test.describe.configure({ timeout: 90000 });

for (const size of sizes) {
  test(`main journey on ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Run your store by asking." }),
    ).toBeVisible();
    await startDemo(page);

    await askAssistant(page, "Which products are almost sold out?");
    await expect(page.getByRole("table").first()).toBeVisible({ timeout: 20000 });

    await askAssistant(page, "Give all shirts 20% off until next week.");
    await expect(
      page.getByRole("button", { name: /Approve \d+ changes?/ }).first(),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("Nothing changes until you press Approve.")).toBeVisible();

    await page.goto("/app/products?category=Shirts");
    await expect(page.locator(".line-through")).toHaveCount(0);

    await page.goto("/app");
    await page.getByRole("button", { name: /Approve \d+ changes?/ }).first().click();
    await expect(page.getByText(/Applied to \d+ products?/).first()).toBeVisible({
      timeout: 20000,
    });

    await page.goto("/app/products?category=Shirts");
    await expect(page.locator(".line-through").first()).toBeVisible();

    await page.goto("/app");
    await page.getByRole("button", { name: "Undo" }).first().click();
    await expect(page.getByText("Fresh preview")).toBeVisible({ timeout: 20000 });
    const undoCard = page
      .getByRole("heading", { name: /^Undo:/ })
      .first()
      .locator("xpath=ancestor::article[1]");
    await undoCard.getByRole("button", { name: /Approve \d+ changes?/ }).click();
    await expect(undoCard.getByText("Applied", { exact: true })).toBeVisible({
      timeout: 20000,
    });

    await page.goto("/app/products?category=Shirts");
    await expect(page.locator(".line-through")).toHaveCount(0);
  });
}
