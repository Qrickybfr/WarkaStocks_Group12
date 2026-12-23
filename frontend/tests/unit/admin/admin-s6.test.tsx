import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminMessagesView } from "@/components/admin/AdminMessagesView";
import { PasswordResetRequestsPanel } from "@/components/admin/PasswordResetRequestsPanel";
import { SuperAdminDashboard } from "@/components/admin/SuperAdminDashboard";
import { AppShell } from "@/components/layout/AppShell";
import {
  fetchAllAdminBusinesses,
  fetchAllPasswordResetRequests,
} from "@/lib/api/admin";
import {
  extractTradeLicenseUrl,
  mapBusinessStatusToQueueStatus,
} from "@/lib/api/mappers/admin";
import { renderWithProviders } from "../../helpers/render";

describe("S6 Super Admin API & components", () => {
  const prevMockAdmin = process.env.NEXT_PUBLIC_USE_MOCK_ADMIN;
  const prevMockStock = process.env.NEXT_PUBLIC_USE_MOCK_STOCK;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCK_ADMIN = "false";
    process.env.NEXT_PUBLIC_USE_MOCK_STOCK = "false";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (prevMockAdmin === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_ADMIN;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_ADMIN = prevMockAdmin;
    }
    if (prevMockStock === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_STOCK;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_STOCK = prevMockStock;
    }
  });

  it("maps backend business statuses and trade license URLs", () => {
    expect(mapBusinessStatusToQueueStatus("PENDING")).toBe("AWAITING_REVIEW");
    expect(mapBusinessStatusToQueueStatus("ACTIVE")).toBe("APPROVED");
    expect(mapBusinessStatusToQueueStatus("SUSPENDED")).toBe("SUSPENDED");
    expect(mapBusinessStatusToQueueStatus("REJECTED")).toBe("REJECTED");

    expect(
      extractTradeLicenseUrl({ url: "https://example.com/license.pdf" }),
    ).toBe("https://example.com/license.pdf");
    expect(extractTradeLicenseUrl({ name: "license.pdf" })).toBe("license.pdf");
    expect(extractTradeLicenseUrl(null)).toBeNull();
  });

  it("fetches all pages for admin businesses and password resets", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "b1",
                name: "Biz 1",
                status: "PENDING",
                phone: null,
                address: null,
                createdAt: "2026-12-23T00:00:00.000Z",
                ownerName: "Owner One",
                ownerEmail: "o1@example.com",
                application: null,
              },
            ],
            page: 1,
            pageSize: 500,
            total: 2,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "b2",
                name: "Biz 2",
                status: "ACTIVE",
                phone: null,
                address: null,
                createdAt: "2026-12-23T00:00:00.000Z",
                ownerName: "Owner Two",
                ownerEmail: "o2@example.com",
                application: null,
              },
            ],
            page: 2,
            pageSize: 500,
            total: 2,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const businesses = await fetchAllAdminBusinesses();
    expect(businesses).toHaveLength(2);
    expect(businesses[0]?.status).toBe("AWAITING_REVIEW");
    expect(businesses[1]?.status).toBe("APPROVED");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fetches all pages for password resets", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              id: "r1",
              requestCode: "PR-001",
              businessName: "Warka",
              ownerName: "Abebe",
              ownerEmail: "abebe@warka.et",
              requestedAt: "2026-12-23T10:00:00.000Z",
              status: "PENDING",
              reviewedAt: null,
              expiresAt: null,
              completedAt: null,
              note: null,
            },
          ],
          page: 1,
          pageSize: 500,
          total: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const resets = await fetchAllPasswordResetRequests();
    expect(resets).toHaveLength(1);
    expect(resets[0]?.requestCode).toBe("PR-001");
  });

  it("approves password reset in one confirmed step and clears temp password on close", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "r1",
                requestCode: "PR-001",
                businessName: "Abay Mart",
                ownerName: "Kebede",
                ownerEmail: "kebede@abay.et",
                requestedAt: "2026-12-23T10:00:00.000Z",
                status: "PENDING",
                reviewedAt: null,
                expiresAt: null,
                completedAt: null,
                note: null,
              },
            ],
            page: 1,
            pageSize: 500,
            total: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            request: {
              id: "r1",
              requestCode: "PR-001",
              businessName: "Abay Mart",
              ownerName: "Kebede",
              ownerEmail: "kebede@abay.et",
              requestedAt: "2026-12-23T10:00:00.000Z",
              status: "APPROVED",
              reviewedAt: "2026-12-23T10:05:00.000Z",
              expiresAt: "2026-12-24T10:05:00.000Z",
              completedAt: null,
              note: null,
            },
            temporaryPassword: "OneTime#Temp2026",
            expiresAt: "2026-12-24T10:05:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "r1",
                requestCode: "PR-001",
                businessName: "Abay Mart",
                ownerName: "Kebede",
                ownerEmail: "kebede@abay.et",
                requestedAt: "2026-12-23T10:00:00.000Z",
                status: "APPROVED",
                reviewedAt: "2026-12-23T10:05:00.000Z",
                expiresAt: "2026-12-24T10:05:00.000Z",
                completedAt: null,
                note: null,
              },
            ],
            page: 1,
            pageSize: 500,
            total: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithProviders(<PasswordResetRequestsPanel />);

    expect(await screen.findByText("Abay Mart")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^review$/i }));
    await user.click(
      screen.getByRole("button", { name: /approve & generate temp password/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /confirm approve & generate/i }),
    );

    expect(await screen.findByText("OneTime#Temp2026")).toBeInTheDocument();
    expect(
      screen.getAllByText(/expires in 24 hours/i).length,
    ).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole("button", { name: /^close$/i }));
    await waitFor(() => {
      expect(screen.queryByText("OneTime#Temp2026")).not.toBeInTheDocument();
    });
  });

  it("renders admin chat threads and sends a reply via API", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "t1",
                businessName: "Selam Store",
                ownerName: "Mekdes",
                ownerEmail: "mekdes@selam.et",
                createdAt: "2026-12-23T08:00:00.000Z",
                lastMessageAt: "2026-12-23T08:05:00.000Z",
                lastMessage: {
                  id: "m1",
                  sender: "owner",
                  text: "Hello admin",
                  createdAt: "2026-12-23T08:05:00.000Z",
                },
              },
            ],
            page: 1,
            pageSize: 500,
            total: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "t1",
            businessName: "Selam Store",
            ownerName: "Mekdes",
            ownerEmail: "mekdes@selam.et",
            createdAt: "2026-12-23T08:00:00.000Z",
            lastMessageAt: "2026-12-23T08:05:00.000Z",
            messages: [
              {
                id: "m1",
                sender: "owner",
                text: "Hello admin",
                createdAt: "2026-12-23T08:05:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "m2",
            sender: "admin",
            text: "We are reviewing your application.",
            createdAt: "2026-12-23T08:06:00.000Z",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderWithProviders(<AdminMessagesView />);

    await waitFor(() => {
      expect(screen.getAllByText("Hello admin")).toHaveLength(2);
    });
    const input = screen.getByLabelText(/reply to business owner/i);
    await user.type(input, "We are reviewing your application.");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/admin/chat/threads/t1/messages"),
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("does not call /locations when rendering AppShell as SUPER_ADMIN", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          counts: {
            totalBusinesses: 4,
            pendingApplications: 1,
            approvedBusinesses: 2,
            suspendedBusinesses: 1,
          },
          applications: [],
          registrationsByDay: [{ date: "2026-12-23", count: 1 }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(
      <AppShell role="SUPER_ADMIN">
        <SuperAdminDashboard />
      </AppShell>,
    );

    expect(await screen.findByText("Total Businesses")).toBeInTheDocument();
    const calledUrls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(calledUrls.some((url) => url.includes("/locations"))).toBe(false);
    expect(calledUrls.some((url) => url.includes("/admin/dashboard"))).toBe(
      true,
    );
  });
});
