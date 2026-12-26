"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EXAMPLE_QUESTIONS, TOOL_PROGRESS } from "@/server/ai/limits";
import { ApprovalsPanel } from "./approvals-panel";
import { SafeMarkdown } from "./safe-markdown";
import { ToolResultView } from "./tool-results";

type RecordedExample = {
  label: string;
  messages: UIMessage[];
};

function friendlyChatError(message: string | undefined): string {
  if (!message) {
    return "The question could not be sent. Your text is still in the box.";
  }
  try {
    const parsed = JSON.parse(message) as { error?: string };
    if (parsed.error) {
      return parsed.error;
    }
  } catch {
    return message;
  }
  return message;
}

function progressFromMessages(messages: UIMessage[], status: string): string | null {
  if (status !== "submitted" && status !== "streaming") {
    return null;
  }

  const last = [...messages].reverse().find((message) => message.role === "assistant");
  const pendingTool = last?.parts.find(
    (part) =>
      part.type.startsWith("tool-") &&
      "state" in part &&
      part.state !== "output-available" &&
      part.state !== "output-error",
  );

  if (pendingTool && pendingTool.type.startsWith("tool-")) {
    const toolName = pendingTool.type.slice(5);
    return TOOL_PROGRESS[toolName] ?? "Checking the store…";
  }

  return status === "submitted" ? "Checking the store…" : "Writing the answer…";
}

function MessageList({ messages }: { messages: UIMessage[] }) {
  return (
    <div className="space-y-4">
      {messages.map((message, messageIndex) => (
        <article
          key={`${message.id}-${messageIndex}`}
          className={`rounded-[10px] border border-border p-4 ${
            message.role === "user" ? "bg-accent" : "bg-surface"
          }`}
        >
          <p className="mb-2 text-sm font-medium text-secondary-text">
            {message.role === "user" ? "You" : "Assistant"}
          </p>
          <div className="space-y-3">
            {message.parts.map((part, index) => {
              if (part.type === "text") {
                return <SafeMarkdown key={`${message.id}-${index}`} text={part.text} />;
              }
              if (part.type.startsWith("tool-") && "state" in part) {
                if (part.state === "output-available" && "output" in part) {
                  return (
                    <ToolResultView
                      key={`${message.id}-${index}`}
                      output={part.output}
                    />
                  );
                }
                if (part.state === "output-error") {
                  return (
                    <p key={`${message.id}-${index}`} className="text-sm text-danger">
                      That lookup failed. Try the question again.
                    </p>
                  );
                }
              }
              return null;
            })}
          </div>
        </article>
      ))}
    </div>
  );
}

export function AssistantChat({
  initialMessages,
  providerName,
  needsKey,
}: {
  initialMessages: UIMessage[];
  providerName: string;
  needsKey: boolean;
}) {
  const [input, setInput] = useState("");
  const [limitExample, setLimitExample] = useState<RecordedExample | null>(null);
  const pendingText = useRef("");
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        fetch: async (url, init) => {
          const response = await fetch(url, init);
          if (response.status === 429) {
            const data = (await response.clone().json().catch(() => null)) as {
              recordedExample?: RecordedExample;
              error?: string;
            } | null;
            if (data?.recordedExample) {
              setLimitExample(data.recordedExample);
            }
          }
          return response;
        },
      }),
    [],
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    messages: initialMessages,
    transport,
    onError: () => {
      if (pendingText.current) {
        setInput(pendingText.current);
      }
    },
    onFinish: () => {
      pendingText.current = "";
      window.dispatchEvent(new Event("storehand:proposals-changed"));
    },
  });

  useEffect(() => {
    if (error && pendingText.current) {
      setInput(pendingText.current);
    }
  }, [error]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) {
      return;
    }
    const update = () => {
      document.documentElement.style.setProperty(
        "--assistant-viewport",
        `${viewport.height}px`,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  const busy = status === "submitted" || status === "streaming";
  const progress = progressFromMessages(messages, status);
  const visibleMessages = limitExample?.messages ?? messages;

  async function submit(text: string) {
    const question = text.trim();
    if (!question || busy || needsKey) {
      return;
    }
    pendingText.current = question;
    setInput("");
    setLimitExample(null);
    try {
      await sendMessage({ text: question });
      pendingText.current = "";
    } catch {
      setInput(question);
    }
  }

  return (
    <div className="grid gap-4 pb-16 md:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section
        className="flex min-h-[22rem] flex-col rounded-[10px] border border-border bg-surface shadow-[var(--shadow-soft)]"
        style={{
          height: "calc(var(--assistant-viewport, 100dvh) - 16rem)",
        }}
      >
        <div className="border-b border-border px-4 py-3">
          <h1 className="text-xl font-semibold">Assistant</h1>
          <p className="mt-1 text-sm text-secondary-text">
            The assistant only prepares a preview. Nothing changes until you
            approve it.
          </p>
          <p className="mt-1 text-sm text-secondary-text">
            Questions and relevant store data are sent to {providerName}.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {needsKey ? (
            <div className="rounded-[10px] border border-border bg-muted p-4">
              <h2 className="text-base font-semibold">Add an AI key</h2>
              <p className="mt-2 text-sm text-secondary-text">
                This store needs its own AI key before the assistant can answer.
                StoreHand never uses the demo key for a real store. Add a key in
                Settings. Products and orders still work.
              </p>
              <Link
                href="/app/settings"
                className="mt-4 inline-flex h-11 min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                Open Settings
              </Link>
            </div>
          ) : null}

          {limitExample ? (
            <p className="mb-4 rounded-[10px] border border-border bg-muted p-3 text-sm">
              {limitExample.label}
            </p>
          ) : null}

          {visibleMessages.length === 0 && !needsKey ? (
            <div>
              <p className="text-base text-secondary-text">
                Ask about stock, sales or orders. Try one of these:
              </p>
              <div className="mt-4 grid gap-2">
                {EXAMPLE_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    className="min-h-11 rounded-[10px] border border-border px-3 py-2 text-left text-base hover:bg-muted"
                    onClick={() => submit(question)}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <MessageList messages={visibleMessages} />
          )}

          {progress ? (
            <p className="mt-4 text-sm text-secondary-text" aria-live="polite">
              {progress}
            </p>
          ) : null}

          {error && !limitExample ? (
            <p className="mt-4 text-sm text-danger">
              {friendlyChatError(error.message)}
            </p>
          ) : null}
        </div>

        <form
          className="sticky bottom-0 border-t border-border bg-surface p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(input);
          }}
        >
          <label className="sr-only" htmlFor="assistant-input">
            Ask the assistant
          </label>
          <textarea
            id="assistant-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={2}
            maxLength={2000}
            disabled={needsKey}
            placeholder="Ask about stock, sales or an order"
            className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 py-2 text-base"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="submit"
              className="h-11 min-h-11 px-4"
              disabled={needsKey || busy || input.trim().length === 0}
            >
              Send
            </Button>
            {busy ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 min-h-11 px-4"
                onClick={() => stop()}
              >
                Stop
              </Button>
            ) : null}
          </div>
        </form>
      </section>
      <div className="lg:sticky lg:top-6">
        <ApprovalsPanel />
      </div>
    </div>
  );
}
