import { randomUUID } from "node:crypto";
import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import {
  demoLimits,
  discounts,
  orderItems,
  orders,
  products,
  stores,
  variants,
} from "@/server/db/schema";
import {
  DEMO_CLEANUP_BATCH,
  DEMO_CREATION_DAILY_LIMIT,
  DEMO_TTL_MS,
  createDemoToken,
  hashDemoToken,
  hashIpAddress,
  utcDay,
} from "@/server/demo/crypto";
import { getTemplateStore } from "@/server/services/stores";

export class DemoLimitError extends Error {
  constructor() {
    super("This visitor has started too many demo stores today. Try again tomorrow.");
    this.name = "DemoLimitError";
  }
}

export class DemoUnavailableError extends Error {
  constructor() {
    super("The sample store is not loaded. Run pnpm db:seed, then try the demo again.");
    this.name = "DemoUnavailableError";
  }
}

export async function findDemoStoreByToken(
  db: Database,
  token: string,
  now = new Date(),
) {
  const tokenHash = hashDemoToken(token);
  const [store] = await db
    .select()
    .from(stores)
    .where(and(eq(stores.demoTokenHash, tokenHash), eq(stores.isDemo, true)))
    .limit(1);

  if (!store || !store.expiresAt || store.expiresAt <= now) {
    return null;
  }

  return store;
}

export async function cleanupExpiredDemos(
  db: Database,
  now = new Date(),
  batchSize = DEMO_CLEANUP_BATCH,
): Promise<number> {
  const expired = await db
    .select({ id: stores.id })
    .from(stores)
    .where(
      and(
        eq(stores.isDemo, true),
        isNotNull(stores.expiresAt),
        lt(stores.expiresAt, now),
      ),
    )
    .limit(batchSize);

  if (expired.length === 0) {
    return 0;
  }

  for (const store of expired) {
    await db.delete(stores).where(eq(stores.id, store.id));
  }

  return expired.length;
}

async function takeDemoCreationSlot(
  db: Database,
  ipHash: string,
  now: Date,
): Promise<void> {
  const day = utcDay(now);
  const [row] = await db
    .insert(demoLimits)
    .values({ ipHash, day, count: 1 })
    .onConflictDoUpdate({
      target: [demoLimits.ipHash, demoLimits.day],
      set: {
        count: sql`${demoLimits.count} + 1`,
        updatedAt: now,
      },
    })
    .returning({ count: demoLimits.count });

  const limit =
    process.env.E2E_MOCK_AI === "1" ? 500 : DEMO_CREATION_DAILY_LIMIT;
  if (!row || row.count > limit) {
    throw new DemoLimitError();
  }
}

async function cloneTemplateStore(
  db: Database,
  tokenHash: string,
  expiresAt: Date,
) {
  const template = await getTemplateStore(db);
  if (!template) {
    throw new DemoUnavailableError();
  }

  return db.transaction(async (tx) => {
    const [store] = await tx
      .insert(stores)
      .values({
        name: template.name,
        currency: template.currency,
        timezone: template.timezone,
        lowStockLimit: template.lowStockLimit,
        isDemo: true,
        demoTokenHash: tokenHash,
        expiresAt,
      })
      .returning();

    if (!store) {
      throw new Error("Could not create the demo store.");
    }

    const templateProducts = await tx
      .select()
      .from(products)
      .where(eq(products.storeId, template.id));
    const productIds = new Map(
      templateProducts.map((product) => [product.id, randomUUID()]),
    );

    if (templateProducts.length > 0) {
      await tx.insert(products).values(
        templateProducts.map((product) => ({
          id: productIds.get(product.id)!,
          storeId: store.id,
          name: product.name,
          description: product.description,
          category: product.category,
          status: product.status,
          imageUrl: product.imageUrl,
          imageSource: product.imageSource,
          version: product.version,
        })),
      );
    }

    const templateVariants = await tx
      .select()
      .from(variants)
      .where(eq(variants.storeId, template.id));
    const variantIds = new Map(
      templateVariants.map((variant) => [variant.id, randomUUID()]),
    );

    if (templateVariants.length > 0) {
      await tx.insert(variants).values(
        templateVariants.map((variant) => {
          const productId = productIds.get(variant.productId);
          const id = variantIds.get(variant.id);
          if (!productId || !id) {
            throw new Error("Could not match a demo variant to its product.");
          }

          return {
            id,
            storeId: store.id,
            productId,
            sku: variant.sku,
            title: variant.title,
            priceMinor: variant.priceMinor,
            stock: variant.stock,
            version: variant.version,
          };
        }),
      );
    }

    const templateDiscounts = await tx
      .select()
      .from(discounts)
      .where(eq(discounts.storeId, template.id));

    if (templateDiscounts.length > 0) {
      await tx.insert(discounts).values(
        templateDiscounts.map((discount) => {
          const productId = productIds.get(discount.productId);
          if (!productId) {
            throw new Error("Could not match a demo discount to its product.");
          }

          return {
            storeId: store.id,
            productId,
            percent: discount.percent,
            startsAt: discount.startsAt,
            endsAt: discount.endsAt,
            cancelledAt: discount.cancelledAt,
          };
        }),
      );
    }

    const templateOrders = await tx
      .select()
      .from(orders)
      .where(eq(orders.storeId, template.id));
    const orderIds = new Map(
      templateOrders.map((order) => [order.id, randomUUID()]),
    );

    if (templateOrders.length > 0) {
      await tx.insert(orders).values(
        templateOrders.map((order) => ({
          id: orderIds.get(order.id)!,
          storeId: store.id,
          number: order.number,
          customerName: order.customerName,
          status: order.status,
          totalMinor: order.totalMinor,
          placedAt: order.placedAt,
        })),
      );
    }

    const templateItems = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.storeId, template.id));

    if (templateItems.length > 0) {
      await tx.insert(orderItems).values(
        templateItems.map((item) => {
          const orderId = orderIds.get(item.orderId);
          const variantId = variantIds.get(item.variantId);
          if (!orderId || !variantId) {
            throw new Error("Could not match a demo order item.");
          }

          return {
            storeId: store.id,
            orderId,
            variantId,
            productName: item.productName,
            quantity: item.quantity,
            unitPriceMinor: item.unitPriceMinor,
          };
        }),
      );
    }

    return store;
  });
}

export async function startDemoStore(
  db: Database,
  options: {
    ip: string;
    rateLimitSecret: string;
    existingToken?: string | null;
    now?: Date;
  },
) {
  const now = options.now ?? new Date();
  await cleanupExpiredDemos(db, now);

  if (options.existingToken) {
    const existing = await findDemoStoreByToken(db, options.existingToken, now);
    if (existing) {
      return { store: existing, token: options.existingToken, reused: true };
    }
  }

  const ipHash = hashIpAddress(options.ip, options.rateLimitSecret);
  await takeDemoCreationSlot(db, ipHash, now);

  const token = createDemoToken();
  const store = await cloneTemplateStore(
    db,
    hashDemoToken(token),
    new Date(now.getTime() + DEMO_TTL_MS),
  );

  return { store, token, reused: false };
}
