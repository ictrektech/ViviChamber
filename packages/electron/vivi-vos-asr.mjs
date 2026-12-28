import {listenBridge} from './vivi-ports.mjs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createVosChatProxy, hostLabel } from './vivi-vos-chat.mjs';
import { schedulerAsrModels } from '../../ictrek.app/runtime/scheduler-models.mjs';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const routePrefix = '/api/com.ictrek.v-scheduler';
const transcriptionPath = '/v1/audio/transcriptions';

async function audioForm(req) {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.startsWith('multipart/form-data;')) throw new Error('Audio must be submitted as multipart form data.');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > MAX_AUDIO_BYTES) throw new Error('Audio exceeds the transcription size limit.');
    chunks.push(chunk);
  }
  return new Response(Buffer.concat(chunks), { headers: { 'content-type': contentType } }).formData();
}

export async function startVosAsrBridge({ reservedPorts, hosts, request }) {
  const key = randomBytes(32).toString('hex');
  const catalogs = new Map();
  const readCatalog = async (host) => {
    const previous = catalogs.get(host.id);
    if (previous && previous.host === host.origin && previous.sessionSuffix === host.sessionSuffix && previous.until > Date.now()) return previous.pending;
    const pending = (async () => {
      const response = await request(host, routePrefix + '/api/v1/models');
      if (!response.ok) throw new Error('V-Scheduler model discovery failed.');
      return response.json();
    })();
    catalogs.set(host.id, { host: host.origin, sessionSuffix: host.sessionSuffix, until: Date.now() + 30_000, pending });
    try { return await pending; }
    catch (error) {
      if (catalogs.get(host.id)?.pending === pending) catalogs.delete(host.id);
      throw error;
    }
  };
  const readModels = async (host) => schedulerAsrModels(await readCatalog(host)).filter(({ id }) => id.length <= 460);
  const origin = () => 'http://127.0.0.1:' + server.address().port;
  const handleChat = createVosChatProxy({ request, catalog: readCatalog, origin, key });
  const server = createServer(async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    }
    try {
      if (req.headers.authorization !== 'Bearer ' + key && req.headers['x-api-key'] !== key) {
        return reply(401, { error: 'Invalid ViviChamber model authorization.' });
      }
      const available = (await hosts()).filter((host) => host.password);
      if (req.url === '/v1/chat/providers' || req.url.startsWith('/hosts/')) {
        return await handleChat(req, res, available, reply);
      }
      if (req.method === 'GET' && req.url === '/v1/audio/models') {
        const results = await Promise.allSettled(available.map(async (host) => {
          const models = await readModels(host);
          return models.map((model) => ({
            id: host.id + ':' + model.id,
            name: hostLabel(host) + ' · ' + model.name + (model.id === model.name ? '' : ' (' + model.id + ')'),
          }));
        }));
        if (results.length && results.every((result) => result.status === 'rejected')) {
          return reply(502, { error: 'No configured VOS host answered the V-Scheduler model request.' });
        }
        return reply(200, { data: results.flatMap((result) => result.status === 'fulfilled' ? result.value : []) });
      }
      if (req.method !== 'POST' || req.url !== transcriptionPath) return reply(404, { error: 'Unknown desktop ASR route.' });
      const incoming = await audioForm(req);
      const selection = incoming.get('model');
      const separator = typeof selection === 'string' ? selection.indexOf(':') : -1;
      const host = separator > 0 ? available.find((host) => host.id === selection.slice(0, separator)) : null;
      if (!host) return reply(404, { error: 'The selected VOS host is unavailable.' });
      const model = selection.slice(separator + 1);
      if (!(await readModels(host)).some((entry) => entry.id === model)) {
        return reply(404, { error: 'The selected ASR model is unavailable on this VOS host.' });
      }
      const file = incoming.get('file');
      if (!(file instanceof Blob) || file.size === 0) return reply(400, { error: 'The audio file is missing.' });
      const body = new FormData();
      body.set('file', file, 'dictation.wav');
      body.set('model', model);
      for (const name of ['language', 'prompt', 'response_format']) {
        const value = incoming.get(name);
        if (typeof value === 'string' && value) body.set(name, value.slice(0, 2000));
      }
      const upstream = await request(host, routePrefix + transcriptionPath, { method: 'POST', body });
      if (!upstream.ok) return reply(upstream.status, { error: 'V-Scheduler transcription failed on ' + host.name + '.' });
      const result = await upstream.json();
      if (typeof result.text !== 'string') return reply(502, { error: 'V-Scheduler returned an invalid transcription.' });
      return reply(200, { text: result.text });
    } catch (error) {
      if (!res.headersSent && !res.destroyed) reply(502, { error: String(error.message || 'Could not connect to V-Scheduler.') });
    }
  });
  await listenBridge(server,reservedPorts);
  return { origin: origin(), key, close: () => server.close() };
}
