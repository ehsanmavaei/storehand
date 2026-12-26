import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { csvImportApi } from "@/server/settings/api";

export async function POST(request: Request) {
  const store = await resolveStoreFromRequest(request);
  const form = await request.formData().catch(() => null);
  const kind = String(form?.get("kind") ?? "");
  const file = form?.get("file");
  if (!(file instanceof File)) {
    if (!store) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    return NextResponse.json(
      { error: "Choose a CSV file to upload." },
      { status: 400 },
    );
  }
  const result = await csvImportApi(
    getDb(),
    store,
    kind,
    await file.text(),
    file.size,
  );
  return NextResponse.json(result.body, { status: result.status });
}
