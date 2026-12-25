import { AssistantChat } from "@/components/assistant/assistant-chat";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";
import {
  getOrCreateConversation,
  loadConversationMessages,
} from "@/server/ai/conversations";
import { resolveAssistantAccess } from "@/server/ai/provider";

export default async function AssistantPage() {
  const store = await getCurrentStore();
  const db = getDb();
  const conversation = await getOrCreateConversation(db, store.id);
  const messages = await loadConversationMessages(db, store.id, conversation.id);
  const access = await resolveAssistantAccess(db, store);

  return (
    <AssistantChat
      initialMessages={messages}
      providerName={access.providerName}
      needsKey={access.kind === "needs-key"}
    />
  );
}
