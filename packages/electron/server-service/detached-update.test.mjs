import { afterEach, mock, spyOn, test } from 'bun:test';
import assert from 'node:assert/strict';
import { ViviUpdater } from '../vivi-updater.mjs';
import { checkDetachedDesktopUpdate } from './detached-update.mjs';

afterEach(() => mock.restore());

test('a detached service can only offer a newer signed Vivi release', async () => {
  spyOn(ViviUpdater.prototype, 'getLatestVersion').mockResolvedValue({ version: '2.11.2-vos.10' });
  for (const currentVersion of ['2.11.2-vos.09', '2.11.2-vos.10', '2.11.2-vos.11']) {
    const info = await checkDetachedDesktopUpdate({ currentVersion, savedChannel: 'canary' });
    assert.equal(info.version, currentVersion.endsWith('.09') ? '2.11.2-vos.10' : null);
    assert.equal(info.installBlocked, 'desktop-host');
  }
});

test('a bad signature never falls back to the upstream channel', async () => {
  const request = spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));
  await assert.rejects(checkDetachedDesktopUpdate({ currentVersion: '2.10.2-vos.18' }), /Invalid ViviChamber update signature/);
  assert.equal(request.mock.calls.length, 1);
  assert.equal(request.mock.calls[0][0], 'https://github.com/ictrektech/ViviChamber/releases/latest/download/vivichamber-update.json');
});
