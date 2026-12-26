import type { Database } from "@/server/db/client";
import type { CurrentStore } from "@/server/db/current-store";
import {
  deleteStoreAiKey,
  getPublicAiKey,
  saveStoreAiKey,
  testStoreAiKey,
} from "@/server/ai/keys";
import { CsvError } from "@/server/csv/parse";
import {
  exportOrderCsv,
  importOrderCsv,
  orderTemplateCsv,
  previewOrderCsv,
} from "@/server/csv/orders";
import {
  exportProductCsv,
  importProductCsv,
  previewProductCsv,
  productTemplateCsv,
} from "@/server/csv/products";
import { updateStoreSettings } from "@/server/services/settings";

function json(body: unknown, status: number) {
  return { status, body };
}

function missingStore() {
  return json({ error: "Not found." }, 404);
}

export async function getSettingsApi(
  db: Database,
  store: CurrentStore | null,
) {
  if (!store) {
    return missingStore();
  }
  return json(
    {
      store: {
        name: store.name,
        currency: store.currency,
        timezone: store.timezone,
        lowStockLimit: store.lowStockLimit,
        isDemo: store.isDemo,
      },
      aiKey: await getPublicAiKey(db, store.id),
    },
    200,
  );
}

export async function patchSettingsApi(
  db: Database,
  store: CurrentStore | null,
  body: unknown,
) {
  if (!store) {
    return missingStore();
  }
  try {
    const updated = await updateStoreSettings(db, store.id, body);
    return json(
      {
        store: {
          name: updated.name,
          currency: updated.currency,
          timezone: updated.timezone,
          lowStockLimit: updated.lowStockLimit,
        },
      },
      200,
    );
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The store details could not be saved.",
      },
      400,
    );
  }
}

export async function saveAiKeyApi(
  db: Database,
  store: CurrentStore | null,
  body: unknown,
) {
  if (!store) {
    return missingStore();
  }
  if (store.isDemo) {
    return json(
      {
        error:
          "The demo uses the built-in demo AI. Create an account to add your own key.",
      },
      400,
    );
  }
  if (body && typeof body === "object" && "baseURL" in body) {
    return json({ error: "Custom AI addresses are not allowed." }, 400);
  }
  try {
    const aiKey = await saveStoreAiKey(db, store.id, body);
    return json({ aiKey }, 200);
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "The AI key could not be saved.",
      },
      400,
    );
  }
}

export async function deleteAiKeyApi(
  db: Database,
  store: CurrentStore | null,
) {
  if (!store) {
    return missingStore();
  }
  await deleteStoreAiKey(db, store.id);
  return json({ aiKey: null }, 200);
}

export async function testAiKeyApi(
  db: Database,
  store: CurrentStore | null,
  overrideModel?: Parameters<typeof testStoreAiKey>[2],
) {
  if (!store) {
    return missingStore();
  }
  const result = await testStoreAiKey(db, store.id, overrideModel);
  return json(result, result.ok ? 200 : 400);
}

export function csvTemplateApi(
  store: CurrentStore | null,
  kind: string,
) {
  if (!store) {
    return missingStore();
  }
  const csv =
    kind === "products"
      ? productTemplateCsv()
      : kind === "orders"
        ? orderTemplateCsv()
        : null;
  if (!csv) {
    return missingStore();
  }
  return json({ csv, kind }, 200);
}

export async function csvExportApi(
  db: Database,
  store: CurrentStore | null,
  kind: string,
) {
  if (!store) {
    return missingStore();
  }
  const csv =
    kind === "products"
      ? await exportProductCsv(db, store.id, store.currency)
      : kind === "orders"
        ? await exportOrderCsv(db, store.id, store.currency)
        : null;
  if (!csv) {
    return missingStore();
  }
  return json({ csv, kind }, 200);
}

export function csvPreviewApi(
  store: CurrentStore | null,
  kind: string,
  text: string,
  bytes: number,
) {
  if (!store) {
    return missingStore();
  }
  try {
    const preview =
      kind === "orders"
        ? previewOrderCsv(text, bytes, store.currency)
        : kind === "products"
          ? previewProductCsv(text, bytes, store.currency)
          : null;
    if (!preview) {
      throw new CsvError("Choose products or orders.");
    }
    return json(
      {
        kind,
        rowCount: preview.rows.length,
        errors: preview.errors,
        rows: preview.rows.slice(0, 20),
      },
      200,
    );
  } catch (error) {
    return json(
      {
        error: error instanceof Error ? error.message : "The CSV could not be read.",
      },
      400,
    );
  }
}

export async function csvImportApi(
  db: Database,
  store: CurrentStore | null,
  kind: string,
  text: string,
  bytes: number,
) {
  if (!store) {
    return missingStore();
  }
  try {
    if (kind === "products") {
      const preview = previewProductCsv(text, bytes, store.currency);
      return json(await importProductCsv(db, store.id, preview), 200);
    }
    if (kind === "orders") {
      const preview = previewOrderCsv(text, bytes, store.currency);
      return json(await importOrderCsv(db, store.id, preview), 200);
    }
    throw new CsvError("Choose products or orders.");
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : "The CSV could not be imported.",
      },
      400,
    );
  }
}
