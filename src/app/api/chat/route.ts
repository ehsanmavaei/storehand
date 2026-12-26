import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  InvalidToolInputError,
  isStepCount,
  NoSuchToolError,
  streamText,
  toUIMessageStream,
  validateUIMessages,
  type UIMessage,
} from "ai";
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { assistantInstructions } from "@/server/ai/instructions";
import { todayInTimeZone } from "@/server/ai/dates";
import {
  getOrCreateConversation,
  historyForModel,
  lastUserText,
  loadConversationMessages,
  saveConversationMessages,
} from "@/server/ai/conversations";
import { ASSISTANT_LIMITS } from "@/server/ai/limits";
import { createE2eMockModel } from "@/server/ai/e2e-mock";
import { resolveAssistantAccess, resolveAssistantModel } from "@/server/ai/provider";
import { recordedExampleMessages, RECORDED_EXAMPLE_LABEL } from "@/server/ai/recorded-example";
import { createAssistantTools } from "@/server/ai/proposal-tools";
import { consumeDemoAiUsage, demoVisitorScope } from "@/server/ai/usage";
import { getDb } from "@/server/db/client";
import { resolveStoreFromRequest } from "@/server/db/request-store";
import { hashIpAddress, readVisitorIp } from "@/server/demo/crypto";

export const maxDuration = 60;

function jsonError(error: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

function readIncomingMessages(body: unknown): UIMessage[] {
  if (!body || typeof body !== "object") {
    return [];
  }
  const messages = (body as { messages?: unknown }).messages;
  return Array.isArray(messages) ? (messages as UIMessage[]) : [];
}

export async function POST(request: Request) {
  const env = getEnv();
  const db = getDb();
  const store = await resolveStoreFromRequest(request);

  if (!store) {
    return jsonError("Sign in or start the demo to use the assistant.", 401);
  }

  const access = await resolveAssistantAccess(db, store);
  if (access.kind === "needs-key") {
    return jsonError(
      "Add your own AI key before asking questions. StoreHand never uses the demo key for a real store.",
      403,
      { code: "needs-key" },
    );
  }

  const body = await request.json().catch(() => null);
  const incoming = readIncomingMessages(body);
  const userText = lastUserText(incoming.at(-1));

  if (!userText) {
    return jsonError("Type a question about the store, then send it.", 400);
  }
  if (userText.length > ASSISTANT_LIMITS.maxMessageChars) {
    return jsonError(
      `Keep the question under ${ASSISTANT_LIMITS.maxMessageChars} characters.`,
      400,
    );
  }

  if (store.isDemo) {
    const allowed = await consumeDemoAiUsage(db, {
      visitorScope: demoVisitorScope(
        hashIpAddress(readVisitorIp(request.headers), env.RATE_LIMIT_SECRET),
      ),
      visitorLimit: env.DEMO_VISITOR_DAILY_LIMIT,
      totalLimit: env.DEMO_TOTAL_DAILY_LIMIT,
    });

    if (!allowed) {
      return jsonError(
        "The daily demo assistant limit was reached. Products and orders still work.",
        429,
        {
          code: "demo-limit",
          recordedExample: {
            label: RECORDED_EXAMPLE_LABEL,
            messages: recordedExampleMessages,
          },
        },
      );
    }
  }

  const conversation = await getOrCreateConversation(db, store.id);
  const previous = await loadConversationMessages(db, store.id, conversation.id);
  const incomingId = incoming.at(-1)?.id;
  const userMessage: UIMessage = {
    id:
      incomingId && !previous.some((message) => message.id === incomingId)
        ? incomingId
        : crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text: userText }],
  };
  const history = historyForModel([...previous, userMessage]);
  const tools = createAssistantTools({
    db,
    store,
    conversationId: conversation.id,
  });

  let validated: UIMessage[];
  try {
    validated = await validateUIMessages({
      messages: history,
      tools,
    });
  } catch {
    validated = [userMessage];
  }

  await saveConversationMessages(db, store.id, conversation.id, [
    ...previous,
    userMessage,
  ]);

  const assistantModel =
    process.env.E2E_MOCK_AI === "1" && store.isDemo
      ? {
          kind: "demo" as const,
          model: createE2eMockModel(store.timezone),
          providerName: "Test model",
        }
      : await resolveAssistantModel(db, store);
  if (assistantModel.kind === "needs-key") {
    return jsonError(
      "Add your own AI key before asking questions. StoreHand never uses the demo key for a real store.",
      403,
      { code: "needs-key" },
    );
  }
  let invalidToolRetries = 0;

  const result = streamText({
    model: assistantModel.model,
    instructions: assistantInstructions({
      storeName: store.name,
      timezone: store.timezone,
      currency: store.currency,
      today: todayInTimeZone(new Date(), store.timezone),
    }),
    messages: await convertToModelMessages(validated),
    tools,
    stopWhen: isStepCount(ASSISTANT_LIMITS.maxSteps),
    maxOutputTokens: ASSISTANT_LIMITS.maxOutputTokens,
    maxRetries: 1,
    timeout: {
      totalMs: ASSISTANT_LIMITS.timeoutMs,
      toolMs: ASSISTANT_LIMITS.toolTimeoutMs,
    },
    abortSignal: request.signal,
    repairToolCall: async () => {
      invalidToolRetries += 1;
      return null;
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: [...previous, userMessage],
      onEnd: async ({ messages }) => {
        await saveConversationMessages(db, store.id, conversation.id, messages);
      },
      onError: (error) => {
        if (NoSuchToolError.isInstance(error)) {
          return "The assistant asked for a tool that is not available. Try the question again.";
        }
        if (InvalidToolInputError.isInstance(error) || invalidToolRetries > 0) {
          return "The assistant sent a tool request that could not be used. Try asking in a shorter way.";
        }
        return "The assistant could not finish that answer. Try again in a moment.";
      },
    }),
  });
}
