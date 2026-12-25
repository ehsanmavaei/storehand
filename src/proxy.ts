import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAllowedMutatingRequest } from "@/lib/csrf";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { getOrder } from "@/server/services/orders";
import { getProduct } from "@/server/services/products";

async function missingStoreResource(request: NextRequest): Promise<boolean> {
  const productId = request.nextUrl.searchParams.get("product");
  const orderId = request.nextUrl.searchParams.get("order");
  const path = request.nextUrl.pathname;

  if (path === "/app/products" && productId) {
    const store = await resolveStoreFromRequest(request);
    if (!store) {
      return false;
    }
    const product = await getProduct(getDb(), store.id, productId);
    return product === null;
  }

  if (path === "/app/orders" && orderId) {
    const store = await resolveStoreFromRequest(request);
    if (!store) {
      return false;
    }
    const order = await getOrder(getDb(), store.id, orderId);
    return order === null;
  }

  return false;
}

export async function proxy(request: NextRequest) {
  const baseUrl = process.env.BETTER_AUTH_URL ?? request.nextUrl.origin;

  if (!isAllowedMutatingRequest(request.method, request.headers, baseUrl)) {
    return NextResponse.json(
      { error: "This request was blocked because it came from another site." },
      { status: 403 },
    );
  }

  if (request.method === "GET" && (await missingStoreResource(request))) {
    return NextResponse.rewrite(new URL("/resource-missing", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sample/).*)"],
};
