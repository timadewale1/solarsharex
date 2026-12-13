import { afterEach, describe, expect, it, vi } from "vitest";
import { startIoTPolling } from "./poll-scheduler";

afterEach(() => {
  vi.useRealTimers();
});

describe("startIoTPolling", () => {
  it("runs immediately and again after one minute", async () => {
    vi.useFakeTimers();
    const poll = vi.fn().mockResolvedValue(undefined);

    const stop = startIoTPolling(poll);
    expect(poll).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(59_999);
    expect(poll).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(poll).toHaveBeenCalledTimes(2);
    stop();
  });

  it("skips a tick while the previous poll is still running", async () => {
    vi.useFakeTimers();
    let finishPoll = () => {};
    const poll = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishPoll = resolve;
        }),
    );

    const stop = startIoTPolling(poll);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(poll).toHaveBeenCalledTimes(1);

    finishPoll();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(poll).toHaveBeenCalledTimes(2);
    stop();
  });
});
