import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContactAdminChat } from "@/components/public/ContactAdminChat";
import {
  loadStoredPublicChatThread,
  mergePublicChatMessages,
} from "@/lib/api/public-chat";
import { renderWithProviders } from "../../helpers/render";

const STORAGE_KEY = "warka_public_chat_thread_v1";

describe("S7 Public Contact Chat", () => {
  const prevMockChat = process.env.NEXT_PUBLIC_USE_MOCK_CHAT;
  let store: Record<string, string> = {};

  beforeEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCK_CHAT = "false";
    store = {};
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => (key in store ? store[key] : null),
        setItem: (key: string, val: string) => {
          store[key] = String(val);
        },
        removeItem: (key: string) => {
          delete store[key];
        },
        clear: () => {
          store = {};
        },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    store = {};
    if (prevMockChat === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_CHAT;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_CHAT = prevMockChat;
    }
  });

  it("handles invalid JSON in localStorage safely", () => {
    window.localStorage.setItem(STORAGE_KEY, "{not-valid-json");
    expect(loadStoredPublicChatThread()).toBeNull();
  });

  it("deduplicates overlapping messages by id", () => {
    const merged = mergePublicChatMessages(
      [
        {
          id: "m1",
          sender: "owner",
          text: "First",
          createdAt: "2026-12-23T10:00:00.000Z",
        },
      ],
      [
        {
          id: "m1",
          sender: "owner",
          text: "First",
          createdAt: "2026-12-23T10:00:00.000Z",
        },
        {
          id: "m2",
          sender: "admin",
          text: "Reply",
          createdAt: "2026-12-23T10:01:00.000Z",
        },
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged.map((m) => m.id)).toEqual(["m1", "m2"]);
  });

  it("creates a thread without sign-in, stores only threadId and token, and renders plain text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ threadId: "th-1", token: "tok-secret" }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            messages: [
              {
                id: "m1",
                sender: "owner",
                text: "<script>alert(1)</script> Hello!",
                createdAt: "2026-12-23T10:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithProviders(
      <ContactAdminChat
        initialBusinessName="Mida Mobile"
        initialOwnerName="Dawit"
      />,
    );

    expect(screen.getByLabelText(/business name/i)).toHaveValue("Mida Mobile");
    expect(screen.getByLabelText(/your name/i)).toHaveValue("Dawit");

    await user.type(screen.getByLabelText(/^email$/i), "dawit@mida.et");
    await user.type(
      screen.getByLabelText(/^message$/i),
      "  <script>alert(1)</script> Hello!  ",
    );
    await user.click(
      screen.getByRole("button", { name: /start conversation/i }),
    );

    expect(
      await screen.findByText("<script>alert(1)</script> Hello!"),
    ).toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) || "{}",
    ) as Record<string, unknown>;
    expect(stored).toEqual({ threadId: "th-1", token: "tok-secret" });
  });

  it("keeps typed draft and saved thread on 429 error, and clears thread on 404", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ threadId: "th-2", token: "tok-2" }),
    );

    const fetchMock = vi
      .fn()
      // Initial poll succeeds
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            messages: [
              {
                id: "m1",
                sender: "owner",
                text: "Initial message",
                createdAt: "2026-12-23T10:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // Send fails with 429
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "RATE_LIMITED", message: "Too many requests" },
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        ),
      )
      // Next send fails with 404
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "NOT_FOUND", message: "Chat thread not found" },
          }),
          { status: 404, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithProviders(<ContactAdminChat />);

    expect(await screen.findByText("Initial message")).toBeInTheDocument();

    const input = screen.getByLabelText(/message system admin/i);
    await user.type(input, "Keep this draft");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    expect(await screen.findByText(/too many requests/i)).toBeInTheDocument();
    expect(input).toHaveValue("Keep this draft");
    expect(loadStoredPublicChatThread()).toEqual({
      threadId: "th-2",
      token: "tok-2",
    });

    await user.click(screen.getByRole("button", { name: /^send$/i }));
    await waitFor(() => {
      expect(loadStoredPublicChatThread()).toBeNull();
    });
    expect(
      await screen.findByText(/previous conversation is no longer available/i),
    ).toBeInTheDocument();
  });

  it("clears stored thread on confirmed New conversation", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ threadId: "th-3", token: "tok-3" }),
    );
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ messages: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithProviders(<ContactAdminChat />);

    const newBtn = await screen.findByRole("button", {
      name: /new conversation/i,
    });
    await user.click(newBtn);

    expect(
      screen.getByText(/old messages will no longer be visible on this browser/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /start new conversation/i }),
    );

    expect(loadStoredPublicChatThread()).toBeNull();
    expect(screen.getByLabelText(/business name/i)).toBeInTheDocument();
  });
});
