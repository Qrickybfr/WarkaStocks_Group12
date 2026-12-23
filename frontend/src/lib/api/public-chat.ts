import { apiClient } from "./client";

export interface PublicChatMessage {
  id: string;
  sender: "owner" | "admin";
  text: string;
  createdAt: string;
}

export interface CreatePublicChatThreadInput {
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  text: string;
}

export interface StoredPublicChatRef {
  threadId: string;
  token: string;
}

const STORAGE_KEY = "warka_public_chat_thread_v1";
const THREAD_EVENT = "warka-public-chat-thread-change";

let cachedRaw: string | null = null;
let cachedRef: StoredPublicChatRef | null = null;

export function subscribePublicChatThread(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(THREAD_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(THREAD_EVENT, handler);
  };
}

export function getServerPublicChatThreadSnapshot(): StoredPublicChatRef | null {
  return null;
}

export function loadStoredPublicChatThread(): StoredPublicChatRef | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedRaw = null;
      cachedRef = null;
      return null;
    }
    if (raw === cachedRaw) return cachedRef;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as StoredPublicChatRef).threadId === "string" &&
      typeof (parsed as StoredPublicChatRef).token === "string" &&
      (parsed as StoredPublicChatRef).threadId.trim().length > 0 &&
      (parsed as StoredPublicChatRef).token.trim().length > 0
    ) {
      cachedRaw = raw;
      cachedRef = {
        threadId: (parsed as StoredPublicChatRef).threadId,
        token: (parsed as StoredPublicChatRef).token,
      };
      return cachedRef;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredPublicChatThread(
  ref: StoredPublicChatRef | null,
): void {
  if (typeof window === "undefined") return;
  try {
    if (!ref) {
      cachedRaw = null;
      cachedRef = null;
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      const serialized = JSON.stringify({
        threadId: ref.threadId,
        token: ref.token,
      });
      cachedRaw = serialized;
      cachedRef = { threadId: ref.threadId, token: ref.token };
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
    window.dispatchEvent(new Event(THREAD_EVENT));
  } catch {
    // Ignore storage unavailability
  }
}

export async function createPublicChatThread(
  input: CreatePublicChatThreadInput,
): Promise<StoredPublicChatRef> {
  return apiClient.post<StoredPublicChatRef>(
    "/public/chat/threads",
    {
      businessName: input.businessName.trim(),
      ownerName: input.ownerName.trim(),
      ownerEmail: input.ownerEmail.trim(),
      text: input.text.trim(),
    },
    { skipAuthRedirect: true, suppressErrorToast: true },
  );
}

export async function postPublicChatMessage(
  threadId: string,
  token: string,
  text: string,
): Promise<PublicChatMessage> {
  return apiClient.post<PublicChatMessage>(
    `/public/chat/threads/${encodeURIComponent(threadId)}/messages`,
    { text: text.trim() },
    {
      headers: { "X-Chat-Token": token },
      skipAuthRedirect: true,
      suppressErrorToast: true,
    },
  );
}

export async function pollPublicChatMessages(
  threadId: string,
  token: string,
  after?: string,
): Promise<{ messages: PublicChatMessage[] }> {
  const qs = after ? `?after=${encodeURIComponent(after)}` : "";
  return apiClient.get<{ messages: PublicChatMessage[] }>(
    `/public/chat/threads/${encodeURIComponent(threadId)}/messages${qs}`,
    {
      headers: { "X-Chat-Token": token },
      skipAuthRedirect: true,
      suppressErrorToast: true,
    },
  );
}

export function mergePublicChatMessages(
  existing: PublicChatMessage[],
  incoming: PublicChatMessage[],
): PublicChatMessage[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<string, PublicChatMessage>();
  for (const msg of existing) {
    byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff = a.createdAt.localeCompare(b.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}
