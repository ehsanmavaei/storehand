import { NextResponse } from "next/server";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { csvTemplateApi } from "@/server/settings/api";

export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string }> },
) {
  const { kind } = await context.params;
  const result = csvTemplateApi(await resolveStoreFromRequest(request), kind);
  if (result.status !== 200 || !("csv" in (result.body as object))) {
    return NextResponse.json(result.body, { status: result.status });
  }
  const csv = (result.body as { csv: string }).csv;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-template.csv"`,
    },
  });
}
