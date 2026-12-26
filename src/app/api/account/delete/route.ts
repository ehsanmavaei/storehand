import { NextResponse } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { deleteOwnerAccount } from "@/server/services/account";

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({
    headers: request.headers,
  });
  if (!session?.user.id) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await deleteOwnerAccount(getDb(), session.user.id);
  await getAuth().api.signOut({ headers: request.headers });
  return NextResponse.json({ ok: true });
}
