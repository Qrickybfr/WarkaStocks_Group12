export interface AdminChatMessage {
  id: string;
  sender: "owner" | "admin";
  text: string;
  createdAt: string;
}

export interface AdminChatThread {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  messages: AdminChatMessage[];
}

const STORAGE_KEY = "warka-temp:admin-chat-threads";
const LEGACY_LOCAL_STORAGE_KEY = "warka_admin_chat_threads_v1";

const INITIAL_THREADS: AdminChatThread[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedSnapshot: AdminChatThread[] = INITIAL_THREADS;

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function getServerChatThreadsSnapshot(): AdminChatThread[] {
  return INITIAL_THREADS;
}

export function subscribeChatThreads(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadChatThreads(): AdminChatThread[] {
  if (typeof window === "undefined") return INITIAL_THREADS;
  try {
    try {
      window.localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
    } catch {
      // ignore legacy cleanup errors
    }
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_THREADS));
      cachedRaw = JSON.stringify(INITIAL_THREADS);
      cachedSnapshot = INITIAL_THREADS;
      return cachedSnapshot;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = JSON.parse(raw) as AdminChatThread[];
    }
    return cachedSnapshot;
  } catch {
    return INITIAL_THREADS;
  }
}

function saveChatThreads(threads: AdminChatThread[]) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(threads);
    window.sessionStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = threads;
  } catch {
    // ignore storage errors
  }
  notify();
}

export function appendOwnerMessage(input: {
  businessName: string;
  text: string;
}): void {
  const threads = loadChatThreads();
  const normalized = input.businessName.trim().toLowerCase();
  const now = new Date().toISOString();
  const newMessage: AdminChatMessage = {
    id: crypto.randomUUID(),
    sender: "owner",
    text: input.text.trim(),
    createdAt: now,
  };

  const existing = threads.find(
    (t) => t.businessName.trim().toLowerCase() === normalized,
  );

  if (existing) {
    saveChatThreads(
      threads.map((t) =>
        t.id === existing.id
          ? { ...t, messages: [...t.messages, newMessage] }
          : t,
      ),
    );
    return;
  }

  const created: AdminChatThread = {
    id: `thread-${Date.now()}`,
    businessName: input.businessName.trim() || "Approved Business",
    ownerName: "Business Owner",
    ownerEmail: "",
    messages: [newMessage],
  };

  saveChatThreads([created, ...threads]);
}

export function appendAdminReply(threadId: string, text: string): void {
  const threads = loadChatThreads();
  const newMessage: AdminChatMessage = {
    id: crypto.randomUUID(),
    sender: "admin",
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };

  saveChatThreads(
    threads.map((t) =>
      t.id === threadId ? { ...t, messages: [...t.messages, newMessage] } : t,
    ),
  );
}

