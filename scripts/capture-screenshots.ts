import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const baseURL = process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000";
const outDir = path.join(process.cwd(), "docs", "screenshots");
const sizes = [
  { name: "360", width: 360, height: 800 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 900 },
] as const;
const themes = ["light", "dark"] as const;
const pages = [
  { name: "landing", path: "/", needsDemo: false },
  { name: "assistant", path: "/app", needsDemo: true },
  { name: "products", path: "/app/products", needsDemo: true },
  { name: "orders", path: "/app/orders", needsDemo: true },
  { name: "settings", path: "/app/settings", needsDemo: true },
] as const;

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.CI ? undefined : "msedge",
  });

  for (const theme of themes) {
    for (const size of sizes) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
      });
      const page = await context.newPage();
      await page.addInitScript((value) => {
        localStorage.setItem("storehand-theme", value);
      }, theme);

      await page.goto(`${baseURL}/`);
      await page.screenshot({
        path: path.join(outDir, `landing-${size.name}-${theme}.png`),
        fullPage: true,
      });

      await page.getByRole("button", { name: "Try the demo" }).click();
      await page.waitForURL(/\/app\/?$/, { timeout: 20000 });

      for (const target of pages.filter((item) => item.needsDemo)) {
        await page.goto(`${baseURL}${target.path}`);
        if (target.name === "assistant") {
          await page.getByText("No changes are waiting").or(page.getByText("Pending approvals")).first().waitFor({ timeout: 15000 });
          await page.getByText("Loading pending changes…").waitFor({ state: "hidden", timeout: 15000 }).catch(() => undefined);
        } else {
          await page.waitForTimeout(800);
        }
        await page.screenshot({
          path: path.join(outDir, `${target.name}-${size.name}-${theme}.png`),
          fullPage: true,
        });
      }

      await context.close();
    }
  }

  await browser.close();
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Screenshot capture failed.";
  console.error(message);
  process.exitCode = 1;
});
