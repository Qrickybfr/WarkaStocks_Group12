"use client";

import { Send, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  sender: "user" | "admin";
  text: string;
  time: string;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ContactAdminChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "admin",
      text: "Hello! You are connected to Warka Stocks System Admin support. How can we help you today?",
      time: "Now",
    },
  ]);
  const [senderEmail, setSenderEmail] = useState("");
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: "user",
      text,
      time: formatTimeNow(),
    };

    const replyMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: "admin",
      text: senderEmail.trim()
        ? `Thank you! Your message has been logged for our System Admin team. We will also follow up at ${senderEmail.trim()}.`
        : "Thank you! Your message has been received by our System Admin team. Please include your email above if you would like a direct follow-up.",
      time: formatTimeNow(),
    };

    setMessages((prev) => [...prev, userMsg, replyMsg]);
    setDraft("");
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-6 pb-16 lg:px-10">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/50 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-foreground">
                Direct Chat with System Admin
              </h2>
              <p className="text-xs text-muted-foreground">
                Ask about business approvals, account access, or platform help
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
            <span className="size-2 rounded-full bg-success" />
            <span>Support Online</span>
          </span>
        </div>

        <div className="border-b border-border bg-background/60 px-5 py-3 sm:px-6">
          <Input
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            placeholder="Your email (optional, for follow-up)"
            aria-label="Your email for follow-up"
            className="max-w-sm bg-card"
          />
        </div>

        <div
          ref={listRef}
          className="h-80 space-y-3 overflow-y-auto bg-background/40 p-5 sm:p-6"
          aria-live="polite"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col",
                msg.sender === "user" ? "items-end" : "items-start",
              )}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[75%]",
                  msg.sender === "user"
                    ? "rounded-br-sm bg-primary text-primary-foreground"
                    : "rounded-bl-sm border border-border bg-card text-foreground shadow-xs",
                )}
              >
                <p>{msg.text}</p>
              </div>
              <span className="mt-1 px-1 text-[11px] text-muted-foreground">
                {msg.sender === "user" ? "You" : "System Admin"} · {msg.time}
              </span>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-border bg-card p-4 sm:px-6"
        >
          <Input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message to System Admin..."
            aria-label="Message to System Admin"
            className="flex-1"
          />
          <Button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-full px-5"
          >
            <Send className="size-4" aria-hidden="true" />
            <span>Send</span>
          </Button>
        </form>
      </div>
    </section>
  );
}

