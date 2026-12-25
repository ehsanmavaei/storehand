export const ASSISTANT_LIMITS = {
  maxSteps: 6,
  maxToolRows: 50,
  maxMessageChars: 2000,
  maxHistoryMessages: 20,
  maxOutputTokens: 800,
  timeoutMs: 45_000,
  toolTimeoutMs: 10_000,
} as const;

export const TOOL_PROGRESS: Record<string, string> = {
  searchProducts: "Checking stock…",
  getProduct: "Checking stock…",
  getLowStock: "Checking stock…",
  getSalesSummary: "Checking sales…",
  getTopProducts: "Checking sales…",
  getSlowProducts: "Checking sales…",
  searchOrders: "Checking orders…",
  getRecentChanges: "Checking recent changes…",
};

export const EXAMPLE_QUESTIONS = [
  "Which products are almost sold out?",
  "What sold best in the last 30 days?",
  "Which products have few or no sales?",
  "What were sales in the last 7 days?",
] as const;
