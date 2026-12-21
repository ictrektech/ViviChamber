import { randomUUID } from "node:crypto";
import { statSync } from "node:fs";
import { botChannels, botConnection } from "./bot-settings.mjs";

export function restricted() {
  if (process.env.OPENCHAMBER_ENTERPRISE_MODE) return true;
  try { statSync("/etc/openchamber/policy.json"); return true; }
  catch (error) { return error.code !== "ENOENT"; }
}

// One expiring, account-bound reader. The tenant keeps the transport and reply address.
export function createDesktopInbox(settings, blocked = restricted, waitMs = 5000) {
  const readers = new Map();
  const failure = error => ({ error });
  function close(key, entry) {
    if (readers.get(key) !== entry) return;
    readers.delete(key);
    clearTimeout(entry.timer);
    entry.wake?.();
    entry.job?.finish("ViviPI offline");
  }
  function invalidate(account, channel) {
    const key = JSON.stringify([account, channel]);
    const entry = readers.get(key);
    if (entry) close(key, entry);
  }
  async function desktop(account, input) {
    if (blocked()) return failure("enterprise_mode");
    if (input?.op === "list") {
      const rows = await Promise.all(botChannels.map(async channel =>
        (await settings(account, channel)).enabled ? channel : null));
      return { channels: rows.filter(Boolean) };
    }
    const { channel, op, lease } = input ?? {};
    if (!botChannels.includes(channel)) return failure("invalid_channel");
    const key = JSON.stringify([account, channel]);
    const config = await settings(account, channel);
    const entry = readers.get(key);
    if (!config.enabled) return failure("disabled");
    if (op === "bind") {
      if (entry) return failure("busy");
      const item = { lease: randomUUID(), sender: config.sender, connection: botConnection(config) };
      readers.set(key, item);
      item.timer = setTimeout(() => close(key, item), 30000);
      return { lease: item.lease };
    }
    if (!entry || entry.lease !== lease) return failure("expired");
    if (op === "stop" || entry.sender !== config.sender || entry.connection !== botConnection(config)) {
      close(key, entry);
      return op === "stop" ? { stopped: true } : failure("expired");
    }
    if (op === "reply") {
      if (!entry.job?.claimed || !entry.job || input.id !== entry.job.id ||
          typeof input.text !== "string" || !input.text.trim() || input.text.length > 6000) return failure("invalid_reply");
      entry.job.finish(input.text);
      return { accepted: true };
    }
    if (op !== "poll" || entry.wake) return failure("invalid_poll");
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => close(key, entry), 30000);
    if (!entry.job || entry.job.claimed) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, waitMs);
        entry.wake = () => { clearTimeout(timer); resolve(); };
      });
      delete entry.wake;
    }
    const current = await settings(account, channel);
    if (blocked() || readers.get(key) !== entry || !current.enabled ||
        entry.sender !== current.sender || entry.connection !== botConnection(current)) {
      close(key, entry);
      return failure("expired");
    }
    if (!entry.job || entry.job.claimed) return { message: null };
    entry.job.claimed = true;
    const { id, text } = entry.job;
    return { message: { id, text } };
  }
  async function incoming(account, input) {
    const key = JSON.stringify([account, input?.channel]);
    const entry = readers.get(key);
    if (!entry || blocked() || entry.sender !== input.sender || entry.connection !== input.connection ||
        typeof input.text !== "string" || !input.text.trim() || input.text.length > 4000) return "ViviPI unavailable";
    if (entry.job) return "ViviPI busy";
    return new Promise(resolve => {
      const timer = setTimeout(() => finish("ViviPI timed out"), 120000);
      function finish(text) {
        clearTimeout(timer);
        delete entry.job;
        resolve(text);
      }
      entry.job = { id: randomUUID(), text: input.text, finish };
      entry.wake?.();
    });
  }
  return { desktop, incoming, invalidate };
}
