import { verify } from 'node:crypto';

const publicKey = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAzbjb4djqfi1BiZbrnMWKmm7ct/irLqHhZ01vKTXa6YA=
-----END PUBLIC KEY-----`;
const releases = 'https://github.com/ictrektech/openchamber/releases/';
const routes = ['', 'https://gh-proxy.com/', 'https://ghfast.top/'];
const providers = new WeakMap();

export function readUpdate(envelope, platform, arch, key = publicKey) {
  const { payload, signature } = envelope;
  if (typeof payload !== 'string' || !verify(null, Buffer.from(payload), key, Buffer.from(signature, 'base64'))) {
    throw new Error('Invalid ViviChamber update signature');
  }
  const { version, files } = JSON.parse(payload);
  if (!/^\d+\.\d+\.\d+-vos\.(0[1-9]|[1-9]\d)$/.test(version)) throw new Error('Invalid ViviChamber release');
  const suffix = platform === 'darwin' ? 'mac-' + arch + '.zip' : 'win-' + arch + '.exe';
  const name = 'ViviChamber-' + version + '-' + suffix;
  const file = files[name];
  if (!file || !/^[A-Za-z0-9+/]{86}==$/.test(file.sha512) || !Number.isSafeInteger(file.size) || file.size <= 0) {
    throw new Error('Missing or invalid ViviChamber installer');
  }
  return {
    version: version.replace(/-vos\.0([1-9])$/, '-vos.$1'),
    files: [{ url: releases + 'download/v' + version + '/' + name, sha512: file.sha512, size: file.size }],
  };
}

// electron-updater custom provider. Only public, signed release data goes through the mirror.
export class ViviUpdater {
  constructor(_options, updater) {
    providers.set(updater, this);
  }

  setRequestHeaders() {} // Never forward staging IDs or credentials.

  async getLatestVersion(fetchPublic = fetch, parse = readUpdate) {
    for (const prefix of routes) {
      try {
        const response = await fetchPublic(prefix + releases + 'latest/download/vivichamber-update.json', {
          credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const envelope = await response.json();
        return parse(envelope, process.platform, process.arch);
      } catch (error) {
        if (prefix === routes.at(-1) || error.message === 'Invalid ViviChamber update signature') throw error;
      }
    }
  }

  resolveFiles(info) {
    return info.files.map((file) => ({ url: new URL((this.prefix || '') + file.url), info: file }));
  }
}

export async function downloadUpdate(updater) {
  const provider = providers.get(updater);
  if (!provider) return updater.downloadUpdate();
  try {
    for (const prefix of routes) {
      provider.prefix = prefix;
      try {
        return await updater.downloadUpdate();
      } catch (error) {
        const networkFailure = /net::ERR_|ETIMEDOUT|ECONN|ENOTFOUND|EAI_AGAIN|HTTP error:?\s*(?:403|429|5\d\d)/i.test(error.message)
          || [403, 429].includes(error.statusCode) || error.statusCode >= 500;
        if (!networkFailure || prefix === routes.at(-1)) throw error;
      }
    }
  } finally {
    provider.prefix = '';
  }
}
