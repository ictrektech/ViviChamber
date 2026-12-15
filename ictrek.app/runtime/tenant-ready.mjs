import { setTimeout as sleep } from "node:timers/promises";

// A cold ARM workspace can spend three minutes starting managed OpenCode.
export async function waitForTenant(stop, probe, current, timeoutMs = process.arch === "arm64" ? 210_000 : 90_000) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    if (!current()) throw new Error("tenant exited");
    if (await probe().catch(() => false)) {
      if (!current()) throw new Error("tenant exited");
      return;
    }
    await sleep(250);
  }
  if (current()) stop();
  throw new Error("tenant startup timeout");
}
