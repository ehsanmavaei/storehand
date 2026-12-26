/**
 * @vitest-environment node
 */
import { generateText } from "ai";
import { describe, expect, it } from "vitest";
import { createOwnModel, type AiProviderId } from "@/server/ai/own-providers";

function liveKey(provider: AiProviderId): string | null {
  if (provider === "openai") {
    return process.env.OPENAI_API_KEY?.trim() || null;
  }
  if (provider === "anthropic") {
    return process.env.ANTHROPIC_API_KEY?.trim() || null;
  }
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    null
  );
}

const cases: Array<{ provider: AiProviderId; model: string }> = [
  { provider: "gemini", model: "gemini-3.8-flash" },
  { provider: "openai", model: "gpt-5.6" },
  { provider: "anthropic", model: "claude-haiku-5-5" },
];

describe("live own-key providers", () => {
  for (const entry of cases) {
    const key = liveKey(entry.provider);
    it.skipIf(!key)(
      `verifies a real ${entry.provider} key without printing it`,
      async () => {
        if (!key) {
          return;
        }
        const result = await generateText({
          model: createOwnModel({
            provider: entry.provider,
            model: entry.model,
            apiKey: key,
          }),
          prompt: "Reply with the word OK.",
          maxOutputTokens: 16,
        });
        expect(result.text.length).toBeGreaterThan(0);
        expect(result.text).not.toContain(key);
      },
    );
  }
});
