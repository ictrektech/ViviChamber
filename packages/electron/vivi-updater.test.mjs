import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { ViviUpdater, readUpdate, downloadUpdate } from './vivi-updater.mjs';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const files = Object.fromEntries(['mac-x64.zip', 'mac-arm64.zip', 'win-x64.exe'].map((suffix) => [
  'ViviChamber-2.10.2-vos.02-' + suffix, { sha512: Buffer.alloc(64).toString('base64'), size: 12 },
]));
const payload = JSON.stringify({ version: '2.10.2-vos.02', files });
const envelope = { payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') };

test('verify each native installer and reject tampering', () => {
  for (const [os, arch, suffix] of [['darwin', 'x64', 'mac-x64.zip'], ['darwin', 'arm64', 'mac-arm64.zip'], ['win32', 'x64', 'win-x64.exe']]) {
    const info = readUpdate(envelope, os, arch, publicKey);
    assert.equal(info.version, '2.10.2-vos.2');
    assert.equal(info.files[0].url, 'https://github.com/ictrektech/ViviChamber/releases/download/v2.10.2-vos.02/ViviChamber-2.10.2-vos.02-' + suffix);
  }
  assert.throws(() => readUpdate({ ...envelope, payload: payload + ' ' }, 'darwin', 'x64', publicKey), /signature/);
});

test('retry public metadata through both mirrors without credentials', async () => {
  const provider = new ViviUpdater({}, {});
  const calls = [];
  provider.setRequestHeaders({ authorization: 'private' });
  await provider.getLatestVersion(async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers, undefined);
    if (calls.length < 3) throw new Error('fetch failed');
    return Response.json(envelope);
  }, (data) => readUpdate(data, 'darwin', 'arm64', publicKey));
  assert.equal(calls[0], 'https://github.com/ictrektech/ViviChamber/releases/latest/download/vivichamber-update.json');
  assert.equal(calls[1], 'https://gh-proxy.com/' + calls[0]);
  assert.equal(calls[2], 'https://ghfast.top/' + calls[0]);
});

test('retry installer network failures only, retaining signed hash and restoring direct route', async () => {
  const info = readUpdate(envelope, 'win32', 'x64', publicKey);
  const calls = [];
  const updater = { async downloadUpdate() {
    const [file] = provider.resolveFiles(info);
    assert.equal(file.info.sha512, info.files[0].sha512);
    calls.push(file.url.href);
    if (calls.length < 3) throw new Error('net::ERR_CONNECTION_RESET');
  } };
  const provider = new ViviUpdater({}, updater);
  await downloadUpdate(updater);
  await downloadUpdate(updater);
  assert.deepEqual(calls, [info.files[0].url, 'https://gh-proxy.com/' + calls[0], 'https://ghfast.top/' + calls[0], calls[0]]);
  updater.downloadUpdate = async () => { throw new Error('checksum mismatch'); };
  await assert.rejects(downloadUpdate(updater), /checksum mismatch/);
});
