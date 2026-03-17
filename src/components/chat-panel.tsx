"use client";

import { useRef, useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { X, Send, Bot, User, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const SUGGESTIONS = [
  "What were my total expenses this year?",
  "Show me my top 5 merchants",
  "What's my monthly burn rate?",
  "Compare this month vs last month",
];

const TOOL_LABELS: Record<string, string> = {
  getTransactionSummary: "Getting summary",
  searchTransactions: "Searching transactions",
  getCategoryBreakdown: "Analyzing categories",
  getTopMerchants: "Looking up merchants",
  getBurnRate: "Calculating burn rate",
  comparePeriods: "Comparing periods",
};

export function ChatPanel({ onClose }: { onClose: () => void }) {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isLoading = status === "streaming" || status === "submitted";

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;
    setInput("");
    sendMessage({ text });
  }

  function handleSuggestion(text: string) {
    setInput("");
    sendMessage({ text });
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex w-[400px] flex-col rounded-xl border border-border bg-background shadow-2xl max-sm:inset-x-2 max-sm:bottom-2 max-sm:w-auto"
      style={{ height: "min(600px, calc(100vh - 6rem))" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="size-4 text-primary" />
          <span className="text-sm font-semibold">Financial Assistant</span>
        </div>
        <Button variant="ghost" size="icon-xs" onClick={onClose}>
          <X className="size-3.5" />
        </Button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <div className="text-sm text-muted-foreground">
              Ask me anything about your finances
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => handleSuggestion(s)}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id}>
            {message.role === "user" ? (
              <div className="flex justify-end">
                <div className="flex items-start gap-2 max-w-[85%]">
                  <div className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
                    {message.parts.map((part, i) =>
                      part.type === "text" ? <span key={i}>{part.text}</span> : null
                    )}
                  </div>
                  <User className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                </div>
              </div>
            ) : (
              <div className="flex justify-start">
                <div className="flex items-start gap-2 max-w-[85%]">
                  <Bot className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="space-y-1">
                    {message.parts.map((part, i) => {
                      if (part.type === "text") {
                        return (
                          <div
                            key={i}
                            className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-wrap"
                          >
                            {part.text}
                          </div>
                        );
                      }
                      // Tool invocation parts have type like "tool-getTransactionSummary"
                      if (part.type.startsWith("tool-")) {
                        const toolName = part.type.replace("tool-", "");
                        const label = TOOL_LABELS[toolName] || "Working";
                        const state = "state" in part ? part.state : undefined;

                        if (state !== "output-available") {
                          return (
                            <div key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground py-1">
                              <Loader2 className="size-3 animate-spin" />
                              {label}...
                            </div>
                          );
                        }
                        return null;
                      }
                      return null;
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

        {isLoading && messages.length > 0 && messages[messages.length - 1]?.role === "user" && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" />
            Thinking...
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="mx-4 mb-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          Something went wrong. Please try again.
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t px-3 py-3">
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your finances..."
          disabled={isLoading}
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
        />
        <Button
          type="submit"
          size="icon-xs"
          variant="ghost"
          disabled={isLoading || !input.trim()}
        >
          <Send className="size-3.5" />
        </Button>
      </form>
    </div>
  );
}
