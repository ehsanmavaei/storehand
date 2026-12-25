import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { getDb, type Database } from "./client";
import { DEMO_COOKIE_NAME } from "@/server/demo/crypto";
import { findDemoStoreByToken } from "@/server/services/demo";
import { getStoreForOwner } from "@/server/services/stores";
import { stores } from "./schema";

export type CurrentStore = typeof stores.$inferSelect;

export async function resolveCurrentStore(
  db: Database,
  options: {
    userId?: string | null;
    demoToken?: string | null;
    now?: Date;
  },
): Promise<CurrentStore | null> {
  if (options.userId) {
    return getStoreForOwner(db, options.userId);
  }

  if (options.demoToken) {
    return findDemoStoreByToken(db, options.demoToken, options.now);
  }

  return null;
}

export async function getCurrentStore(): Promise<CurrentStore> {
  const db = getDb();
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (session?.user.id) {
    const store = await getStoreForOwner(db, session.user.id);
    if (!store) {
      redirect("/new-store");
    }
    return store;
  }

  const demoToken = (await cookies()).get(DEMO_COOKIE_NAME)?.value;
  if (demoToken) {
    await connection();
    const store = await findDemoStoreByToken(db, demoToken, new Date());
    if (store) {
      return store;
    }
  }

  redirect("/");
}
