import assert from 'node:assert/strict';
import test from 'node:test';
import { vosOAuthRequest, vosOrigin, vosRequest, workspaceApp } from './vivi-vos-client.mjs';

test('addresses select HTTPS and reject credentials, paths, and unsupported schemes', () => {
  assert.equal(vosOrigin('192.168.1.35'), 'https://192.168.1.35:1180');
  assert.equal(vosOrigin('https://vos.example'), 'https://vos.example');
  for (const value of ['http://vos.example', 'https://user:pw@vos.example', 'vos.example/api', 'vos.example/?token=1']) {
    assert.throws(() => vosOrigin(value));
  }
});

test('credentials stay on the chosen VOS origin and redirects are disabled', async () => {
  const origin = vosOrigin('vos.example');
  let requests = 0;
  const transport = async (url, options) => {
    requests++;
    assert.equal(url, origin + '/v1000/app/list');
    assert.equal(options.headers.get('authorization'), 'Bearer test-token');
    assert.equal(options.redirect, 'error');
    return Response.json({ code: 0, data: { data: [] } });
  };
  await vosRequest(transport, origin, '/v1000/app/list', { token: 'test-token' });
  for (const path of ['https://other.example', '//other.example', '/\\other.example']) {
    await assert.rejects(vosRequest(transport, origin, path, { token: 'test-token' }));
  }
  assert.equal(requests, 1);
});

test('a VOS workspace may authorize only its own OAuth client and callback', () => {
  const input = {
    client_id: workspaceApp, redirect_uri: 'https://other.example',
    state: 's'.repeat(43), nonce: 'n'.repeat(43), code_challenge: 'c'.repeat(43),
  };
  assert.equal(vosOAuthRequest(input, 'authorize').redirect_uri, 'https://app.vos-platform.internal/callback');
  assert.throws(() => vosOAuthRequest({ ...input, client_id: 'com.ictrek.other' }, 'authorize'));
  assert.throws(() => vosOAuthRequest({ ...input, code_challenge: 'weak' }, 'authorize'));
});

test('lifecycle requests retain app data and never override compatibility checks', async () => {
  const { vosLifecycleRequest, vosTaskResult } = await import('./vivi-vos-apps.mjs');
  const appId = 'com.ictrek.openchamber';
  assert.deepEqual(vosLifecycleRequest('uninstall', { appId, remove_data: true }), {
    path: '/v1000/app/uninstall_async', json: { app_id: appId, remove_data: false },
  });
  assert.deepEqual(vosLifecycleRequest('upgrade', { appId, version: '2.10.2-vos.01', volumeId: 'other' }), {
    path: '/v1000/app-store/upgrade_async', json: { app_id: appId, version: '2.10.2-vos.01' },
  });
  assert.throws(() => vosLifecycleRequest('install', { appId, version: '2.10.2-vos.01' }));
  assert.equal(vosTaskResult({ status: 'Completed', result: { state: 'error' } }).status, 'Failed');
});
