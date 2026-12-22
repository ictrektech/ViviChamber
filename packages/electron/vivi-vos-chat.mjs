import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { schedulerModels } from '../../ictrek.app/runtime/scheduler-models.mjs';

export const hostLabel = host => [host.name, host.username, host.origin && new URL(host.origin).host].filter(Boolean).join(' · ');

const modelsApi = '/api/com.ictrek.v-scheduler';
const adapters = {
  chat: { wire: 'openai-chat-completions', sdk: '@ai-sdk/openai-compatible', route: '/chat/completions' },
  responses: { wire: 'openai-responses', sdk: '@ai-sdk/openai', route: '/responses' },
  messages: { wire: 'anthropic-messages', sdk: '@ai-sdk/anthropic', route: '/messages' },
};
const maxBytes = 16 * 1024 * 1024;

function vosChatProviders(host, catalog, origin, key) {
  const providers = {};
  const models = schedulerModels(catalog);
  for (const [adapterId, adapter] of Object.entries(adapters)) {
    const entries = models.filter((model) => model.api === adapter.wire);
    if (!entries.length) continue;
    providers['vivi-vos-' + host.id + '-' + adapterId] = {
      name: 'V-Scheduler · ' + hostLabel(host) + (adapterId === 'chat' ? '' : ' (' + adapterId + ')'),
      package: 'aisdk:' + adapter.sdk,
      activation: 'enabled',
      settings: { baseURL: origin + '/hosts/' + host.id + '/' + adapterId + '/v1', apiKey: key },
      models: Object.fromEntries(entries.map((model) => [model.id, {
        modelID: model.id, name: model.name,
        capabilities: { tools: true, input: model.vision || model.id === 'auto' ? ['text', 'image'] : ['text'], output: ['text'] },
      }])),
    };
  }
  return providers;
}

async function readBody(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('V-Scheduler request exceeds the size limit.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function createVosChatProxy({ request, catalog, origin, key }) {
  return async (req, res, hosts, reply) => {
    if (req.method === 'GET' && req.url === '/v1/chat/providers') {
      const choices = await Promise.allSettled(hosts.map(async (host) =>
        vosChatProviders(host, await catalog(host), origin(), key)));
      return reply(200, Object.assign({}, ...choices.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [])));
    }
    const route = /^\/hosts\/([0-9a-f-]{36})\/(chat|responses|messages)\/v1(\/(?:chat\/completions|responses|messages))$/.exec(req.url);
    if (!route || req.method !== 'POST') return reply(404, { error: 'Unknown V-Scheduler model route.' });
    const [, hostId, adapterId, operation] = route;
    const adapter = adapters[adapterId];
    if (operation !== adapter.route) return reply(404, { error: 'Unknown V-Scheduler model route.' });
    const host = hosts.find((entry) => entry.id === hostId);
    if (!host) return reply(404, { error: 'The selected VOS host is unavailable.' });
    const input = await readBody(req);
    const models = schedulerModels(await catalog(host));
    if (!models.some((model) => model.id === input?.model && model.api === adapter.wire)) {
      return reply(404, { error: 'The model or protocol is unavailable on this VOS host.' });
    }
    const headers = { 'content-type': 'application/json' };
    // OpenCode's affinity may be shared by child sessions. Bind tools to the actual conversation.
    const session = req.headers['x-opencode-session-id'];
    if (input.model === 'auto' && typeof session === 'string' && session.length > 0) {
      headers['X-VScheduler-Session-ID'] = 'vivi_' + createHash('sha256').update(hostId + ':' + session).digest('hex');
    }
    const version = req.headers['anthropic-version'];
    if (typeof version === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(version)) headers['anthropic-version'] = version;
    const beta = req.headers['anthropic-beta'];
    if (adapterId === 'messages' && typeof beta === 'string' && beta.length <= 1024) headers['anthropic-beta'] = beta;
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    const upstream = await request(host, modelsApi + '/v1' + operation, {
      method: 'POST', body: JSON.stringify(input), headers, signal: controller.signal,
    });
    const contentType = upstream.headers.get('content-type') || 'application/json';
    res.writeHead(upstream.status, { 'content-type': contentType, 'cache-control': 'no-store' });
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
    else res.end();
  };
}
