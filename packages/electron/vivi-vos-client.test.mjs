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

test('desktop ASR uses the selected host, filters capabilities, and strips its local host ID from the model', async (t) => {
  const { startVosAsrBridge } = await import('./vivi-vos-asr.mjs');
  const hosts = [
    { id: 'host-a', name: 'A', password: 'stored' },
    { id: 'host-b', name: 'B', password: 'stored' },
  ];
  const transcribed = [];
  const bridge = await startVosAsrBridge({
    hosts: () => hosts,
    async request(host, route, options) {
      if (route.endsWith('/models')) return Response.json({ models: [
        { qualified: 'node-a/my-asr', kind: 'asr', name: 'Speech' },
        { id: 'chat', kind: 'chat' },
      ] });
      transcribed.push(host.id);
      assert.equal(options.body.get('model'), 'node-a/my-asr');
      assert.equal(options.body.get('file').size, 5);
      return Response.json({ text: 'transcript' });
    },
  });
  t.after(bridge.close);
  const headers = { authorization: 'Bearer ' + bridge.key };
  const catalogRoute = bridge.origin + '/v1/audio/models';
  assert.equal((await fetch(catalogRoute)).status, 401);
  const catalog = await (await fetch(catalogRoute, { headers })).json();
  assert.deepEqual(catalog.data.map((entry) => entry.id), ['host-a:node-a/my-asr', 'host-b:node-a/my-asr']);
  const body = new FormData();
  body.set('file', new Blob(['audio'], { type: 'audio/wav' }), 'dictation.wav');
  const endpoint = bridge.origin + '/v1/audio/transcriptions';
  body.set('model', 'host-b:chat');
  assert.equal((await fetch(endpoint, { method: 'POST', headers, body })).status, 404);
  body.set('model', 'host-b:node-a/my-asr');
  assert.deepEqual(await (await fetch(endpoint, { method: 'POST', headers, body })).json(), { text: 'transcript' });
  assert.deepEqual(transcribed, ['host-b']);
});
