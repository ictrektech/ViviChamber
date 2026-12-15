import assert from "node:assert/strict";
import test from "node:test";
import { waitForTenant } from "./tenant-ready.mjs";

test("a cold tenant can become ready after a failed probe", async () => {
  let probes = 0;
  await waitForTenant(assert.fail, async () => ++probes === 2, () => true);
  assert.equal(probes, 2);
});

test("a timed out jail is stopped and a replacement cannot satisfy the previous wait", async () => {
  let stopped = 0;
  const stop = () => { stopped += 1; };
  await assert.rejects(waitForTenant(stop, async () => false, () => true, 0), /startup timeout/);
  let current = true;
  await assert.rejects(waitForTenant(stop, async () => {
    current = false;
    return true;
  }, () => current), /tenant exited/);
  assert.equal(stopped, 1);
});
