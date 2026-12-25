/**
 * @vitest-environment node
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "@/server/auth/auth";
import { resolveCurrentStore } from "@/server/db/current-store";
import { seedNorthlineStore } from "@/server/db/seed";
import { demoLimits, products, stores } from "@/server/db/schema";
import {
  DEMO_CREATION_DAILY_LIMIT,
  hashDemoToken,
  hashIpAddress,
} from "@/server/demo/crypto";
import {
  cleanupExpiredDemos,
  findDemoStoreByToken,
  startDemoStore,
} from "@/server/services/demo";
import { getProduct, listProducts } from "@/server/services/products";
import {
  createStoreForOwner,
  getStoreForOwner,
} from "@/server/services/stores";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

const rateLimitSecret = "c".repeat(32);

describe("demo stores and accounts", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
    await seedNorthlineStore(db, new Date("2026-12-25T16:00:00.000Z"));
  }, 120000);

  afterAll(async () => {
    await closeTestDb();
  });

  it("gives two sessions separate demo stores and keeps their changes apart", async () => {
    const db = await getTestDb();
    const first = await startDemoStore(db, {
      ip: "203.0.113.10",
      rateLimitSecret,
    });
    const second = await startDemoStore(db, {
      ip: "203.0.113.11",
      rateLimitSecret,
    });

    expect(first.store.id).not.toBe(second.store.id);
    expect(first.token).not.toBe(second.token);
    expect(first.store.demoTokenHash).toBe(hashDemoToken(first.token));
    expect(first.store.demoTokenHash).not.toBe(first.token);

    const firstProducts = await listProducts(db, first.store.id, {
      page: 1,
      pageSize: 1,
    });
    const product = firstProducts.items[0];
    if (!product) {
      throw new Error("The demo store has no products.");
    }

    await db
      .update(products)
      .set({ name: "Changed only in the first demo" })
      .where(eq(products.id, product.id));

    const secondCopy = await getProduct(db, second.store.id, product.id);
    expect(secondCopy).toBeNull();

    const secondList = await listProducts(db, second.store.id, {
      query: "Changed only in the first demo",
    });
    expect(secondList.total).toBe(0);

    const firstAgain = await findDemoStoreByToken(db, first.token);
    const secondAgain = await findDemoStoreByToken(db, second.token);
    expect(firstAgain?.id).toBe(first.store.id);
    expect(secondAgain?.id).toBe(second.store.id);
  });

  it("cleans up a small batch of expired demo stores", async () => {
    const db = await getTestDb();
    const demo = await startDemoStore(db, {
      ip: "203.0.113.12",
      rateLimitSecret,
    });

    await db
      .update(stores)
      .set({ expiresAt: new Date("2026-12-24T16:00:00.000Z") })
      .where(eq(stores.id, demo.store.id));

    const removed = await cleanupExpiredDemos(
      db,
      new Date("2026-12-25T16:00:00.000Z"),
    );
    expect(removed).toBeGreaterThan(0);
    expect(await findDemoStoreByToken(db, demo.token)).toBeNull();

    const leftover = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.id, demo.store.id));
    expect(leftover).toEqual([]);
  });

  it("returns no store data when a session asks for another store's product", async () => {
    const db = await getTestDb();
    const first = await startDemoStore(db, {
      ip: "203.0.113.13",
      rateLimitSecret,
    });
    const second = await startDemoStore(db, {
      ip: "203.0.113.14",
      rateLimitSecret,
    });

    const otherProducts = await listProducts(db, second.store.id, {
      page: 1,
      pageSize: 1,
    });
    const otherProduct = otherProducts.items[0];
    if (!otherProduct) {
      throw new Error("The second demo store has no products.");
    }

    const resolved = await resolveCurrentStore(db, { demoToken: first.token });
    expect(resolved?.id).toBe(first.store.id);
    expect(await getProduct(db, resolved!.id, otherProduct.id)).toBeNull();
  });

  it("limits demo creation with a keyed IP hash and never stores the raw IP", async () => {
    const db = await getTestDb();
    const ip = "203.0.113.15";

    await startDemoStore(db, { ip, rateLimitSecret });
    await db
      .update(demoLimits)
      .set({ count: DEMO_CREATION_DAILY_LIMIT })
      .where(eq(demoLimits.ipHash, hashIpAddress(ip, rateLimitSecret)));

    await expect(
      startDemoStore(db, { ip, rateLimitSecret }),
    ).rejects.toThrow(/too many demo stores/i);

    const rows = await db.select().from(demoLimits);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ipHash).toBe(hashIpAddress(ip, rateLimitSecret));
    expect(JSON.stringify(rows)).not.toContain(ip);
  });

  it("signs up, signs in, signs out and creates a store for the account", async () => {
    const db = await getTestDb();
    const auth = createAuth(db);
    const email = "owner@example.com";
    const password = "correct-horse";

    const signedUp = await auth.api.signUpEmail({
      body: {
        name: "Store Owner",
        email,
        password,
      },
    });

    expect(signedUp.user.email).toBe(email);

    const store = await createStoreForOwner(db, signedUp.user.id, {
      name: "Owner store",
      currency: "USD",
      timezone: "America/New_York",
    });
    expect(store.ownerId).toBe(signedUp.user.id);
    expect(await getStoreForOwner(db, signedUp.user.id)).toMatchObject({
      id: store.id,
      name: "Owner store",
    });

    const signedIn = await auth.api.signInEmail({
      body: { email, password },
    });
    expect(signedIn.user.id).toBe(signedUp.user.id);

    const resolved = await resolveCurrentStore(db, {
      userId: signedIn.user.id,
    });
    expect(resolved?.id).toBe(store.id);

    const signInResponse = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });
    const cookie = signInResponse.headers.get("set-cookie");
    expect(cookie).toBeTruthy();

    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? "" }),
    });
    expect(session?.user.email).toBe(email);

    await auth.api.signOut({
      headers: new Headers({ cookie: cookie ?? "" }),
    });

    const afterSignOut = await auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? "" }),
    });
    expect(afterSignOut).toBeNull();
  });
});
