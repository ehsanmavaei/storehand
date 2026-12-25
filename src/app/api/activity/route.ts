import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { listActivityApi } from "@/server/proposals/api";

export async function GET(request: Request) {
  const store = await resolveStoreFromRequest(request);
  if (!store) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const result = await listActivityApi(getDb(), store);
  return NextResponse.json(result.body, { status: result.status });
}
