import { NextResponse } from "next/server";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { csvPreviewApi } from "@/server/settings/api";

export async function POST(request: Request) {
  const store = await resolveStoreFromRequest(request);
  const form = await request.formData().catch(() => null);
  const kind = String(form?.get("kind") ?? "");
  const file = form?.get("file");
  if (!(file instanceof File)) {
    const result = csvPreviewApi(store, kind, "", 0);
    if (!store) {
      return NextResponse.json(result.body, { status: result.status });
    }
    return NextResponse.json(
      { error: "Choose a CSV file to upload." },
      { status: 400 },
    );
  }
  const result = csvPreviewApi(store, kind, await file.text(), file.size);
  return NextResponse.json(result.body, { status: result.status });
}
