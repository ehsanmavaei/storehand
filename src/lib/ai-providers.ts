export const AI_PROVIDERS = ["gemini", "openai", "anthropic"] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const PROVIDER_MODELS: Record<AiProviderId, readonly string[]> = {
  gemini: ["gemini-3.8-flash", "gemini-4-neon", "gemini-3.7-flash"],
  openai: ["gpt-5.6", "gpt-5.6-luna", "gpt-5.4"],
  anthropic: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-sonnet-4-5"],
};

export const PROVIDER_LABELS: Record<AiProviderId, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

export function isAllowedProvider(value: string): value is AiProviderId {
  return (AI_PROVIDERS as readonly string[]).includes(value);
}

export function isAllowedModel(provider: AiProviderId, model: string): boolean {
  return PROVIDER_MODELS[provider].includes(model);
}
