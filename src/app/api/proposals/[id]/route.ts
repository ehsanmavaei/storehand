import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { getProposalApi } from "@/server/proposals/api";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const store = await resolveStoreFromRequest(request);
  if (!store) {
    return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  }
  const { id } = await context.params;
  const result = await getProposalApi(getDb(), store, id);
  return NextResponse.json(result.body, { status: result.status });
}
