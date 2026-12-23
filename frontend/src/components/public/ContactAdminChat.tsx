"use client";

import { Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  appendOwnerMessage,
  getServerChatThreadsSnapshot,
  loadChatThreads,
  subscribeChatThreads,
} from "@/lib/admin-chat-store";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

interface ContactAdminChatProps {
  canSendMessages?: boolean;
  businessName?: string | null;
}

export function ContactAdminChat({
  canSendMessages = false,
  businessName = null,
}: ContactAdminChatProps) {
  const threads = useSyncExternalStore(
    subscribeChatThreads,
    loadChatThreads,
    getServerChatThreadsSnapshot,
  );
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const activeBusinessName = businessName?.trim() || "Approved Business";
  const activeThread = canSendMessages
    ? threads.find(
        (t) =>
          t.businessName.trim().toLowerCase() ===
          activeBusinessName.toLowerCase(),
      )
    : undefined;

  const messages = activeThread?.messages ?? [];

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!canSendMessages) return;
    const text = draft.trim();
    if (!text) return;

    appendOwnerMessage({
      businessName: activeBusinessName,
      text,
    });
    setDraft("");
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <div className="border-b border-border px-6 py-5">
        <h2 className="font-serif text-xl font-bold text-foreground">
          Message System Admin
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Direct correspondence for approved business owners.
        </p>
      </div>

      <div
        ref={listRef}
        className="flex-1 space-y-4 overflow-y-auto bg-background/50 p-6 min-h-[280px] max-h-[380px]"
        aria-live="polite"
      >
        {!canSendMessages ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Only signed-in, approved business owners can send direct messages
              to the System Admin.
            </p>
            <Link
              href="/select-role"
              className="mt-4 inline-flex min-h-11 items-center rounded-full border border-border bg-card px-5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary/60"
            >
              Sign in as Business Owner
            </Link>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[220px] items-center justify-center text-center">
            <p className="max-w-xs text-sm text-muted-foreground">
              No messages yet for{" "}
              <span className="font-medium text-foreground">
                {activeBusinessName}
              </span>
              . Write below to start a conversation.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col",
                msg.sender === "owner" ? "items-end" : "items-start",
              )}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed",
                  msg.sender === "owner"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground",
                )}
              >
                <p>{msg.text}</p>
              </div>
              <span className="mt-1 px-1 text-[11px] text-muted-foreground">
                {msg.sender === "owner" ? activeBusinessName : "System Admin"} ·{" "}
                {formatDateTime(msg.createdAt)}
              </span>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-border bg-card p-4"
      >
        <Input
          type="text"
          value={draft}
          disabled={!canSendMessages}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            canSendMessages
              ? "Write a message..."
              : "Approved Business Owner sign-in required"
          }
          aria-label="Message to System Admin"
          className="flex-1"
        />
        <Button
          type="submit"
          disabled={!canSendMessages || !draft.trim()}
          className="rounded-full px-5"
        >
          <Send className="size-4" aria-hidden="true" />
          <span>Send</span>
        </Button>
      </form>
    </div>
  );
}
