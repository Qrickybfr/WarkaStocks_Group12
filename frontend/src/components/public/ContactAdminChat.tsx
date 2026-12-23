"use client";

import { AlertTriangle, Plus, RotateCcw, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  appendOwnerMessage,
  getServerChatThreadsSnapshot,
  loadChatThreads,
  subscribeChatThreads,
} from "@/lib/admin-chat-store";
import { ApiError } from "@/lib/api/errors";
import { useMockArea } from "@/lib/api/flags";
import {
  createPublicChatThread,
  getServerPublicChatThreadSnapshot,
  loadStoredPublicChatThread,
  mergePublicChatMessages,
  pollPublicChatMessages,
  postPublicChatMessage,
  saveStoredPublicChatThread,
  subscribePublicChatThread,
  type PublicChatMessage,
  type StoredPublicChatRef,
} from "@/lib/api/public-chat";
import { getErrorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const POLL_INTERVAL_MS = 12_000;
const RATE_LIMIT_BACKOFF_MS = 60_000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emptySubscribe = () => () => {};

interface ContactAdminChatProps {
  initialBusinessName?: string | null;
  initialOwnerName?: string | null;
}

export function ContactAdminChat({
  initialBusinessName = "",
  initialOwnerName = "",
}: ContactAdminChatProps) {
  const isMockChat = useMockArea("CHAT");

  // Mock store state (used only when NEXT_PUBLIC_USE_MOCK_CHAT is not false)
  const mockThreads = useSyncExternalStore(
    subscribeChatThreads,
    loadChatThreads,
    getServerChatThreadsSnapshot,
  );

  // Real API state
  const initialized = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const storedThreadRef = useSyncExternalStore(
    subscribePublicChatThread,
    loadStoredPublicChatThread,
    getServerPublicChatThreadSnapshot,
  );
  const [mockThreadActive, setMockThreadActive] = useState(false);
  const threadRef = isMockChat ? null : storedThreadRef;
  const hasActiveThread = isMockChat
    ? mockThreadActive
    : Boolean(storedThreadRef);
  const [messages, setMessages] = useState<PublicChatMessage[]>([]);
  const [pollError, setPollError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);

  // Start form fields
  const [businessName, setBusinessName] = useState(
    initialBusinessName?.trim() || "",
  );
  const [ownerName, setOwnerName] = useState(initialOwnerName?.trim() || "");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [initialMessage, setInitialMessage] = useState("");
  const [startError, setStartError] = useState<string | null>(null);

  // Active thread reply draft
  const [draft, setDraft] = useState("");

  const listRef = useRef<HTMLDivElement>(null);
  const rateLimitUntilRef = useRef<number>(0);
  const lastMessageAtRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    lastMessageAtRef.current =
      messages.length > 0 ? messages[messages.length - 1]?.createdAt : undefined;
  }, [messages]);

  const handleThreadNotFound = useCallback(() => {
    saveStoredPublicChatThread(null);
    setMessages([]);
    setPollError(null);
    setSendError(null);
    setNotice(
      "Your previous conversation is no longer available. Start a new conversation below.",
    );
  }, []);

  const fetchLatestMessages = useCallback(
    async (ref: StoredPublicChatRef, incremental: boolean) => {
      if (Date.now() < rateLimitUntilRef.current) return;
      const after = incremental ? lastMessageAtRef.current : undefined;

      try {
        const res = await pollPublicChatMessages(ref.threadId, ref.token, after);
        setPollError(null);
        if (res.messages.length > 0) {
          setMessages((prev) => mergePublicChatMessages(prev, res.messages));
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          handleThreadNotFound();
          return;
        }
        if (err instanceof ApiError && err.status === 429) {
          rateLimitUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
        }
        setPollError(getErrorMessage(err));
      } finally {
        setIsPolling(false);
      }
    },
    [handleThreadNotFound],
  );

  // Initial load + polling when thread is active and tab is visible
  useEffect(() => {
    if (isMockChat || !initialized || !storedThreadRef) return;
    const activeRef = storedThreadRef;

    const initialTimer = window.setTimeout(() => {
      void fetchLatestMessages(activeRef, false);
    }, 0);

    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() < rateLimitUntilRef.current) return;
      void fetchLatestMessages(activeRef, true);
    }, POLL_INTERVAL_MS);

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        if (Date.now() >= rateLimitUntilRef.current) {
          void fetchLatestMessages(activeRef, true);
        }
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isMockChat, initialized, storedThreadRef, fetchLatestMessages]);

  // Scroll to bottom when messages change
  const mockActiveThread = isMockChat
    ? mockThreads.find(
        (t) =>
          t.businessName.trim().toLowerCase() ===
          (businessName.trim() || "Approved Business").toLowerCase(),
      )
    : undefined;
  const displayedMessages = isMockChat
    ? (mockActiveThread?.messages ?? [])
    : messages;

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [displayedMessages.length]);

  async function handleStartThread(e: React.FormEvent) {
    e.preventDefault();
    if (isStarting) return;

    const trimmedBiz = businessName.trim();
    const trimmedName = ownerName.trim();
    const trimmedEmail = ownerEmail.trim().toLowerCase();
    const trimmedText = initialMessage.trim();

    if (!trimmedBiz || trimmedBiz.length > 120) {
      setStartError("Business name is required (max 120 characters).");
      return;
    }
    if (!trimmedName || trimmedName.length > 120) {
      setStartError("Your name is required (max 120 characters).");
      return;
    }
    if (
      !trimmedEmail ||
      trimmedEmail.length > 254 ||
      !EMAIL_REGEX.test(trimmedEmail)
    ) {
      setStartError("Please enter a valid email address (max 254 characters).");
      return;
    }
    if (!trimmedText || trimmedText.length > 1000) {
      setStartError("Message is required (max 1000 characters).");
      return;
    }

    setStartError(null);
    setNotice(null);

    if (isMockChat) {
      appendOwnerMessage({
        businessName: trimmedBiz,
        text: trimmedText,
      });
      setInitialMessage("");
      setMockThreadActive(true);
      return;
    }

    setIsStarting(true);
    try {
      const created = await createPublicChatThread({
        businessName: trimmedBiz,
        ownerName: trimmedName,
        ownerEmail: trimmedEmail,
        text: trimmedText,
      });
      saveStoredPublicChatThread(created);
      setInitialMessage("");
      setPollError(null);
      setSendError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        rateLimitUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
      }
      setStartError(getErrorMessage(err));
    } finally {
      setIsStarting(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (isSending) return;

    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed.length > 1000) {
      setSendError("Message must be at most 1000 characters.");
      return;
    }

    setSendError(null);

    if (isMockChat) {
      appendOwnerMessage({
        businessName: businessName.trim() || "Approved Business",
        text: trimmed,
      });
      setDraft("");
      return;
    }

    if (!threadRef) return;

    setIsSending(true);
    try {
      const createdMsg = await postPublicChatMessage(
        threadRef.threadId,
        threadRef.token,
        trimmed,
      );
      setMessages((prev) => mergePublicChatMessages(prev, [createdMsg]));
      setDraft("");
      void fetchLatestMessages(threadRef, true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        handleThreadNotFound();
        return;
      }
      if (err instanceof ApiError && err.status === 429) {
        rateLimitUntilRef.current = Date.now() + RATE_LIMIT_BACKOFF_MS;
      }
      setSendError(getErrorMessage(err));
    } finally {
      setIsSending(false);
    }
  }

  function handleConfirmNewConversation() {
    saveStoredPublicChatThread(null);
    setMockThreadActive(false);
    setMessages([]);
    setPollError(null);
    setSendError(null);
    setNotice(null);
    setConfirmNewOpen(false);
  }

  const hasActiveThreadRef = hasActiveThread;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-5">
        <div>
          <h2 className="font-serif text-xl font-bold text-foreground">
            Message System Admin
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Ask a question about Warka Stocks or your business application.
          </p>
        </div>

        {hasActiveThreadRef && (
          <div className="flex items-center gap-2">
            {!isMockChat && threadRef && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPolling}
                onClick={() => {
                  setIsPolling(true);
                  void fetchLatestMessages(threadRef, true);
                }}
                aria-label="Refresh messages"
              >
                <RotateCcw
                  className={cn("size-3.5", isPolling && "animate-spin")}
                />
                <span>Refresh</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmNewOpen(true)}
            >
              <Plus className="size-3.5" />
              <span>New conversation</span>
            </Button>
          </div>
        )}
      </div>

      {!initialized ? (
        <div className="min-h-[320px] p-6">
          <div className="h-64 animate-pulse rounded-xl bg-muted/40" />
        </div>
      ) : !hasActiveThreadRef ? (
        <form onSubmit={handleStartThread} className="space-y-4 p-6">
          {notice && (
            <div
              role="status"
              className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs text-warning"
            >
              {notice}
            </div>
          )}

          {startError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-xs text-danger"
            >
              <AlertTriangle className="size-4 shrink-0" />
              <span>{startError}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="contact-business-name"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Business Name
              </label>
              <Input
                id="contact-business-name"
                type="text"
                required
                maxLength={120}
                disabled={isStarting}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Selam Retail PLC"
              />
            </div>

            <div>
              <label
                htmlFor="contact-owner-name"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Your Name
              </label>
              <Input
                id="contact-owner-name"
                type="text"
                required
                maxLength={120}
                disabled={isStarting}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Abebe Kebede"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-owner-email"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Email
            </label>
            <Input
              id="contact-owner-email"
              type="email"
              required
              maxLength={254}
              disabled={isStarting}
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="you@business.com"
            />
          </div>

          <div>
            <label
              htmlFor="contact-initial-message"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Message
            </label>
            <textarea
              id="contact-initial-message"
              required
              rows={4}
              maxLength={1000}
              disabled={isStarting}
              value={initialMessage}
              onChange={(e) => setInitialMessage(e.target.value)}
              placeholder="Write your question for the System Admin..."
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={isStarting}
              className="min-h-11 px-6"
            >
              <Send className="size-4" aria-hidden="true" />
              <span>{isStarting ? "Starting..." : "Start conversation"}</span>
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div
            ref={listRef}
            className="min-h-[280px] max-h-[380px] flex-1 space-y-4 overflow-y-auto bg-background/50 p-6"
            aria-live="polite"
          >
            {pollError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
              >
                <span>{pollError}</span>
              </div>
            )}

            {displayedMessages.length === 0 ? (
              <div className="flex h-full min-h-[220px] items-center justify-center text-center">
                <p className="max-w-xs text-sm text-muted-foreground">
                  {isPolling
                    ? "Loading conversation..."
                    : "No messages yet. Send a message below."}
                </p>
              </div>
            ) : (
              displayedMessages.map((msg) => (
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
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                  <span className="mt-1 px-1 text-[11px] text-muted-foreground">
                    {msg.sender === "owner" ? "You" : "System Admin"} ·{" "}
                    {formatDateTime(msg.createdAt)}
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
              value={draft}
              maxLength={1000}
              disabled={isSending}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message to System Admin..."
              aria-label="Message System Admin"
              className="flex-1"
            />
            <Button
              type="submit"
              disabled={!draft.trim() || isSending}
              className="min-h-11 px-5"
            >
              <Send className="size-4" aria-hidden="true" />
              <span>{isSending ? "Sending..." : "Send"}</span>
            </Button>
          </form>
        </>
      )}

      <Dialog
        open={confirmNewOpen}
        onOpenChange={setConfirmNewOpen}
        title="Start a new conversation?"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Starting a new conversation will clear your current chat session
            from this browser. Your old messages will no longer be visible on
            this browser.
          </p>
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmNewOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmNewConversation}
            >
              Start new conversation
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
