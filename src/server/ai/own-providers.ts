import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { z } from "zod";
import {
  AI_PROVIDERS,
  isAllowedModel,
  type AiProviderId,
} from "@/lib/ai-providers";

export {
  AI_PROVIDERS,
  PROVIDER_LABELS,
  PROVIDER_MODELS,
  isAllowedModel,
  isAllowedProvider,
  type AiProviderId,
} from "@/lib/ai-providers";

export const aiProviderSchema = z.enum(AI_PROVIDERS);

export function createOwnModel(options: {
  provider: AiProviderId;
  model: string;
  apiKey: string;
}): LanguageModel {
  if (!isAllowedModel(options.provider, options.model)) {
    throw new Error("That model is not allowed for the chosen provider.");
  }

  if (options.provider === "openai") {
    const openai = createOpenAI({
      apiKey: options.apiKey,
      baseURL: "https://api.openai.com/v1",
    });
    return openai(options.model);
  }

  if (options.provider === "anthropic") {
    const anthropic = createAnthropic({
      apiKey: options.apiKey,
      baseURL: "https://api.anthropic.com/v1",
    });
    return anthropic(options.model);
  }

  const google = createGoogle({
    apiKey: options.apiKey,
  });
  return google(options.model);
}
