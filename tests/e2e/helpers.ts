import { expect, type Page } from "@playwright/test";

export const APP_ORIGIN = "http://localhost:3001";

export async function startDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/app\/?$/, { timeout: 20000 });
}

export async function askAssistant(page: Page, question: string) {
  await page.goto("/app");
  await page.getByLabel("Ask the assistant").fill(question);
  await page.getByRole("button", { name: "Send" }).click();
}

export async function e2eAction(
  page: Page,
  action: string,
): Promise<Record<string, unknown>> {
  const response = await page.request.post("/api/e2e", {
    data: { action },
    headers: { origin: APP_ORIGIN },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()) as Record<string, unknown>;
}
