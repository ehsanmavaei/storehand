import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { testAiKeyApi } from "@/server/settings/api";

export async function POST(request: Request) {
  const result = await testAiKeyApi(
    getDb(),
    await resolveStoreFromRequest(request),
  );
  return NextResponse.json(result.body, { status: result.status });
}
