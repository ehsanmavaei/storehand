import { and, asc, desc, eq } from "drizzle-orm";
import type { UIMessage } from "ai";
import type { Database } from "@/server/db/client";
import { conversations, messages } from "@/server/db/schema";
import { ASSISTANT_LIMITS } from "./limits";

type StoredParts = {
  uiId: string;
  parts: UIMessage["parts"];
};

function isStoredParts(value: unknown): value is StoredParts {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as { uiId?: unknown; parts?: unknown };
  return typeof record.uiId === "string" && Array.isArray(record.parts);
}

export async function getOrCreateConversation(
  db: Database,
  storeId: string,
): Promise<{ id: string; title: string }> {
  const [existing] = await db
    .select({ id: conversations.id, title: conversations.title })
    .from(conversations)
    .where(eq(conversations.storeId, storeId))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(conversations)
    .values({ storeId, title: "Assistant" })
    .returning({ id: conversations.id, title: conversations.title });

  if (!created) {
    throw new Error("Could not create a conversation.");
  }

  return created;
}

export async function loadConversationMessages(
  db: Database,
  storeId: string,
  conversationId: string,
): Promise<UIMessage[]> {
  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(eq(conversations.id, conversationId), eq(conversations.storeId, storeId)),
    )
    .limit(1);

  if (!conversation) {
    return [];
  }

  const rows = await db
    .select()
    .from(messages)
    .where(
      and(eq(messages.storeId, storeId), eq(messages.conversationId, conversationId)),
    )
    .orderBy(asc(messages.createdAt));

  const seen = new Set<string>();
  return rows.flatMap((row, index) => {
    if (!isStoredParts(row.parts)) {
      return [];
    }
    if (row.role !== "user" && row.role !== "assistant" && row.role !== "system") {
      return [];
    }
    const baseId = row.parts.uiId || row.id;
    const id = seen.has(baseId) ? `${baseId}-${index}` : baseId;
    seen.add(id);
    return [
      {
        id,
        role: row.role,
        parts: row.parts.parts,
      } satisfies UIMessage,
    ];
  });
}

export async function saveConversationMessages(
  db: Database,
  storeId: string,
  conversationId: string,
  nextMessages: UIMessage[],
): Promise<void> {
  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(eq(conversations.id, conversationId), eq(conversations.storeId, storeId)),
    )
    .limit(1);

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  await db
    .delete(messages)
    .where(
      and(eq(messages.storeId, storeId), eq(messages.conversationId, conversationId)),
    );

  if (nextMessages.length > 0) {
    await db.insert(messages).values(
      nextMessages.map((message) => ({
        storeId,
        conversationId,
        role: message.role,
        parts: {
          uiId: message.id,
          parts: message.parts,
        },
      })),
    );
  }

  const firstUser = nextMessages.find((message) => message.role === "user");
  const titleText = firstUser?.parts.find((part) => part.type === "text");
  const title =
    titleText && titleText.type === "text"
      ? titleText.text.slice(0, 80)
      : "Assistant";

  await db
    .update(conversations)
    .set({ title, updatedAt: new Date() })
    .where(
      and(eq(conversations.id, conversationId), eq(conversations.storeId, storeId)),
    );
}

export function historyForModel(messagesForStore: UIMessage[]): UIMessage[] {
  if (messagesForStore.length <= ASSISTANT_LIMITS.maxHistoryMessages) {
    return messagesForStore;
  }
  return messagesForStore.slice(-ASSISTANT_LIMITS.maxHistoryMessages);
}

export function lastUserText(message: UIMessage | undefined): string {
  if (!message || message.role !== "user") {
    return "";
  }
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
}
