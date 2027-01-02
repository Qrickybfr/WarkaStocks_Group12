import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdatePrompt } from "@/components/feedback/UpdatePrompt";

function serverHas(version: string) {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ version }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("UpdatePrompt", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks for a refresh when the server has another version, and can be postponed", async () => {
    serverHas("v2");
    render(<UpdatePrompt currentVersion="v1" />);
    expect(await screen.findByText(/new version is ready/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /refresh/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /later/i }));
    expect(screen.queryByText(/new version is ready/i)).not.toBeInTheDocument();
  });

  it("stays hidden when the version is the same or the server cannot be reached", async () => {
    const same = serverHas("v1");
    const { unmount } = render(<UpdatePrompt currentVersion="v1" />);
    await waitFor(() => expect(same).toHaveBeenCalled());
    expect(screen.queryByText(/new version is ready/i)).not.toBeInTheDocument();
    unmount();

    const offline = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", offline);
    render(<UpdatePrompt currentVersion="v1" />);
    await waitFor(() => expect(offline).toHaveBeenCalled());
    expect(screen.queryByText(/new version is ready/i)).not.toBeInTheDocument();
  });
});
