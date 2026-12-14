import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendRequestMessage: vi.fn(),
  onSnapshot: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  onSnapshot: mocks.onSnapshot,
  query: vi.fn(),
}));
vi.mock("@/lib/firebase/client", () => ({ getFirebaseFirestore: () => ({}) }));
vi.mock("@/lib/booking-actions", () => ({ sendRequestMessage: mocks.sendRequestMessage }));

import { RequestMessageThread } from "./request-message-thread";

describe("RequestMessageThread", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.sendRequestMessage.mockReset();
    mocks.onSnapshot.mockReset();
    mocks.onSnapshot.mockImplementation(
      (_query: unknown, callback: (snapshot: unknown) => void) => {
        callback({ docs: [] });
        return vi.fn();
      },
    );
  });

  it("shows a pending state while a message is being sent", async () => {
    let finishSend!: () => void;
    mocks.sendRequestMessage.mockReturnValue(
      new Promise<void>((resolve) => {
        finishSend = resolve;
      }),
    );
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<RequestMessageThread requestId="request-1" />));
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Message"]');
    const form = container.querySelector("form");
    const sendButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Send"),
    );
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!input || !form || !sendButton || !setInputValue) {
      throw new Error("The message form was not rendered.");
    }

    await act(async () => {
      setInputValue.call(input, "Checking the pump status");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.sendRequestMessage).toHaveBeenCalledWith("request-1", "Checking the pump status");
    expect(sendButton.disabled).toBe(true);
    expect(sendButton.getAttribute("aria-busy")).toBe("true");
    expect(sendButton.textContent).toContain("Sending message…");

    await act(async () => finishSend());
    expect(sendButton.disabled).toBe(true);
    expect(sendButton.getAttribute("aria-busy")).toBeNull();

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
