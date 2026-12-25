import { expect, test } from "@playwright/test";

test("landing page shows the StoreHand headline", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Run your store by asking." }),
  ).toBeVisible();
  await expect(page.getByText("StoreHand", { exact: true })).toBeVisible();
});
