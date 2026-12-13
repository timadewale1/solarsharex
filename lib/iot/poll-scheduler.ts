const POLL_INTERVAL_MS = 60_000;

export function startIoTPolling(poll: () => Promise<void>): () => void {
  let inFlight = false;
  let stopped = false;

  const run = async () => {
    if (inFlight || stopped) return;
    inFlight = true;
    try {
      await poll();
    } finally {
      inFlight = false;
    }
  };

  void run();
  const interval = setInterval(() => void run(), POLL_INTERVAL_MS);

  return () => {
    stopped = true;
    clearInterval(interval);
  };
}
