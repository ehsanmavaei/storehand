import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { eq } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import type { Database } from "@/server/db/client";
import { aiKeys } from "@/server/db/schema";
import { createStoreLanguageModel, getPublicAiKey } from "./keys";

export function createDemoModel() {
  const env = getEnv();
  const provider = createOpenAICompatible({
    name: "cloudflare-workers-ai",
    apiKey: env.CLOUDFLARE_AI_TOKEN,
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1`,
    includeUsage: true,
  });

  return {
    model: provider(env.DEMO_AI_MODEL),
    modelId: env.DEMO_AI_MODEL,
    providerName: "Cloudflare Workers AI",
  };
}

export async function storeHasOwnAiKey(
  db: Database,
  storeId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: aiKeys.id })
    .from(aiKeys)
    .where(eq(aiKeys.storeId, storeId))
    .limit(1);

  return Boolean(row);
}

export async function resolveAssistantAccess(
  db: Database,
  store: { id: string; isDemo: boolean },
): Promise<
  | { kind: "demo"; providerName: string }
  | { kind: "own"; providerName: string }
  | { kind: "needs-key"; providerName: string }
> {
  if (store.isDemo) {
    return { kind: "demo", providerName: "Cloudflare Workers AI" };
  }

  const own = await getPublicAiKey(db, store.id);
  if (!own) {
    return {
      kind: "needs-key",
      providerName: "your chosen AI provider",
    };
  }

  return { kind: "own", providerName: own.providerName };
}

export async function resolveAssistantModel(
  db: Database,
  store: { id: string; isDemo: boolean },
): Promise<
  | { kind: "demo"; model: LanguageModel; providerName: string }
  | { kind: "own"; model: LanguageModel; providerName: string }
  | { kind: "needs-key"; providerName: string }
> {
  const access = await resolveAssistantAccess(db, store);
  if (access.kind === "needs-key") {
    return access;
  }
  if (access.kind === "demo") {
    const demo = createDemoModel();
    return { kind: "demo", model: demo.model, providerName: demo.providerName };
  }

  const own = await createStoreLanguageModel(db, store.id);
  if (!own) {
    return {
      kind: "needs-key",
      providerName: "your chosen AI provider",
    };
  }
  return { kind: "own", model: own.model, providerName: own.providerName };
}
