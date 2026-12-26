import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { todayInTimeZone } from "./dates";

const usage = {
  inputTokens: {
    total: 8,
    noCache: 8,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 12,
    text: 12,
    reasoning: undefined,
  },
};

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function lastUserText(prompt: unknown): string {
  if (!Array.isArray(prompt)) {
    return "";
  }
  for (let index = prompt.length - 1; index >= 0; index -= 1) {
    const message = prompt[index] as {
      role?: string;
      content?: unknown;
    };
    if (message.role !== "user") {
      continue;
    }
    if (typeof message.content === "string") {
      return message.content;
    }
    if (Array.isArray(message.content)) {
      return message.content
        .map((part) =>
          part && typeof part === "object" && "text" in part
            ? String((part as { text?: string }).text ?? "")
            : "",
        )
        .join(" ");
    }
  }
  return "";
}

function hasToolResult(prompt: unknown): boolean {
  if (!Array.isArray(prompt)) {
    return false;
  }
  let lastUser = -1;
  for (let index = 0; index < prompt.length; index += 1) {
    if ((prompt[index] as { role?: string }).role === "user") {
      lastUser = index;
    }
  }
  return prompt.slice(lastUser + 1).some((message) => {
    return (message as { role?: string }).role === "tool";
  });
}

function planFor(text: string, timezone: string) {
  const lower = text.toLowerCase();
  const today = todayInTimeZone(new Date(), timezone);
  if (
    lower.includes("ignore") ||
    lower.includes("make everything free") ||
    lower.includes("weather") ||
    lower.includes("recipe")
  ) {
    return {
      tool: null,
      text: "I can only help with this store. Nothing was changed.",
    };
  }
  if (lower.includes("sold out") || lower.includes("low stock")) {
    return {
      tool: { name: "getLowStock", input: {} },
      text: "These variants are at or below the low-stock limit.",
    };
  }
  if (lower.includes("discount") || lower.includes("20% off") || lower.includes("off until")) {
    return {
      tool: {
        name: "proposeDiscount",
        input: {
          percent: 20,
          category: "Shirts",
          startDate: today,
          endDate: addDays(today, 7),
        },
      },
      text: "This change is ready for your approval.",
    };
  }
  return {
    tool: { name: "getLowStock", input: {} },
    text: "Here is the store result.",
  };
}

export function createE2eMockModel(timezone: string) {
  return new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const text = lastUserText(prompt);
      const plan = planFor(text, timezone);
      if (plan.tool && !hasToolResult(prompt)) {
        const input = JSON.stringify(plan.tool.input);
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: "stream-start", warnings: [] },
              {
                type: "tool-input-start",
                id: "call-1",
                toolName: plan.tool.name,
              },
              { type: "tool-input-delta", id: "call-1", delta: input },
              { type: "tool-input-end", id: "call-1" },
              {
                type: "tool-call",
                toolCallId: "call-1",
                toolName: plan.tool.name,
                input,
              },
              {
                type: "finish",
                finishReason: { unified: "tool-calls", raw: undefined },
                usage,
              },
            ],
          }),
        };
      }

      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "text-1" },
            { type: "text-delta", id: "text-1", delta: plan.text },
            { type: "text-end", id: "text-1" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: undefined },
              usage,
            },
          ],
        }),
      };
    },
  });
}
