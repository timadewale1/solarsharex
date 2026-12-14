import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  advance: vi.fn(),
  complete: vi.fn(),
  requestScheduleChange: vi.fn(),
  doc: vi.fn(),
  onSnapshot: vi.fn(),
}));

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/navigation", () => ({ useParams: () => ({ requestId: "request-123" }) }));
vi.mock("firebase/firestore", () => ({
  doc: mocks.doc,
  onSnapshot: mocks.onSnapshot,
}));
vi.mock("@/lib/firebase/client", () => ({ getFirebaseFirestore: () => ({}) }));
vi.mock("@/lib/booking-actions", () => ({
  advanceServiceRequestProgress: mocks.advance,
  completeServiceRequest: mocks.complete,
  requestScheduleChange: mocks.requestScheduleChange,
}));
vi.mock("@/components/operator-shell", () => ({
  OperatorShell: ({ children }: { children: React.ReactNode }) => children,
}));

import JobDetail from "./page";

describe("JobDetail action feedback", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.advance.mockReset();
    mocks.complete.mockReset();
    mocks.requestScheduleChange.mockReset();
    mocks.doc.mockReturnValue("request-reference");
    mocks.onSnapshot.mockReset();
    mocks.onSnapshot.mockImplementation(
      (_reference: unknown, callback: (snapshot: unknown) => void) => {
        callback({
          exists: () => true,
          id: "request-123",
          data: () => ({ status: "confirmed", serviceType: "Irrigation" }),
        });
        return vi.fn();
      },
    );
  });

  it("shows a busy state and prevents repeat status updates", async () => {
    let finishUpdate!: () => void;
    mocks.advance.mockReturnValue(
      new Promise<void>((resolve) => {
        finishUpdate = resolve;
      }),
    );
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<JobDetail />));
    const button = Array.from(container.querySelectorAll("button")).find((item) =>
      item.textContent?.includes("Mark on the way"),
    );
    if (!button) throw new Error("Status update button was not rendered.");

    await act(async () => button.click());

    expect(mocks.advance).toHaveBeenCalledOnce();
    expect(mocks.advance).toHaveBeenCalledWith("request-123", "en_route");
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.textContent).toContain("Updating travel status…");

    await act(async () => finishUpdate());
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain("Mark on the way");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
