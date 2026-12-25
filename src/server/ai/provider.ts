import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { eq } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import type { Database } from "@/server/db/client";
import { aiKeys } from "@/server/db/schema";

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
  | { kind: "needs-key"; providerName: string }
> {
  if (store.isDemo) {
    return { kind: "demo", providerName: "Cloudflare Workers AI" };
  }

  await storeHasOwnAiKey(db, store.id);
  return {
    kind: "needs-key",
    providerName: "your chosen AI provider",
  };
}
