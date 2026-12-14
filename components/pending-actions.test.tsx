import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingActionButton, PendingForm, PendingSubmitButton } from "./pending-actions";

describe("pending action controls", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("disables an async action and prevents duplicate activation until it resolves", async () => {
    let finish!: () => void;
    const operation = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const onClick = vi.fn(() => operation);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <PendingActionButton onClick={onClick} pendingLabel="Sending message…">
          Send message
        </PendingActionButton>,
      ),
    );

    const button = container.querySelector("button")!;
    await act(async () => button.click());
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.textContent).toContain("Sending message…");

    await act(async () => button.click());
    expect(onClick).toHaveBeenCalledOnce();

    await act(async () => finish());
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(button.textContent).toContain("Send message");

    await act(async () => root.unmount());
  });

  it("keeps a pending form's submit state scoped to that form", async () => {
    let finish!: () => void;
    const submission = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const onSubmit = vi.fn(() => submission);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <>
          <PendingForm onSubmit={onSubmit}>
            <PendingSubmitButton pendingLabel="Saving profile…">Save profile</PendingSubmitButton>
            <PendingSubmitButton pendingLabel="Saving profile…">Continue</PendingSubmitButton>
          </PendingForm>
          <PendingSubmitButton pendingLabel="Submitting…">Unrelated form</PendingSubmitButton>
        </>,
      ),
    );

    const [save, continueButton, unrelated] = container.querySelectorAll("button");
    await act(async () =>
      container
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(save.disabled).toBe(true);
    expect(continueButton.disabled).toBe(true);
    expect(save.textContent).toContain("Saving profile…");
    expect(continueButton.textContent).toContain("Saving profile…");
    expect(unrelated.disabled).toBe(false);
    expect(unrelated.getAttribute("aria-busy")).toBeNull();

    await act(async () => finish());
    expect(save.disabled).toBe(false);
    expect(continueButton.disabled).toBe(false);
    await act(async () => root.unmount());
  });

  it("does not show pending feedback for an immediate action", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const onClick = vi.fn();

    await act(async () =>
      root.render(
        <PendingActionButton onClick={onClick} pendingLabel="Saving…">
          Save
        </PendingActionButton>,
      ),
    );

    const button = container.querySelector("button")!;
    await act(async () => button.click());

    expect(onClick).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(false);
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(button.textContent).toContain("Save");
    await act(async () => root.unmount());
  });
});
