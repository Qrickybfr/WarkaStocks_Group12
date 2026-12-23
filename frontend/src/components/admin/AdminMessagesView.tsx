"use client";

import { MessageSquare, Send } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  appendAdminReply,
  getServerChatThreadsSnapshot,
  loadChatThreads,
  subscribeChatThreads,
} from "@/lib/admin-chat-store";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export function AdminMessagesView() {
  const threads = useSyncExternalStore(
    subscribeChatThreads,
    loadChatThreads,
    getServerChatThreadsSnapshot,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");

  const activeThread =
    threads.find((t) => t.id === selectedId) ?? threads[0] ?? null;

  function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread) return;
    const text = replyDraft.trim();
    if (!text) return;

    appendAdminReply(activeThread.id, text);
    setReplyDraft("");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Platform Administration"
        title="Business Messages"
        description="Direct messages from approved business owners."
      />

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.3fr] lg:items-start">
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border px-4 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Approved Business Owners ({threads.length})
            </h2>
          </div>

          {threads.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              No messages from approved business owners yet.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {threads.map((thread) => {
                const lastMessage =
                  thread.messages[thread.messages.length - 1];
                const isSelected = activeThread?.id === thread.id;

                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(thread.id)}
                      className={cn(
                        "flex min-h-11 w-full cursor-pointer flex-col gap-1 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected && "bg-secondary/60",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {thread.businessName}
                        </span>
                        {lastMessage && (
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {formatDateTime(lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      {thread.ownerName && (
                        <p className="text-xs text-muted-foreground">
                          {thread.ownerName}
                        </p>
                      )}
                      {lastMessage && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {lastMessage.sender === "admin" ? "You: " : ""}
                          {lastMessage.text}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <MessageSquare className="size-8" aria-hidden="true" />
              <p className="text-sm">
                Select a business owner from the list to view their messages.
              </p>
            </div>
          ) : (
            <>
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-base font-semibold text-foreground">
                  {activeThread.businessName}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeThread.ownerName}
                  {activeThread.ownerEmail
                    ? ` · ${activeThread.ownerEmail}`
                    : ""}
                </p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-background/40 p-5 max-h-[340px]">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex flex-col",
                      msg.sender === "admin" ? "items-end" : "items-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed",
                        msg.sender === "admin"
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-foreground",
                      )}
                    >
                      <p>{msg.text}</p>
                    </div>
                    <span className="mt-1 px-1 text-[11px] text-muted-foreground">
                      {msg.sender === "admin"
                        ? "System Admin"
                        : activeThread.businessName}{" "}
                      · {formatDateTime(msg.createdAt)}
                    </span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleSendReply}
                className="flex items-center gap-2 border-t border-border bg-card p-4"
              >
                <Input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${activeThread.businessName}...`}
                  aria-label="Reply to business owner"
                  className="flex-1"
                />
                <Button
                  type="submit"
                  disabled={!replyDraft.trim()}
                  className="px-5"
                >
                  <Send className="size-4" aria-hidden="true" />
                  <span>Send</span>
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

