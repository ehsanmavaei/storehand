import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { createProductApi } from "@/server/services/create-product";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await createProductApi(
    getDb(),
    await resolveStoreFromRequest(request),
    body,
  );
  return NextResponse.json(result.body, { status: result.status });
}
