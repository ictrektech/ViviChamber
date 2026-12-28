import {vosAccount} from './vivi-vos-client.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { vosAccess, sshTarget, vosOAuthRequest, vosOrigin, vosRequest, workspaceApp } from './vivi-vos-client.mjs';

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
    { id: 'host-a', name: 'Lab', username: 'alice', origin: 'https://one.test', password: 'stored' },
    { id: 'host-b', name: 'Lab', username: 'bob', origin: 'https://two.test', password: 'stored' },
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
  assert.match(catalog.data[1].name, /Lab · bob · two.test/);
  hosts.pop();
  assert.equal((await fetch(endpoint, { method: 'POST', headers, body })).status, 404);
  assert.deepEqual(transcribed, ['host-b']);
});

test('VOS conversation providers are additive and preserve the selected transport and host', async (t) => {
  const { startVosAsrBridge } = await import('./vivi-vos-asr.mjs');
  const id = 'aaf47950-6875-47d7-87cc-2526498e9dbe';
  const host = { id, origin: 'https://vos.test', name: 'QA', password: 'stored' };
  const requests = [];
  const bridge = await startVosAsrBridge({
    hosts: () => [host],
    async request(target, route, options) {
      assert.equal(target.id, id);
      if (route.endsWith('/models')) return Response.json({ models: [
        { qualified: 'auto', name: 'Auto', kind: 'chat', endpoints: ['chat_completions', 'ocr'], capabilities: ['chat', 'ocr'] },
        { qualified: 'node-b/model', name: 'Responses', endpoints: ['/v1/responses'] },
        { qualified: 'node-c/model', name: 'Messages', endpoints: ['/v1/messages'] },
        { id: 'node-d/asr', kind: 'asr' },
      ] });
      assert.equal(JSON.parse(options.body).model, 'node-b/model');
      requests.push(route);
      return new Response('data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
    },
  });
  t.after(bridge.close);
  const headers = { authorization: 'Bearer ' + bridge.key };
  const providers = await (await fetch(bridge.origin + '/v1/chat/providers', { headers })).json();
  assert.equal(Object.keys(providers).length, 3);
  assert.equal(providers['vivi-vos-' + id + '-chat'].models.auto.modelID, 'auto');
  const route = providers['vivi-vos-' + id + '-responses'].settings.baseURL + '/responses';
  const result = await fetch(route, { method: 'POST', headers, body: JSON.stringify({ model: 'node-b/model', input: 'Test' }) });
  assert.equal(result.status, 200);
  assert.equal(await result.text(), 'data: [DONE]\n\n');
  assert.deepEqual(requests, ['/api/com.ictrek.v-scheduler/v1/responses']);
});

test('auto binds tool results to each host and OpenCode session even with shared affinity', async (t) => {
  const { startVosAsrBridge } = await import('./vivi-vos-asr.mjs');
  const hosts = ['a', 'b'].map((prefix) => ({
    id: prefix + 'af47950-6875-47d7-87cc-2526498e9dbe', name: prefix, password: 'stored', origin: 'https://' + prefix + '.test',
  }));
  const bridge = await startVosAsrBridge({
    hosts: () => hosts,
    async request(_target, route, options) {
      if (route.endsWith('/models')) return Response.json({ models: [
        { qualified: 'auto', kind: 'chat', endpoints: ['chat_completions'] },
      ] });
      return Response.json({ session: new Headers(options.headers).get('X-VScheduler-Session-ID') });
    },
  });
  t.after(bridge.close);
  const providers = await (await fetch(bridge.origin + '/v1/chat/providers', {
    headers: { authorization: 'Bearer ' + bridge.key },
  })).json();
  assert.equal(Object.keys(providers).length, 2);
  async function turn(host, session, role = 'user') {
    const provider = providers['vivi-vos-' + host.id + '-chat'];
    assert.equal(provider.models.auto.modelID, 'auto');
    assert.ok(provider.name.includes(new URL(host.origin).host));
    assert.equal(provider.settings.baseURL, bridge.origin + '/hosts/' + host.id + '/chat/v1');
    const response = await fetch(provider.settings.baseURL + '/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + bridge.key, 'x-session-id': 'shared', 'x-opencode-session-id': session },
      body: JSON.stringify({ model: 'auto', messages: [{ role, content: 'test' }] }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).session;
  }
  const first = await turn(hosts[0], 'ses_parent');
  assert.match(first, /^[A-Za-z0-9_-]{1,96}$/);
  const child = await turn(hosts[0], 'ses_child');
  assert.notEqual(child, first);
  assert.notEqual(await turn(hosts[1], 'ses_parent'), first);
  assert.equal(await turn(hosts[0], 'ses_child', 'tool'), child);
  assert.equal(await turn(hosts[0], 'ses_parent', 'tool'), first);
});

test('an HTTPS forward does not change optional SSH or internal HTTP ports', () => {
  assert.equal(vosOrigin('edge.example', '8443'), 'https://edge.example:8443');
  assert.equal(vosOrigin('edge.example:443'), 'https://edge.example');
  assert.deepEqual(vosAccess({}), {sshPort:22, debugPort:1182, sshUser:''});
  assert.throws(()=>sshTarget({origin:'https://example.test'}));
  const host = {origin:vosOrigin('edge.example:8443'), ...vosAccess({sshUser:'vivibit',sshPort:'2202',debugPort:'9182'})};
  assert.deepEqual(sshTarget(host),['-p','2202','vivibit@edge.example']);
  assert.equal(host.debugPort,9182);
  assert.throws(()=>vosAccess({sshUser:'-oProxyCommand=foo'}));
  for (const port of ['65536', '-1', '0', '1.5']) {
    assert.throws(()=>vosAccess({debugPort:port}));
    assert.throws(()=>vosOrigin('edge.example',port));
  }
});

test('new hosts always require VOS credentials, including SSH-only legacy records',()=>{
  const origin='https://lab.test:1180';
  const old={id:'old',origin,username:''};
  const saved={id:'saved',origin,username:'alice',password:'stored'};
  const items=[old,saved];
  assert.throws(()=>vosAccount(items,origin,'','test'));
  assert.throws(()=>vosAccount(items,origin,'bob','','old'));
  assert.throws(()=>vosAccount(items,origin,'alice',''));
  assert.throws(()=>vosAccount(items,origin,'alice','test','old'));
  assert.equal(vosAccount(items,origin,'bob','test','old'),old);
  assert.equal(vosAccount(items,origin,'alice','','saved'),saved);
  assert.equal(vosAccount([],origin,'bob','test'),undefined);
});

test('VOS renewal requires the original device CA, server usage, address and valid dates', async () => {
  const { readFileSync } = await import('node:fs');
  const { validRenewal } = await import('./vivi-vos-lan.mjs');
  // Public test certificates only. Use a fixed instant inside the validity
  // window, independent of the runner's clock and OpenSSL configuration.
  const chain = JSON.parse(readFileSync(new URL('./test-fixtures/vos-renewal.json', import.meta.url), 'utf8'));
  const now = Date.parse('2026-12-28T05:00:00Z');
  for (const serial of [1, 2, 3]) {
    const leaf = chain[serial];
    const ip = '192.168.1.' + serial;
    assert.equal(validRenewal(leaf, ip, chain.device, now), serial !== 3, 'third leaf is client-only');
    assert.equal(validRenewal(leaf, '192.168.1.9', chain.device, now), false);
    assert.equal(validRenewal(leaf, ip, chain.other, now), false);
    assert.equal(validRenewal(leaf, ip, chain.device, now + 36 * 3600000), false);
    assert.equal(validRenewal(leaf, ip, undefined, now), false);
  }
});

test('switching sidebar accounts requires new credentials and verifies the web identity', async () => {
  const { vosAccount, sidebarSignIn } = await import('./vivi-vos-client.mjs');
  const { runInNewContext } = await import('node:vm');
  const origin = 'https://lab.test:1180';
  const saved = { id:'device', origin, username:'alice', password:'sealed' };
  assert.throws(() => vosAccount([saved], origin, 'bob', '', saved.id));
  assert.throws(() => vosAccount([saved], origin, 'bob', 'new', 'missing'));
  assert.throws(() => vosAccount([saved], 'https://other.test', 'bob', 'new', saved.id));
  assert.equal(vosAccount([saved], origin, 'bob', 'new', saved.id), saved);
  const script = sidebarSignIn(origin, 'bob', {access_token:'session', password:'sealed'});
  assert.ok(!script.includes('sealed'));
  const window = {};
  const location = {origin, pathname:'/', search:'', hash:'#/auth/login'};
  const userInfo = {username:'alice'};
  const stores = new Map([
    ['core-access', {setTokenSet(token) { assert.equal(token, 'session'); }}],
    ['core-user', {userInfo}],
  ]);
  const globals = {$pinia:{_s:stores}, $router:{isReady() {}, replace() { location.hash = '#/dashboard'; }}};
  const document = {querySelector:() => ({__vue_app__:{config:{globalProperties:globals}}})};
  const run = () => runInNewContext(script, {window, top:window, document, location, setTimeout:fn => fn()});
  assert.equal(await run(), false);
  location.hash = '#/auth/login';
  userInfo.username = 'bob';
  assert.equal(await run(), true);
  location.hash = '#/auth/login';
  location.origin = 'https://other.test';
  assert.equal(await run(), false);
  assert.equal(location.hash, '#/auth/login');
});
