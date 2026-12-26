import { generateText, type LanguageModel } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { aiKeys } from "@/server/db/schema";
import { decryptApiKey, encryptApiKey, redactSecret } from "@/server/crypto/keys";
import {
  aiProviderSchema,
  createOwnModel,
  isAllowedModel,
  PROVIDER_LABELS,
  type AiProviderId,
} from "./own-providers";

export const saveAiKeyInputSchema = z.object({
  provider: aiProviderSchema,
  model: z.string().trim().min(1).max(80),
  apiKey: z.string().trim().min(8).max(300),
});

export type PublicAiKey = {
  provider: AiProviderId;
  providerName: string;
  model: string;
  lastFour: string;
};

export async function getPublicAiKey(
  db: Database,
  storeId: string,
): Promise<PublicAiKey | null> {
  const [row] = await db
    .select({
      provider: aiKeys.provider,
      model: aiKeys.model,
      lastFour: aiKeys.lastFour,
    })
    .from(aiKeys)
    .where(eq(aiKeys.storeId, storeId))
    .limit(1);

  if (!row || !aiProviderSchema.safeParse(row.provider).success) {
    return null;
  }

  const provider = row.provider as AiProviderId;
  return {
    provider,
    providerName: PROVIDER_LABELS[provider],
    model: row.model,
    lastFour: row.lastFour,
  };
}

export async function saveStoreAiKey(
  db: Database,
  storeId: string,
  rawInput: unknown,
): Promise<PublicAiKey> {
  const parsed = saveAiKeyInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error("Choose a listed provider and model, and enter a valid key.");
  }
  const input = parsed.data;
  if (!isAllowedModel(input.provider, input.model)) {
    throw new Error("Choose a model from the list for that provider.");
  }

  const encrypted = encryptApiKey(input.apiKey);
  await db
    .insert(aiKeys)
    .values({
      storeId,
      provider: input.provider,
      model: input.model,
      encryptedKey: encrypted.encryptedKey,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      lastFour: encrypted.lastFour,
    })
    .onConflictDoUpdate({
      target: aiKeys.storeId,
      set: {
        provider: input.provider,
        model: input.model,
        encryptedKey: encrypted.encryptedKey,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        lastFour: encrypted.lastFour,
        updatedAt: new Date(),
      },
    });

  return {
    provider: input.provider,
    providerName: PROVIDER_LABELS[input.provider],
    model: input.model,
    lastFour: encrypted.lastFour,
  };
}

export async function deleteStoreAiKey(db: Database, storeId: string): Promise<void> {
  await db.delete(aiKeys).where(eq(aiKeys.storeId, storeId));
}

async function loadDecryptedKey(db: Database, storeId: string) {
  const [row] = await db
    .select()
    .from(aiKeys)
    .where(eq(aiKeys.storeId, storeId))
    .limit(1);
  if (!row || !aiProviderSchema.safeParse(row.provider).success) {
    return null;
  }
  return {
    provider: row.provider as AiProviderId,
    model: row.model,
    apiKey: decryptApiKey(row),
  };
}

export async function createStoreLanguageModel(
  db: Database,
  storeId: string,
): Promise<{ model: LanguageModel; providerName: string; modelId: string } | null> {
  const stored = await loadDecryptedKey(db, storeId);
  if (!stored) {
    return null;
  }
  return {
    model: createOwnModel(stored),
    providerName: PROVIDER_LABELS[stored.provider],
    modelId: stored.model,
  };
}

export async function testStoreAiKey(
  db: Database,
  storeId: string,
  overrideModel?: LanguageModel,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const stored = await loadDecryptedKey(db, storeId);
  if (!stored) {
    return { ok: false, error: "Save an AI key before testing it." };
  }

  try {
    const model = overrideModel ?? createOwnModel(stored);
    await generateText({
      model,
      prompt: "Reply with the word OK.",
      maxOutputTokens: 16,
    });
    return { ok: true };
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    const safe = redactSecret(raw, stored.apiKey);
    if (safe.includes(stored.apiKey)) {
      return {
        ok: false,
        error:
          "The key could not be verified. Check the provider, model and key, then try again.",
      };
    }
    return {
      ok: false,
      error:
        "The key could not be verified. Check the provider, model and key, then try again.",
    };
  }
}
