import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createBotRuntime } from './im-bots.mjs';
import { botPage } from './bot-page.mjs';
import { botChannels, botConnection, validateBotSettings } from './bot-settings.mjs';
import { wechatSessionOverview } from './wechat-sessions.mjs';
import { startWechatLogin, pollWechatLogin, wechatCredentials } from './wechat-bot.mjs';

export async function desktopBots({home, storage, openCode, start = true}) {
  await mkdir(join(home, 'workspace'), { recursive: true, mode: 0o700 });
  const file = channel => join(home, channel + '.bin');
  async function read(channel) {
    try { return JSON.parse(storage.decryptString(await readFile(file(channel)))); }
    catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  }
  const desktop = {home, read, openCode, async isCurrent(channel, settings) {
    const current = await read(channel);
    return current.enabled && current.sender === settings.sender && botConnection(current) === botConnection(settings);
  }};
  const runtime = createBotRuntime(desktop);
  if (start) void runtime.start();
  return async function invoke({route, method = 'GET', body, locale}) {
    if (route === 'page') return botPage('', '', locale?.startsWith('zh') ? 'zh' : 'en', true);
    if (method === 'GET' && ['api/plugin', 'api/provider', 'api/model?types=chat'].includes(route)) {
      const data = await openCode('/' + route);
      const rows = data?.data ?? data;
      if (!Array.isArray(rows)) throw new Error('Invalid OpenCode catalog');
      return {data: rows.map(({id,name,modelID,providerID,variants,enabled,status}) => ({id,name,modelID,providerID,variants,enabled,status}))};
    }
    if (method === 'POST' && route === 'vos-bot/wechat/qr') {
      let content;
      const result = await startWechatLogin('local', value => { content = value; return ''; });
      return content ? {id: result.id, content} : result;
    }
    const qr = /^vos-bot\/wechat\/qr\/([a-f0-9-]{36})$/.exec(route);
    if (method === 'POST' && qr) return pollWechatLogin('local', qr[1], body?.code ?? '');
    const channel = /^vos-bot\?channel=([a-z]+)$/.exec(route)?.[1];
    if (!botChannels.includes(channel)) throw new Error('Unknown channel');
    const previous = await read(channel);
    if (method === 'GET') {
      const { enabled = false, sender, chat, appId, provider, model, variant } = previous;
      return {enabled,sender,chat,appId,provider,model,variant,
        sessionExpired: enabled && channel === 'wechat' && desktop.expired === botConnection(previous),
        sessions: enabled && channel === 'wechat' ? await wechatSessionOverview(home, previous) : []};
    }
    if (method !== 'PUT' || !body || JSON.stringify(body).length > 8192) throw new Error('Invalid request');
    const paired = channel === 'wechat' && body.pairing ? wechatCredentials('local', body.pairing) : undefined;
    const settings = validateBotSettings(body, previous, channel, paired);
    if (!settings || !storage.isEncryptionAvailable()) throw new Error('Cannot save bot settings');
    const temp = join(home, randomUUID());
    await writeFile(temp, storage.encryptString(JSON.stringify(settings)), {mode: 0o600, flag: 'wx'});
    await rename(temp, file(channel));
    return {ok: true};
  };
}
