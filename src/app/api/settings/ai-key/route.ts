import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { deleteAiKeyApi, getSettingsApi, saveAiKeyApi } from "@/server/settings/api";

export async function GET(request: Request) {
  const result = await getSettingsApi(
    getDb(),
    await resolveStoreFromRequest(request),
  );
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await saveAiKeyApi(
    getDb(),
    await resolveStoreFromRequest(request),
    body,
  );
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(request: Request) {
  const result = await deleteAiKeyApi(
    getDb(),
    await resolveStoreFromRequest(request),
  );
  return NextResponse.json(result.body, { status: result.status });
}
