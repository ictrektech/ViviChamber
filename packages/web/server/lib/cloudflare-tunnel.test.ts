import { test, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCloudflareQuickTunnel } from './cloudflare-tunnel.js';

test.skipIf(process.platform === 'win32')('a URL without edge registration never makes a quick tunnel ready', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quick-tunnel-'));
  const before = process.env.PATH;
  process.env.PATH = dir + ':' + before;
  try {
    writeFileSync(join(dir, 'cloudflared'), `#!/bin/sh
if [ "$1" = "--version" ]; then echo fake; exit 0; fi
[ "$2 $3" = "--protocol http2" ] || exit 3
if [ "$5" = "http://localhost:429" ]; then echo "429 Too Many Requests" >&2; sleep 0.1; exit 1; fi
echo https://sample.trycloudflare.com >&2
sleep 0.4
if [ "$5" = "http://localhost:1234" ]; then exit 1; fi
echo "Registered tunnel connection" >&2
exec sleep 5
`, {mode:0o700});
    await expect(startCloudflareQuickTunnel({originUrl:'http://localhost:1234'})).rejects.toThrow('exited with code 1');
    await expect(startCloudflareQuickTunnel({originUrl:'http://localhost:429'})).rejects.toThrow('rate limit');
    const tunnel = await startCloudflareQuickTunnel({originUrl:'http://localhost:5678'});
    try { expect(tunnel.getPublicUrl()).toBe('https://sample.trycloudflare.com'); }
    finally { tunnel.stop(); }
  } finally {
    process.env.PATH = before;
    rmSync(dir, {recursive:true, force:true});
  }
});
