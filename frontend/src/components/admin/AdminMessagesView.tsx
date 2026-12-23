"use client";

import {
  AlertTriangle,
  MessageSquare,
  RotateCcw,
  Send,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  appendAdminReply,
  getServerChatThreadsSnapshot,
  loadChatThreads,
  subscribeChatThreads,
} from "@/lib/admin-chat-store";
import { getErrorMessage } from "@/lib/errors";
import { useMockArea } from "@/lib/api/flags";
import {
  useAdminChatThread,
  useAdminChatThreads,
  useSendAdminChatReply,
} from "@/lib/hooks/platform/use-admin";
import { cn } from "@/lib/utils";

const POLL_INTERVAL_MS = 15_000;

function formatDateTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function usePageVisibility(): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document === "undefined"
      ? true
      : document.visibilityState === "visible",
  );

  useEffect(() => {
    function handleVisibilityChange() {
      setVisible(document.visibilityState === "visible");
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return visible;
}

export function AdminMessagesView() {
  const isMockAdmin = useMockArea("ADMIN");
  const isTabVisible = usePageVisibility();
  const pollInterval = !isMockAdmin && isTabVisible ? POLL_INTERVAL_MS : false;

  const mockThreads = useSyncExternalStore(
    subscribeChatThreads,
    loadChatThreads,
    getServerChatThreadsSnapshot,
  );
  const threadsQuery = useAdminChatThreads(pollInterval);

  const [selectedId, setSelectedId] = useState<string>("");
  const [replyDraft, setReplyDraft] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);

  const threadSummaries = isMockAdmin
    ? mockThreads.map((t) => ({
        id: t.id,
        businessName: t.businessName,
        ownerName: t.ownerName,
        ownerEmail: t.ownerEmail,
        createdAt: t.messages[0]?.createdAt ?? "",
        lastMessageAt: t.messages[t.messages.length - 1]?.createdAt ?? "",
        lastMessage: t.messages[t.messages.length - 1] ?? null,
      }))
    : (threadsQuery.data ?? []);

  const activeThreadId =
    threadSummaries.find((t) => t.id === selectedId)?.id ??
    threadSummaries[0]?.id ??
    null;

  const detailQuery = useAdminChatThread(activeThreadId, pollInterval);
  const sendReply = useSendAdminChatReply();

  const activeMessages = isMockAdmin
    ? (mockThreads.find((t) => t.id === activeThreadId)?.messages ?? [])
    : (detailQuery.data?.messages ?? []);

  const activeSummary =
    threadSummaries.find((t) => t.id === activeThreadId) ?? null;

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThreadId || sendReply.isPending) return;
    const text = replyDraft.trim();
    if (!text) return;

    setSendError(null);
    if (isMockAdmin) {
      appendAdminReply(activeThreadId, text);
      setReplyDraft("");
      return;
    }

    try {
      await sendReply.mutateAsync({ id: activeThreadId, text });
      setReplyDraft("");
    } catch (err) {
      setSendError(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Messages
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Direct messages from pending and registered business owners.
        </p>
      </div>

      <div className="grid min-h-[520px] overflow-hidden rounded-2xl border border-border bg-card shadow-xs lg:grid-cols-[300px_1fr]">
        {/* Thread list */}
        <aside className="border-b border-border lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Conversations ({threadSummaries.length})
            </p>
            {!isMockAdmin && (
              <button
                type="button"
                onClick={() => {
                  void threadsQuery.refetch();
                  if (activeThreadId) void detailQuery.refetch();
                }}
                aria-label="Refresh conversations"
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
              </button>
            )}
          </div>

          {!isMockAdmin && threadsQuery.isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-14 animate-pulse rounded-lg bg-muted/50"
                />
              ))}
            </div>
          ) : !isMockAdmin && threadsQuery.isError ? (
            <div className="p-6 text-center">
              <AlertTriangle className="mx-auto size-6 text-danger" />
              <p className="mt-2 text-xs font-semibold text-foreground">
                Failed to load conversations
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {getErrorMessage(threadsQuery.error)}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void threadsQuery.refetch()}
                className="mt-3"
              >
                Retry
              </Button>
            </div>
          ) : threadSummaries.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              No support conversations yet.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {threadSummaries.map((thread) => {
                const selected = thread.id === activeThreadId;
                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(thread.id);
                        setSendError(null);
                      }}
                      className={cn(
                        "w-full cursor-pointer px-4 py-3.5 text-left transition-colors",
                        selected ? "bg-secondary/60" : "hover:bg-muted/50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {thread.businessName}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {thread.ownerName} · {thread.ownerEmail}
                      </p>
                      {thread.lastMessage && (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {thread.lastMessage.text}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Active conversation */}
        <section className="flex flex-col">
          {!activeSummary ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare
                className="size-8 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-foreground">
                No conversation selected
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Select a conversation on the left to read and reply.
              </p>
            </div>
          ) : (
            <>
              <div className="border-b border-border px-5 py-3.5">
                <p className="text-sm font-semibold text-foreground">
                  {activeSummary.businessName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {activeSummary.ownerName} ({activeSummary.ownerEmail})
                </p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-muted/20 p-5">
                {!isMockAdmin && detailQuery.isLoading ? (
                  <div className="space-y-3">
                    <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-muted/60" />
                    <div className="ml-auto h-12 w-1/2 animate-pulse rounded-2xl bg-muted/60" />
                  </div>
                ) : !isMockAdmin && detailQuery.isError ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <AlertTriangle className="size-6 text-danger" />
                    <p className="mt-2 text-xs font-semibold text-foreground">
                      Failed to load messages
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {getErrorMessage(detailQuery.error)}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void detailQuery.refetch()}
                      className="mt-3"
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  activeMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex flex-col",
                        msg.sender === "admin" ? "items-end" : "items-start",
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-2xs",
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
                          : activeSummary.businessName}{" "}
                        · {formatDateTime(msg.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {sendError && (
                <div
                  role="alert"
                  className="border-t border-danger/25 bg-danger-soft px-4 py-2 text-xs text-danger"
                >
                  {sendError}
                </div>
              )}

              <form
                onSubmit={handleSendReply}
                className="flex items-center gap-2 border-t border-border bg-card p-4"
              >
                <Input
                  type="text"
                  value={replyDraft}
                  maxLength={1000}
                  disabled={sendReply.isPending}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${activeSummary.businessName}...`}
                  aria-label="Reply to business owner"
                  className="flex-1"
                />
                <Button
                  type="submit"
                  disabled={!replyDraft.trim() || sendReply.isPending}
                  className="px-5"
                >
                  <Send className="size-4" aria-hidden="true" />
                  <span>{sendReply.isPending ? "Sending..." : "Send"}</span>
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
