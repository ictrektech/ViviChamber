import { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, session } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { startVosAsrBridge } from './vivi-vos-asr.mjs';
import { vosAppId, vosAppStatus, vosInstallOptions, vosLifecycleRequest, vosStoreSearch, vosTaskResult } from './vivi-vos-apps.mjs';
import { certFingerprint, vosOAuthRequest, vosOrigin, vosRequest, workspaceApp, workspacePath } from './vivi-vos-client.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = () => app.isPackaged ? app.getAppPath()
  : path.basename(moduleDir) === 'dist-bundle' ? path.dirname(moduleDir) : moduleDir;
const workspaceWindows = new Map();
const managerPath = () => path.join(projectDir(), 'vivi-vos-hosts.html');
const file = () => path.join(app.getPath('userData'), 'vivi-vos-hosts.json');
const instances = new Map();
const contexts = new Map();
let manager;
let writes = Promise.resolve();

async function loadHosts() {
  await writes;
  try { return JSON.parse(await fs.readFile(file(), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

function changeHosts(change) {
  const result = writes.then(async () => {
    let hosts = [];
    try { hosts = JSON.parse(await fs.readFile(file(), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const next = await change(hosts);
    const tmp = file() + '.' + randomUUID();
    try {
      await fs.writeFile(tmp, JSON.stringify(next, null, 2), { mode: 0o600, flag: 'wx' });
      await fs.rename(tmp, file());
    } finally {
      await fs.rm(tmp, { force: true });
    }
    return next;
  });
  writes = result.catch(() => {});
  return result;
}

function publicHosts(hosts) {
  return hosts.map(({ id, name, origin, username, pin }) => ({ id, name, origin, username, pin }));
}

function configureCertificates(partition, host) {
  const hostname = new URL(host.origin).hostname;
  partition.setCertificateVerifyProc(host.pin ? (request, callback) => {
    if (request.hostname !== hostname) return callback(-3);
    const certificate = request.certificate?.data;
    callback(typeof certificate === 'string' && certFingerprint(certificate) === host.pin ? 0 : -2);
  } : null);
}

function hostSession(host) {
  const partition = session.fromPartition('persist:vivi-vos-' + host.id);
  configureCertificates(partition, host);
  partition.webRequest.onBeforeSendHeaders({ urls: [host.origin + workspacePath + '*'] }, (details, callback) => {
    if (details.resourceType === 'mainFrame' && workspaceWindows.get(details.webContentsId)?.id === host.id) {
      const headers = details.requestHeaders;
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'sec-fetch-dest') delete headers[key];
      }
      headers['Sec-Fetch-Dest'] = 'iframe';
    }
    callback({ requestHeaders: details.requestHeaders });
  });
  return partition;
}

async function login(host, partition) {
  if (!host.password || !safeStorage.isEncryptionAvailable()) throw new Error('Set a VOS username and password first.');
  const password = safeStorage.decryptString(Buffer.from(host.password, 'base64'));
  const response = await vosRequest(partition.fetch.bind(partition), host.origin, '/v1000/user/login', {
    json: { username: host.username, password, application: 'nas' },
  });
  const token = response?.data?.access_token;
  if (!token) throw new Error('VOS did not return an access token.');
  const expires = Number(response.data.expires_in);
  const lifetime = Number.isFinite(expires) && expires > 0 ? Math.min(240, expires / 2) : 120;
  return { token, until: Date.now() + lifetime * 1000 };
}

async function platformToken(host) {
  const cached = contexts.get(host.id);
  if (cached && cached.until > Date.now()) return cached.token;
  const fresh = await login(host, hostSession(host));
  contexts.set(host.id, fresh);
  return fresh.token;
}

function client(host, route, options) {
  const partition = hostSession(host);
  return vosRequest(partition.fetch.bind(partition), host.origin, route, options);
}

function openRemote(host, route, workspace = false) {
  const key = host.id + ':' + route;
  const existing = instances.get(key);
  if (existing && !existing.isDestroyed()) { existing.focus(); return; }
  const win = new BrowserWindow({
    title: host.name,
    width: 1280, height: 840,
    webPreferences: {
      session: hostSession(host), contextIsolation: true, sandbox: true, nodeIntegration: false,
      ...(workspace ? { preload: path.join(projectDir(), 'vivi-vos-workspace-preload.cjs') } : {}),
    },
  });
  instances.set(key, win);
  if (workspace) workspaceWindows.set(win.webContents.id, host);
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.origin === host.origin && !target.username && !target.password) {
        void win.loadURL(target.href);
      }
    } catch { /* ignore invalid destinations */ }
    return { action: 'deny' };
  });
  const sameOrigin = (event, url) => {
    try { if (new URL(url).origin !== host.origin) event.preventDefault(); }
    catch { event.preventDefault(); }
  };
  win.webContents.on('will-navigate', sameOrigin);
  win.webContents.on('will-redirect', sameOrigin);
  const webId = win.webContents.id;
  win.on('closed', () => { instances.delete(key); workspaceWindows.delete(webId); });
  void win.loadURL(new URL(route, host.origin).href, workspace
    ? { extraHeaders: 'Sec-Fetch-Dest: iframe\n' } : {}).catch(() => {
      if (!win.isDestroyed()) void dialog.showMessageBox(win, { message: 'Could not open ' + host.name, detail: 'Check its network and TLS certificate.' });
    });
}

ipcMain.handle('vivi:vos-oauth', async (event, kind, request) => {
  const host = workspaceWindows.get(event.sender.id);
  if (!host || event.senderFrame !== event.sender.mainFrame || !event.senderFrame) throw new Error('Unknown VOS workspace.');
  const url = new URL(event.senderFrame.url);
  if (url.origin !== host.origin || url.pathname !== workspacePath) throw new Error('Unknown VOS workspace origin.');
  if (kind === 'locale') return { locale: app.getLocale() };
  const validated = vosOAuthRequest(request, kind);
  if (kind === 'token') {
    const reply = await client(host, '/v1000/oauth2/token', { form: validated });
    return reply.data?.access_token ? reply.data : reply;
  }
  const reply = await client(host, '/v1000/oauth2/authorize/confirm', { token: await platformToken(host), json: validated });
  const result = new URL(reply?.data?.redirect_url);
  if (result.origin !== 'https://app.vos-platform.internal' || result.pathname !== '/callback' ||
      result.searchParams.get('state') !== validated.state || !result.searchParams.get('code')) {
    throw new Error('VOS returned an invalid authorization callback.');
  }
  return { state: validated.state, code: result.searchParams.get('code') };
});

ipcMain.handle('vivi:vos-hosts', async (event, command, data = {}) => {
  if (!manager || event.sender !== manager.webContents || !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(managerPath()).href) {
    throw new Error('VOS host settings are available only in the desktop manager.');
  }
  const hosts = await loadHosts();
  if (command === 'list') return publicHosts(hosts);
  if (command === 'save') {
    const origin = vosOrigin(data.origin);
    const name = String(data.name || new URL(origin).hostname).trim().slice(0, 100);
    const username = String(data.username ?? '').trim().slice(0, 200);
    const pin = String(data.pin ?? '').replace(/[:\s]/g, '').toLowerCase();
    if (pin && !/^[0-9a-f]{64}$/.test(pin)) throw new Error('Enter a SHA-256 certificate fingerprint.');
    const password = String(data.password ?? '');
    if (password.length > 1024 || (password && !username)) throw new Error('Enter valid VOS credentials.');
    if (password && !safeStorage.isEncryptionAvailable()) throw new Error('The operating-system credential store is unavailable.');
    let updated;
    let fresh;
    const next = await changeHosts(async (items) => {
      const existing = items.find((host) => host.origin === origin && host.username === username);
      updated = {
        id: existing?.id || randomUUID(), name, origin, username, pin,
        password: password ? safeStorage.encryptString(password).toString('base64') : existing?.password,
      };
      if (existing?.pin && !pin) updated.pin = existing.pin;
      const validation = session.fromPartition('vivi-vos-validation-' + randomUUID());
      let observed;
      validation.setCertificateVerifyProc((request, callback) => {
        if (request.hostname !== new URL(origin).hostname || !request.certificate?.data) return callback(-3);
        observed = certFingerprint(request.certificate.data);
        if (updated.pin) return callback(observed === updated.pin ? 0 : -2);
        callback(-3);
      });
      try {
        // Establish trust with a credential-free request before attempting login.
        await vosRequest(validation.fetch.bind(validation), origin, '/ping', { expectJson: false });
        if (updated.password) fresh = await login(updated, validation);
      } catch (error) {
        if (observed && updated.pin && observed !== updated.pin) throw new Error('VOS_CERT_CHANGED');
        if (observed && !updated.pin && /ERR_CERT_(AUTHORITY_INVALID|COMMON_NAME_INVALID)/.test(error.message)) {
          throw Object.assign(new Error('VOS_CERT_CONFIRM'), { origin, observed });
        }
        throw error;
      } finally {
        validation.setCertificateVerifyProc(null);
        await validation.closeAllConnections();
        await validation.clearStorageData();
      }
      return [...items.filter((item) => item.id !== updated.id), updated];
    }).catch((error) => {
      if (error.message === 'VOS_CERT_CONFIRM') return { origin: error.origin, fingerprint: error.observed };
      throw error;
    });
    if (!Array.isArray(next)) return next;
    contexts.delete(updated.id);
    if (fresh) contexts.set(updated.id, fresh);
    for (const [id, active] of workspaceWindows) {
      if (active.id === updated.id) workspaceWindows.set(id, updated);
    }
    hostSession(updated);
    return publicHosts(next);
  }
  const host = hosts.find((item) => item.id === data.id);
  if (!host) throw new Error('VOS host was removed.');
  if (command === 'delete') {
    for (const [key, win] of instances) if (key.startsWith(host.id + ':')) win.close();
    contexts.delete(host.id);
    await hostSession(host).clearStorageData();
    return publicHosts(await changeHosts((items) => items.filter((item) => item.id !== host.id)));
  }
  if (command === 'probe') {
    await client(host, '/ping', { expectJson: false });
    if (!host.password) return { online: true, apps: [], models: [], signedIn: false };
    const token = await platformToken(host);
    const response = await client(host, '/v1000/app/list?page_num=1&page_size=200', { token });
    const items = Array.isArray(response.data) ? response.data : response.data?.data;
    if (!Array.isArray(items)) throw new Error('Unexpected VOS app list response.');
    const apps = items.filter((item) =>
      /^[a-zA-Z0-9._-]{1,150}$/.test(item.app_id) && item.state !== 'uninstalled'
    ).map(({ app_id, name, version, state }) => ({ id: app_id, name, version, state }));
    let models = [];
    let catalogError = '';
    try {
      const response = await client(host, '/api/com.ictrek.v-scheduler/api/v1/models', { token });
      const catalog = response.models ?? response.data?.models ?? response.data;
      if (!Array.isArray(catalog)) throw new Error('Unexpected V-Scheduler catalog response.');
      models = catalog;
    } catch (error) { catalogError = error.message; }
    return { online: true, signedIn: true, apps, models, catalogError };
  }
  if (command === 'portal') return openRemote(host, '/');
  if (['workspace', 'bots', 'diagnostics'].includes(command)) {
    return openHostPage(host, command);
  }
  const call = async (route, options) => client(host, route, { ...options, token: await platformToken(host) });
  if (command === 'diagnostic-prompt') {
    const id = vosAppId(data.appId);
    const prompt = app.getLocale().startsWith('zh')
      ? `排查这台 VOS 上的应用 ${id}。先用 vos_diagnostics 读取应用状态、工作流阶段和应用日志，再区分平台、容器、依赖服务和应用自身问题。报告证据、影响和最小修复方案。需要变更时，生成待确认的修复提案。`
      : `Diagnose ${id} on this VOS host. Use vos_diagnostics to inspect app state, workflow progress, and logs. Identify whether the fault is in VOS, containers, dependencies, or the app. Report evidence, impact, and the smallest repair. Propose any change for confirmation.`;
    clipboard.writeText(prompt);
    return;
  }
  if (command === 'app-status') return vosAppStatus(call, data.appId);
  if (command === 'store') return vosStoreSearch(call, data.keyword);
  if (command === 'install-options') return vosInstallOptions(call, data);
  if (command === 'lifecycle') {
    const operation = vosLifecycleRequest(data.action, data);
    if (data.action === 'install' || data.action === 'upgrade') {
      const { volume_id: _, ...selection } = operation.json;
      const reply = await call('/v1000/app-store/check_compatibility', { json: selection });
      if (reply.data?.compatible === false) throw new Error('The selected release or profile is incompatible with this VOS host.');
    }
    const localized = app.getLocale().startsWith('zh');
    const actions = { restart: ['Restart', '重启'], install: ['Install', '安装'], upgrade: ['Upgrade', '升级'], uninstall: ['Uninstall', '卸载'] };
    const label = actions[data.action][localized ? 1 : 0];
    const { response } = await dialog.showMessageBox(manager, {
      type: 'warning', message: localized ? `在 ${host.name} 上${label} ${data.appId}？` : `${label} ${data.appId} on ${host.name}?`,
      detail: data.action === 'uninstall'
        ? (localized ? '卸载将保留应用的持久化数据。' : 'Uninstalling keeps the app’s persistent data.')
        : data.version ? `${host.origin} · ${data.version}` : host.origin,
      buttons: [localized ? '取消' : 'Cancel', label], defaultId: 0, cancelId: 0,
    });
    if (response !== 1) return null;
    return (await call(operation.path, { json: operation.json })).data;
  }
  if (command === 'task') {
    const taskId = String(data.taskId ?? '');
    if (!/^[a-zA-Z0-9_-]{1,150}$/.test(taskId)) throw new Error('Invalid VOS task ID.');
    const response = await call('/v1000/async-task/get?task_id=' + encodeURIComponent(taskId));
    return vosTaskResult(response.data);
  }
  throw new Error('Unknown VOS hosts command.');
});

function openHostPage(host, command) {
  const settings = { bots: '?settings=im-bot', diagnostics: '?settings=vos-diagnostics' }[command] ?? '';
  const route = host.password ? workspacePath + settings : '/#/app/app-drawer/' + workspaceApp + '/openchamber';
  return openRemote(host, route, Boolean(host.password));
}

export async function desktopVosSettings({ action, locale, id }) {
  if (action === 'manage') return showVosHosts(locale);
  const hosts = await loadHosts();
  if (action === 'list') return hosts.map(({ id, name, username, origin }) => ({ id, name, username, origin }));
  const host = hosts.find((item) => item.id === id);
  if (!host || (!host.password && action !== 'workspace')) throw new Error('VOS_LOGIN_REQUIRED');
  if (!['bots', 'diagnostics', 'workspace'].includes(action)) throw new Error('Unknown VOS action');
  return openHostPage(host, action);
}

export function showVosHosts(locale = app.getLocale()) {
  if (manager && !manager.isDestroyed()) { manager.focus(); return; }
  manager = new BrowserWindow({
    title: 'ViviChamber · VOS',
    width: 930, height: 765, minWidth: 650, minHeight: 520, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(projectDir(), 'vivi-vos-hosts-preload.cjs'),
      additionalArguments: ['--vivi-language=' + (locale.startsWith('zh') ? 'zh' : 'en')],
      contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  manager.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  manager.webContents.on('will-navigate', (event) => event.preventDefault());
  manager.on('closed', () => { manager = undefined; });
  void manager.loadFile(managerPath());
}

let asrBridge;

export async function configureVosAsr() {
  if (asrBridge) return;
  asrBridge = await startVosAsrBridge({
    hosts: loadHosts,
    async request(host, route, { method = 'GET', body, headers, signal } = {}) {
      const token = await platformToken(host);
      return hostSession(host).fetch(new URL(route, host.origin).href, {
        method, body, headers: { ...headers, authorization: 'Bearer ' + token },
        redirect: 'error', signal: AbortSignal.any([...(signal ? [signal] : []),
          AbortSignal.timeout(method === 'GET' ? 5000 : 300000)]),
      });
    },
  });
  const configPath = path.join(app.getPath('userData'), 'vivi-vos-asr.json');
  const temp = configPath + '.' + randomUUID();
  try {
    await fs.writeFile(temp, JSON.stringify({ origin: asrBridge.origin, key: asrBridge.key }), { mode: 0o600, flag: 'wx' });
    await fs.rename(temp, configPath);
  } catch (error) {
    asrBridge.close();
    asrBridge = undefined;
    throw error;
  } finally {
    await fs.rm(temp, { force: true });
  }
  process.env.OPENCHAMBER_VIVI_ASR_FILE = configPath;
}
