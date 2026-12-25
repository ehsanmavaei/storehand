import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { config } from "dotenv";
import { isStepCount, streamText, tool } from "ai";
import { z } from "zod";

config({ path: ".env.local" });

type RequiredAiEnv =
  | "CLOUDFLARE_ACCOUNT_ID"
  | "CLOUDFLARE_AI_TOKEN"
  | "DEMO_AI_MODEL";

function requireEnv(name: RequiredAiEnv): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Put it in .env.local. Do not paste secrets into chat.`,
    );
  }
  return value;
}

function redactSecrets(message: string): string {
  const secrets = [
    process.env.CLOUDFLARE_AI_TOKEN,
    process.env.CLOUDFLARE_ACCOUNT_ID,
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_DIRECT,
    process.env.BETTER_AUTH_SECRET,
    process.env.KEY_ENCRYPTION_SECRET,
    process.env.RATE_LIMIT_SECRET,
  ].filter((value): value is string => Boolean(value && value.length > 0));

  return secrets.reduce(
    (text, secret) => text.split(secret).join("[redacted]"),
    message,
  );
}

function createModel() {
  const accountId = requireEnv("CLOUDFLARE_ACCOUNT_ID");
  const apiKey = requireEnv("CLOUDFLARE_AI_TOKEN");
  const modelId = requireEnv("DEMO_AI_MODEL");

  const provider = createOpenAICompatible({
    name: "cloudflare-workers-ai",
    apiKey,
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,
    includeUsage: true,
  });

  return { model: provider(modelId), modelId };
}

async function checkStreaming(): Promise<void> {
  const { model, modelId } = createModel();
  let streamError: unknown;
  const result = streamText({
    model,
    prompt: "Reply with one short sentence that confirms you can stream text.",
    onError: ({ error }) => {
      streamError = error;
    },
  });

  let chunks = 0;
  let text = "";

  process.stdout.write(`Streaming from ${modelId}:\n`);

  for await (const part of result.textStream) {
    chunks += 1;
    text += part;
    process.stdout.write(part);
  }

  process.stdout.write("\n");

  if (streamError) {
    throw streamError instanceof Error
      ? streamError
      : new Error("Streaming check failed.");
  }

  if (chunks < 1 || text.trim().length === 0) {
    throw new Error("Streaming check failed: the model returned no text.");
  }

  console.log(`Streaming check passed with ${chunks} chunk(s).`);
}

const lookupSkuInput = z.object({
  productId: z.string().min(1),
});

async function checkToolCall(): Promise<void> {
  const { model, modelId } = createModel();
  let streamError: unknown;
  const result = streamText({
    model,
    instructions:
      "You must call the lookupSku tool. Do not invent a SKU. After the tool returns, reply with one short sentence.",
    prompt: "Look up the SKU for product id jacket-1.",
    tools: {
      lookupSku: tool({
        description: "Look up a product SKU by product id.",
        inputSchema: lookupSkuInput,
        execute: async ({ productId }) => ({
          productId,
          sku: "NL-JKT-001",
        }),
      }),
    },
    stopWhen: isStepCount(3),
    onError: ({ error }) => {
      streamError = error;
    },
  });

  for await (const part of result.textStream) {
    process.stdout.write(part);
  }

  process.stdout.write("\n");

  if (streamError) {
    throw streamError instanceof Error
      ? streamError
      : new Error("Tool call check failed.");
  }

  const toolCalls = await result.toolCalls;
  const match = toolCalls.find((call) => call.toolName === "lookupSku");

  if (!match) {
    throw new Error(
      `Tool call check failed: ${modelId} did not call lookupSku.`,
    );
  }

  const parsed = lookupSkuInput.safeParse(match.input);
  if (!parsed.success) {
    throw new Error("Tool call check failed: lookupSku input was invalid.");
  }

  console.log(
    `Tool call check passed: lookupSku(${JSON.stringify(parsed.data)}).`,
  );
}

async function main(): Promise<void> {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_AI_TOKEN) {
    throw new Error(
      "Missing Cloudflare credentials. Copy .env.example to .env.local and add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN. Do not paste secrets into chat.",
    );
  }

  console.log("Checking Cloudflare Workers AI streaming and tool calls...");
  await checkStreaming();
  await checkToolCall();
  console.log("AI model check finished successfully.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(redactSecrets(message));
  process.exitCode = 1;
});
