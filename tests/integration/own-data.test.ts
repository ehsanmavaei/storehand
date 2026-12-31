/**
 * @vitest-environment node
 */
import { generateText, isStepCount } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAssistantTools } from "@/server/ai/proposal-tools";
import { resolveAssistantAccess } from "@/server/ai/provider";
import { createAuth } from "@/server/auth/auth";
import { aiKeys, products, stores, variants } from "@/server/db/schema";
import { getProduct } from "@/server/services/products";
import { createStoreForOwner } from "@/server/services/stores";
import { approveProposalApi } from "@/server/proposals/api";
import { buildPricePreview } from "@/server/proposals/preview";
import { savePendingProposal } from "@/server/proposals/store";
import {
  csvExportApi,
  csvImportApi,
  csvPreviewApi,
  getSettingsApi,
  saveAiKeyApi,
  testAiKeyApi,
} from "@/server/settings/api";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

const now = new Date("2026-12-25T16:00:00.000Z");
const FULL_KEY = "sk-test-owner-secret-key-4242";

const usage = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 8,
    text: 8,
    reasoning: undefined,
  },
};

function mockText(text: string) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
}

function mockToolThenText(toolName: string, input: unknown) {
  return new MockLanguageModelV4({
    doGenerate: [
      {
        content: [
          {
            type: "tool-call",
            toolCallId: "call-1",
            toolName,
            input: JSON.stringify(input),
          },
        ],
        finishReason: { unified: "tool-calls", raw: undefined },
        usage,
        warnings: [],
      },
      {
        content: [{ type: "text", text: "Here is the store result." }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      },
    ],
  });
}

function productsCsv(rows: string[]): string {
  return [
    "name,description,category,status,sku,variant_title,price,stock",
    ...rows,
  ].join("\n");
}

function ordersCsv(rows: string[]): string {
  return [
    "number,customer_name,status,placed_at,sku,quantity,unit_price",
    ...rows,
  ].join("\n");
}

async function createOwnerStore(email: string) {
  const db = await getTestDb();
  const auth = createAuth(db);
  const signedUp = await auth.api.signUpEmail({
    body: {
      name: "Store Owner",
      email,
      password: "correct-horse",
    },
  });
  const store = await createStoreForOwner(db, signedUp.user.id, {
    name: "Owner store",
    currency: "USD",
    timezone: "America/New_York",
  });
  return { db, store, userId: signedUp.user.id };
}

function assertNoFullKey(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  expect(text).not.toContain(FULL_KEY);
}

describe("own AI key and own data", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
  }, 120000);

  afterAll(async () => {
    await closeTestDb();
  });

  it("lets a new account import data, save a key, ask, approve and export", async () => {
    const { db, store } = await createOwnerStore("owner-journey@example.com");
    const logs: string[] = [];
    const spies = [
      vi.spyOn(console, "log").mockImplementation((...args) => {
        logs.push(args.map(String).join(" "));
      }),
      vi.spyOn(console, "error").mockImplementation((...args) => {
        logs.push(args.map(String).join(" "));
      }),
      vi.spyOn(console, "info").mockImplementation((...args) => {
        logs.push(args.map(String).join(" "));
      }),
      vi.spyOn(console, "warn").mockImplementation((...args) => {
        logs.push(args.map(String).join(" "));
      }),
    ];

    try {
      const productFile = productsCsv([
        "Linen Camp Shirt,Breathable linen,Shirts,active,LINEN-WHT-M,White / M,68.00,12",
        "=HACK Shirt,Formula name,Shirts,active,HACK-1,Default,20.00,4",
      ]);
      const productPreview = csvPreviewApi(
        store,
        "products",
        productFile,
        productFile.length,
      );
      expect(productPreview.status).toBe(200);
      expect(productPreview.body).toMatchObject({ rowCount: 2, errors: [] });

      const importedProducts = await csvImportApi(
        db,
        store,
        "products",
        productFile,
        productFile.length,
      );
      expect(importedProducts.status).toBe(200);

      const orderFile = ordersCsv([
        "1001,Alex Rivera,paid,2026-12-20T15:00:00.000Z,LINEN-WHT-M,2,68.00",
      ]);
      const importedOrders = await csvImportApi(
        db,
        store,
        "orders",
        orderFile,
        orderFile.length,
      );
      expect(importedOrders.status).toBe(200);

      const saved = await saveAiKeyApi(db, store, {
        provider: "openai",
        model: "gpt-5.6",
        apiKey: FULL_KEY,
      });
      expect(saved.status).toBe(200);
      assertNoFullKey(saved.body);
      expect(saved.body).toMatchObject({
        aiKey: { lastFour: "4242", provider: "openai", model: "gpt-5.6" },
      });

      const [stored] = await db
        .select()
        .from(aiKeys)
        .where(eq(aiKeys.storeId, store.id));
      expect(stored?.encryptedKey).toBeTruthy();
      expect(stored?.encryptedKey).not.toContain(FULL_KEY);
      expect(stored?.lastFour).toBe("4242");
      expect(stored?.iv).toBeTruthy();

      const settings = await getSettingsApi(db, store);
      assertNoFullKey(settings.body);
      expect(JSON.stringify(settings.body)).toContain("4242");

      const tested = await testAiKeyApi(db, store, mockText("OK"));
      expect(tested.status).toBe(200);
      assertNoFullKey(tested.body);

      const access = await resolveAssistantAccess(db, store);
      expect(access.kind).toBe("own");

      const [linen] = await db
        .select()
        .from(variants)
        .where(eq(variants.sku, "LINEN-WHT-M"));
      if (!linen) {
        throw new Error("Imported product missing.");
      }
      const shirt = { id: linen.productId };

      const tools = createAssistantTools({ db, store, now });
      const asked = await generateText({
        model: mockToolThenText("getLowStock", { limit: 5 }),
        tools,
        prompt: "Which products are low in stock?",
        stopWhen: isStepCount(6),
      });
      expect(asked.toolResults[0]?.output).toMatchObject({ kind: "lowStock" });

      const approvalNow = new Date();
      const preview = await buildPricePreview(
        db,
        store,
        { productIds: [shirt.id], newPriceMinor: 5400 },
        approvalNow,
      );
      const proposal = await savePendingProposal(db, {
        storeId: store.id,
        type: "price",
        input: { productIds: [shirt.id], newPriceMinor: 5400 },
        preview,
        now: approvalNow,
      });
      const approved = await approveProposalApi(db, store, proposal.id);
      expect(approved.status).toBe(200);

      const [variant] = await db
        .select()
        .from(variants)
        .where(eq(variants.sku, "LINEN-WHT-M"));
      expect(variant?.priceMinor).toBe(5400);
      expect(variant?.storeId).toBe(store.id);

      const exported = await csvExportApi(db, store, "products");
      expect(exported.status).toBe(200);
      const csv = (exported.body as { csv: string }).csv;
      expect(csv).toContain("LINEN-WHT-M");
      expect(csv).toContain("54");
      expect(csv).toContain("'=HACK Shirt");
      assertNoFullKey(csv);
      assertNoFullKey(logs.join("\n"));
    } finally {
      for (const spy of spies) {
        spy.mockRestore();
      }
    }
  });

  it("never returns or logs the full key, including on a failed test", async () => {
    const { db, store } = await createOwnerStore("owner-key@example.com");
    const logs: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
      logs.push(args.map(String).join(" "));
    });

    try {
      const saved = await saveAiKeyApi(db, store, {
        provider: "anthropic",
        model: "claude-haiku-5-5",
        apiKey: FULL_KEY,
      });
      assertNoFullKey(saved);

      const failed = await testAiKeyApi(
        db,
        store,
        new MockLanguageModelV4({
          doGenerate: async () => {
            throw new Error(`provider rejected ${FULL_KEY}`);
          },
        }),
      );
      expect(failed.status).toBe(400);
      assertNoFullKey(failed);
      assertNoFullKey(logs.join("\n"));

      const rejected = await saveAiKeyApi(db, store, {
        provider: "openai",
        model: "gpt-5.6",
        apiKey: FULL_KEY,
        baseURL: "https://evil.example/v1",
      });
      expect(rejected.status).toBe(400);
      assertNoFullKey(rejected.body);
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects invalid or oversized CSVs without writing rows", async () => {
    const { db, store } = await createOwnerStore("owner-csv@example.com");
    const invalid = productsCsv([
      "Good Shirt,Ok,Shirts,active,GOOD-1,M,10.00,2",
      "Bad Shirt,Ok,Shirts,active,BAD-1,M,not-a-price,2",
    ]);
    const preview = csvPreviewApi(store, "products", invalid, invalid.length);
    expect(preview.status).toBe(200);
    expect((preview.body as { errors: unknown[] }).errors.length).toBeGreaterThan(0);

    const imported = await csvImportApi(
      db,
      store,
      "products",
      invalid,
      invalid.length,
    );
    expect(imported.status).toBe(400);
    const leftover = await db
      .select()
      .from(products)
      .where(eq(products.storeId, store.id));
    expect(leftover).toEqual([]);

    const oversized = productsCsv([
      "Good Shirt,Ok,Shirts,active,GOOD-1,M,10.00,2",
    ]);
    const tooBig = await csvImportApi(
      db,
      store,
      "products",
      oversized,
      2 * 1024 * 1024 + 1,
    );
    expect(tooBig.status).toBe(400);
    const stillEmpty = await db
      .select()
      .from(products)
      .where(eq(products.storeId, store.id));
    expect(stillEmpty).toEqual([]);
  });

  it("returns 404 for another store's settings, export and product", async () => {
    const first = await createOwnerStore("owner-a@example.com");
    const second = await createOwnerStore("owner-b@example.com");
    const productFile = productsCsv([
      "Secret Coat,Only A,Jackets,active,SECRET-A,M,120.00,1",
    ]);
    await csvImportApi(
      first.db,
      first.store,
      "products",
      productFile,
      productFile.length,
    );
    await saveAiKeyApi(first.db, first.store, {
      provider: "gemini",
      model: "gemini-3.8-flash",
      apiKey: FULL_KEY,
    });

    const missing = await getSettingsApi(first.db, null);
    expect(missing.status).toBe(404);

    const otherExport = await csvExportApi(second.db, second.store, "products");
    expect(JSON.stringify(otherExport.body)).not.toContain("SECRET-A");
    expect(JSON.stringify(otherExport.body)).not.toContain(FULL_KEY);

    const [productA] = await first.db
      .select()
      .from(products)
      .where(eq(products.storeId, first.store.id));
    if (!productA) {
      throw new Error("Store A product missing.");
    }
    expect(await getProduct(second.db, second.store.id, productA.id)).toBeNull();

    const otherSettings = await getSettingsApi(second.db, second.store);
    expect(JSON.stringify(otherSettings.body)).not.toContain("4242");
    expect((otherSettings.body as { aiKey: unknown }).aiKey).toBeNull();

    const [otherStore] = await second.db
      .select()
      .from(stores)
      .where(eq(stores.id, second.store.id));
    expect(otherStore?.id).toBe(second.store.id);
  });

  it("asks a real store with no key for a key and never uses the demo model", async () => {
    const { db, store } = await createOwnerStore("owner-nokey@example.com");
    const access = await resolveAssistantAccess(db, store);
    expect(access.kind).toBe("needs-key");
  });
});
