import { getAuth } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { DEMO_COOKIE_NAME } from "@/server/demo/crypto";
import { findDemoStoreByToken } from "@/server/services/demo";
import { getStoreForOwner } from "@/server/services/stores";
import type { CurrentStore } from "./current-store";

function readCookie(header: string | null, name: string): string | null {
  if (!header) {
    return null;
  }

  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }

  return null;
}

export async function resolveStoreFromRequest(
  request: Request,
): Promise<CurrentStore | null> {
  const db = getDb();
  const session = await getAuth().api.getSession({
    headers: request.headers,
  });

  if (session?.user.id) {
    return getStoreForOwner(db, session.user.id);
  }

  const demoToken = readCookie(request.headers.get("cookie"), DEMO_COOKIE_NAME);
  if (!demoToken) {
    return null;
  }

  return findDemoStoreByToken(db, demoToken);
}
