"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth/auth";
import { getDb } from "@/server/db/client";
import { createStoreForOwner, getStoreForOwner } from "@/server/services/stores";

export async function signOutAction() {
  await getAuth().api.signOut({
    headers: await headers(),
  });
  redirect("/");
}

export async function createStoreAction(formData: FormData) {
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (!session?.user.id) {
    redirect("/sign-in");
  }

  const existing = await getStoreForOwner(getDb(), session.user.id);
  if (!existing) {
    await createStoreForOwner(getDb(), session.user.id, {
      name: String(formData.get("name") ?? ""),
      currency: String(formData.get("currency") ?? "USD"),
      timezone: String(formData.get("timezone") ?? "America/New_York"),
    });
  }

  redirect("/app/products");
}
