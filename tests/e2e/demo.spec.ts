import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 60000 });

test("two browsers get separate demo stores", async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const firstPage = await first.newPage();
  const secondPage = await second.newPage();

  await firstPage.goto("/");
  await firstPage.getByRole("button", { name: "Try the demo" }).click();
  await expect(firstPage).toHaveURL(/\/app\/?$/, { timeout: 20000 });
  await expect(
    firstPage
      .getByText(
        "Demo store, your changes are private and deleted after 24 hours",
      )
      .first(),
  ).toBeVisible();

  await secondPage.goto("/");
  await secondPage.getByRole("button", { name: "Try the demo" }).click();
  await expect(secondPage).toHaveURL(/\/app\/?$/, { timeout: 20000 });

  const firstCookie = (await first.cookies()).find(
    (cookie) => cookie.name === "storehand_demo",
  );
  const secondCookie = (await second.cookies()).find(
    (cookie) => cookie.name === "storehand_demo",
  );

  expect(firstCookie?.value).toBeTruthy();
  expect(secondCookie?.value).toBeTruthy();
  expect(firstCookie?.value).not.toBe(secondCookie?.value);
  expect(firstCookie?.httpOnly).toBe(true);

  await first.close();
  await second.close();
});

test("another store's product link returns 404", async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const firstPage = await first.newPage();
  const secondPage = await second.newPage();

  await firstPage.goto("/");
  await firstPage.getByRole("button", { name: "Try the demo" }).click();
  await expect(firstPage).toHaveURL(/\/app\/?$/, { timeout: 20000 });
  await firstPage.goto("/app/products");
  const productLink = firstPage.locator("a[href*='product=']").first();
  const href = await productLink.getAttribute("href");
  const productId = href
    ? new URL(href, "http://localhost:3000").searchParams.get("product")
    : null;
  expect(productId).toBeTruthy();

  await secondPage.goto("/");
  await secondPage.getByRole("button", { name: "Try the demo" }).click();
  await expect(secondPage).toHaveURL(/\/app\/?$/, { timeout: 20000 });

  const response = await secondPage.goto(`/app/products?product=${productId}`);
  expect(response?.status()).toBe(404);

  await first.close();
  await second.close();
});

test("an account can sign up, create a store, sign out and sign in", async ({
  page,
}) => {
  const email = `owner-${Date.now()}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Store Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/new-store/, { timeout: 20000 });

  await page.getByLabel("Store name").fill("Owner store");
  await page.getByRole("button", { name: "Create store" }).click();
  await expect(page).toHaveURL(/\/app\/?$/, { timeout: 20000 });
  await expect(page.getByText("Owner store").first()).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/", { timeout: 20000 });

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/app\/?$/, { timeout: 20000 });
  await expect(page.getByText("Owner store").first()).toBeVisible();
});
