import { z } from 'zod';
import { lanMonitor, validRenewal, deviceRoot } from './vivi-vos-lan.mjs';
import { miniProviders } from './vivi-mini-providers.mjs';
import { isNetworkAccessBlocked, watchEnterprisePolicy } from '@openchamber/web/server/lib/enterprise-mode.js';
import { createSshSessions } from './vivi-vos-ssh.mjs';
import { createConnection } from 'node:net';
import { app, BrowserWindow, WebContentsView, clipboard, dialog, ipcMain, safeStorage, session } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { startAgentSkills } from './vivi-vos-skills.mjs';
import { startVosAsrBridge } from './vivi-vos-asr.mjs';
import { vosAppStatus, vosInstallOptions, vosLifecycleRequest, vosStoreSearch, vosTaskResult } from './vivi-vos-apps.mjs';
import { certFingerprint, vosOrigin, vosAccount, sidebarSignIn, vosRequest, vosAccess, sshTarget } from './vivi-vos-client.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = () => app.isPackaged ? app.getAppPath()
  : path.basename(moduleDir) === 'dist-bundle' ? path.dirname(moduleDir) : moduleDir;

const miniDir = () => app.isPackaged ? path.join(process.resourcesPath, 'miniskydive')
  : path.resolve(projectDir(), '../../scripts/miniskydive');
const managerPath = () => path.join(projectDir(), 'vivi-vos-hosts.html');
const file = () => path.join(app.getPath('userData'), 'vivi-vos-hosts.json');
const instances = new Map();
const contexts = new Map();
const panes = new WeakMap();
const owners = new WeakMap();
let agentSkills;
let mailModule;
let botModule;
const refreshMailPolicy = () => {
  if (isNetworkAccessBlocked()) botModule?.lock();
  mailModule?.setNetworkPolicy(isNetworkAccessBlocked);
  if (isNetworkAccessBlocked()) for (const pane of sidebarViews.values()) pane.close();
};
app.once('will-quit', watchEnterprisePolicy({onChange: refreshMailPolicy}));
let mailLocale = app.getLocale();
async function loadMail() {
  const directory = path.resolve(miniDir(),'../openmail');
  mailModule ??= await import(pathToFileURL(path.join(directory, 'bridge.mjs')).href);
  refreshMailPolicy();
  mailModule.updateLocale(mailLocale);
  return mailModule;
}
async function showOpenMail(locale, task) {
  if (isNetworkAccessBlocked()) throw new Error('Network access disabled');
  if (typeof locale === 'string') mailLocale = locale;
  if (task) return (await loadMail()).importCalendar(mailLocale, task);
  return (await loadMail()).show(mailLocale);
}
let ssh;
async function approveSsh(host, command) {
  const zh = app.getLocale().startsWith('zh');
  const {response} = await dialog.showMessageBox({
    type:'warning', message:zh ? '通过 SSH 执行以下命令？启动或重启可能影响服务。' : 'Run this SSH command? Starting or restarting can disrupt services.',
    detail: ['ssh '+sshTarget(host).join(' '), command, zh ? '结果会返回给当前请求的智能体。' : 'Output goes to the requesting agent.'].join('\n\n'),
    buttons:zh ? ['取消','仅执行一次'] : ['Cancel','Run once'],defaultId:0,cancelId:0,
  });
  return response === 1;
}

async function skillCall(host, route, options) {
  let token = await platformToken(host);
  if (route.startsWith('/app/com.ictrek.hybrag/')) {
    const response = await hostSession(host).fetch(host.origin + '/app/com.ictrek.hybrag/api/v1/auth/vos-token-exchange', {
      method: 'POST', redirect: 'error', headers: {authorization: 'Bearer '+token}, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('HybRAG authentication failed');
    token = (await response.json()).token;
    if (!token || typeof token !== 'string') throw new Error('HybRAG token unavailable');
  }
  return client(host,route,{...options,token});
}
async function approveSkill(host, id, operation) {
  const zh = app.getLocale().startsWith('zh');
  const { response } = await dialog.showMessageBox({
    type: operation ? 'warning' : 'question',
    message: operation ? {
      restart: zh ? '重启此应用？正在运行的任务可能中断。' : 'Restart this app? Running tasks may stop.',
      reconcile: zh ? '修复此应用的共享目录映射？' : 'Repair the exposed paths of this app?',
      'restart-p2p': zh ? '重启此 P2P 会话？连接将暂时中断。' : 'Restart this P2P session? Connectivity will be interrupted.',
    }[operation] : zh ? '允许本机会话访问此应用的数据？' : 'Allow this local session to access app data?',
    detail: [host.name,host.origin,host.username,id].join(' · '),
    buttons: zh ? ['取消','允许一次'] : ['Cancel','Allow once'], defaultId:0,cancelId:0,
  });
  return response === 1;
}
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
  void result.then(() => agentSkills?.refresh()).catch(() => {});
  return result;
}

function publicHosts(hosts) {
  return hosts.map(({ id, name, origin, username, pin, ...rest }) => ({ id, name, origin, username, pin, hasLogin:Boolean(username && rest.password), ...vosAccess(rest) }));
}

// Already-open views must also recognize renewals after a legacy pin is enrolled.
const enrolledRoots = new Map();
function configureCertificates(partition, host) {
  const key = host.id + ':' + host.pin;
  if (host.tlsRoot) enrolledRoots.set(key, host.tlsRoot);
  const hostname = new URL(host.origin).hostname;
  partition.setCertificateVerifyProc(host.pin ? (request, callback) => {
    if (request.hostname !== hostname) return callback(-3);
    const certificate = request.certificate?.data;
    const root = enrolledRoots.get(key);
    callback(typeof certificate === 'string' && (root ? validRenewal(certificate, hostname, root)
      : certFingerprint(certificate) === host.pin) ? 0 : -2);
  } : null);
}

function hostSession(host) {
  const partition = session.fromPartition('persist:vivi-vos-' + host.id + (host.sessionSuffix || ''));
  configureCertificates(partition, host);
  return partition;
}

async function loginData(host, partition) {
  if (!host.password || !safeStorage.isEncryptionAvailable()) throw new Error('Set a VOS username and password first.');
  const password = safeStorage.decryptString(Buffer.from(host.password, 'base64'));
  const response = await vosRequest(partition.fetch.bind(partition), host.origin, '/v1000/user/login', {
    json: { username: host.username, password, application: 'nas' },
  });
  return response.data;
}

async function login(host, partition) {
  const data = await loginData(host, partition);
  const token = data?.access_token;
  if (!token) throw new Error('VOS did not return an access token.');
  const expires = Number(data.expires_in);
  const lifetime = Number.isFinite(expires) && expires > 0 ? Math.min(240, expires / 2) : 120;
  return { token, until: Date.now() + lifetime * 1000 };
}

async function platformToken(host) {
  const cached = contexts.get(host.id);
  if (cached && cached.sessionSuffix === host.sessionSuffix && cached.until > Date.now()) return cached.token;
  const fresh = await login(host, hostSession(host));
  contexts.set(host.id, { ...fresh, sessionSuffix: host.sessionSuffix });
  return fresh.token;
}

function client(host, route, options) {
  const partition = hostSession(host);
  return vosRequest(partition.fetch.bind(partition), host.origin, route, options);
}

const reconnectWindow = new WeakMap();
function openRemote(host, route) {
  const key = host.id + ':' + route;
  const existing = instances.get(key);
  if (existing && !existing.isDestroyed()) { existing.focus(); return; }
  const win = new BrowserWindow({
    title: host.name,
    width: 1280, height: 840,
    webPreferences: {
      session: hostSession(host), contextIsolation: true, sandbox: true, nodeIntegration: false,
    },
  });
  instances.set(key, win);
  reconnectWindow.set(win, next => {
    const destination = new URL(route, next.origin);
    if (destination.origin !== next.origin || destination.username || destination.password) return;
    host = next;
    void win.loadURL(destination.href).catch(() => {});
  });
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

  win.on('closed', () => { instances.delete(key); });
  void win.loadURL(new URL(route, host.origin).href).catch(() => {
      if (!win.isDestroyed()) void dialog.showMessageBox(win, { message: 'Could not open ' + host.name, detail: 'Check its network and TLS certificate.' });
    });
}


const sidebarViews = new Map();
const sidebarRequests = new WeakMap();
const networkAllowed = () => !isNetworkAccessBlocked();
const lan = lanMonitor({
  load: loadHosts, commit: changeHosts, allowed: networkAllowed,
  onEnroll: hostSession,
  async onMove(host) {
    contexts.delete(host.id);
    ssh?.disconnect(host.id);
    await hostSession(host).closeAllConnections();
    try { await platformToken(host); } catch {  }
    void agentSkills?.refresh().catch(() => {});
    for (const [key, win] of instances) {
      if (key.startsWith(host.id + ':') && !win.isDestroyed()) reconnectWindow.get(win)?.(host);
    }
    for (const pane of [...sidebarViews.values()]) {
      if (pane.id === host.id) pane.reopen();
    }
  },
});
let discoveryTimer;
function monitorLan() {
  if (discoveryTimer) return;
  const refresh = () => {
    void loadHosts().then(hosts => hosts.length && lan.scan()).catch(() => {});
  };
  refresh();
  discoveryTimer = setInterval(refresh, 45000);
  discoveryTimer.unref();
}
app.once('before-quit', () => clearInterval(discoveryTimer));

async function vosSidebar(owner, input, language, manual = false, botTurn) {
  const {op, id, bounds, key} = input || {};
  const previous = sidebarViews.get(owner);
  if (op === 'close') {
    if (sidebarRequests.get(owner) === key) sidebarRequests.delete(owner);
    if (previous?.key === key) previous?.close();
    return;
  }
  if (!networkAllowed()) throw new Error('Network access is disabled');
  if (op === 'vivibot') {
    const root = path.dirname(miniDir());
    botModule ??= await import(pathToFileURL(path.join(root, 'vivibot', 'main.mjs')).href);
    return botModule.openBot(owner, language, networkAllowed, botTurn, {loadMail,loadHosts,platformToken,hostSession,vosSidebar,conflict:h=>lan.conflicts.has(h.id)});
  }
  if (op === 'list') {
    monitorLan();
    return (await loadHosts()).map(host => ({
      id:host.id, name:host.username ? host.name + ' · ' + host.username : host.name, origin:host.origin, conflict:lan.conflicts.has(host.id),
    }));
  }
  if (!['show','resize'].includes(op) || !z.string().min(1).safeParse(key).success ||
      ![bounds?.x,bounds?.y,bounds?.width,bounds?.height].every(Number.isFinite)) throw new Error('Invalid panel');
  const zoom = owner.webContents.getZoomFactor();
  const size = owner.getContentBounds();
  const x = Math.max(0, Math.round(bounds.x * zoom));
  const y = Math.max(0, Math.round(bounds.y * zoom));
  const rect = {x,y,width:Math.max(0,Math.min(size.width-x,Math.round(bounds.width*zoom))),
    height:Math.max(0,Math.min(size.height-y,Math.round(bounds.height*zoom)))};
  if (op === 'resize') {
    if (previous?.key === key) { previous.bounds = bounds; previous.view.setBounds(rect); }
    return;
  }
  if (!z.string().safeParse(id).success) throw new Error('Invalid host');
  sidebarRequests.set(owner, key);
  let host, snapshot;
  do {
    snapshot = writes;
    host = id ? (await loadHosts()).find(item => item.id === id) : null;
  } while (snapshot !== writes);
  if (id && !host) throw new Error('Unknown host');
  if (owner.isDestroyed() || sidebarRequests.get(owner) !== key) return;
  sidebarViews.get(owner)?.close();

  const locale = String(language || app.getLocale());
  // A web login must never inherit cookies or storage from another account.
  const web = host && session.fromPartition('vivi-sidebar-' + randomUUID(), { cache:false });
  if (web) configureCertificates(web, host);
  const view = new WebContentsView({webPreferences:{
    contextIsolation:true, sandbox:true, nodeIntegration:false,
    ...(host ? { session:web, backgroundThrottling:false } : {
      preload:path.join(projectDir(),'vivi-vos-hosts-preload.cjs'),
      additionalArguments:[locale.startsWith('zh') ? '--vivi-language=zh' : '--vivi-language=en'],
    }),
  }});
  const wc = view.webContents;
  const parent = owner.webContents;
  const origin = host?.origin;
  const current = () => !owner.isDestroyed() && !wc.isDestroyed() &&
    sidebarRequests.get(owner) === key && sidebarViews.get(owner)?.view === view;
  function close() {
    if (sidebarViews.get(owner)?.view !== view) return;
    sidebarViews.delete(owner);
    owner.off('closed',close);
    parent.off('did-start-navigation',navigate);
    parent.off('render-process-gone',close);
    if (!owner.isDestroyed()) owner.contentView.removeChildView(view);
    owners.delete(wc);
    if (!wc.isDestroyed()) wc.close();
    if (web) {
      web.setCertificateVerifyProc(null);
      void Promise.allSettled([web.closeAllConnections(), web.clearStorageData()]);
    }
  }
  function navigate(event) {
    if (event.isMainFrame && !event.isSameDocument) close();
  }
  function reopen(manualLogin = false) {
    if (!current()) return;
    const latest = sidebarViews.get(owner).bounds;
    close();
    void vosSidebar(owner, {op:'show', id, bounds:latest, key}, locale, manualLogin).catch(() => {});
  }
  async function open() {
    try {
      await wc.loadURL(origin + '/');
    } catch {
      if (current()) {
        view.setVisible(true);
        void dialog.showMessageBox(owner, {type:'warning', message:locale.startsWith('zh')
          ? '无法打开 VOS，请检查网络连接和主机证书。' : 'Cannot open VOS. Check the network and host certificate.'});
      }
      return;
    }
    if (!current()) return;
    if (!manual && host.username && host.password) {
      let timer;
      try {
        const url = new URL(wc.getURL());
        if (url.origin !== origin || url.pathname !== '/' || url.username || url.password) throw new Error();
        const data = await loginData(host, web);
        if (!current()) return;
        const signedIn = await Promise.race([
          wc.executeJavaScript(sidebarSignIn(origin, host.username, data)),
          new Promise(resolve => { timer = setTimeout(() => resolve(false), 16000); }),
        ]);
        if (!signedIn) throw new Error();
      } catch {
        // A partial sign-in might already have written tokens. Start clean
        // and never loop on invalid credentials or an unsupported web client.
        reopen(true);
        return;
      } finally {
        clearTimeout(timer);
      }
    }
    if (current()) {
      view.setVisible(true);
      wc.setBackgroundThrottling(true);
    }
  }
  sidebarViews.set(owner,{id,key,view,close,reopen,bounds});
  owner.once('closed',close);
  parent.on('did-start-navigation',navigate);
  parent.once('render-process-gone',close);
  wc.once('destroyed',close);
  wc.setWindowOpenHandler(() => ({action:'deny'}));
  const guard = (event, url) => {
    try {
      const next = new URL(url);
      if (!origin || next.origin !== origin || next.username || next.password) event.preventDefault();
    } catch { event.preventDefault(); }
  };
  wc.on('will-navigate',guard);
  wc.on('will-redirect',guard);
  if (host) view.setVisible(false);
  owner.contentView.addChildView(view);
  view.setBounds(rect);
  if (host) void open();
  else {
    owners.set(wc, owner);
    await wc.loadFile(managerPath());
  }
}

ipcMain.handle('vivi:vos-hosts', async (event, command, data = {}) => {
  const manager = owners.get(event.sender);
  if (!manager || manager.isDestroyed() || !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== pathToFileURL(managerPath()).href) {
    throw new Error('VOS host settings are available only in the desktop manager.');
  }
  const hosts = await loadHosts();
  if (command === 'ssh-choose-key') {
    const { canceled, filePaths } = await dialog.showOpenDialog(manager, {
      defaultPath: path.join(app.getPath('home'), '.ssh'),
      properties: ['openFile', 'showHiddenFiles'],
    });
    if (canceled || !filePaths.length) return null;
    return { key: filePaths[0], name: path.basename(filePaths[0]) };
  }
  if (command === 'discover') {
    const found = await lan.scan();
    const saved = await loadHosts();
    return found.flatMap(item => {
      const known = saved.filter(host => host.lanDevice === item.device || new URL(host.origin).hostname === item.address);
      const conflict = known.some(host => lan.conflicts.has(host.id));
      return known.length && !conflict ? [] : [{ ...item, conflict }];
    });
  }
  if (command === 'list') return publicHosts(hosts);
  if (command === 'save') {
    const origin = vosOrigin(data.origin, data.webPort);
    const name = String(data.name || new URL(origin).hostname).trim().slice(0, 100);
    const username = String(data.username ?? '').trim().slice(0, 200);
    const pin = String(data.pin ?? '').replace(/[:\s]/g, '').toLowerCase();
    if (pin && !/^[0-9a-f]{64}$/.test(pin)) throw new Error('Enter a SHA-256 certificate fingerprint.');
    const password = String(data.password ?? '');
    if (password.length > 1024 || !username) throw new Error('Enter valid VOS credentials.');
    if (password && !safeStorage.isEncryptionAvailable()) throw new Error('The operating-system credential store is unavailable.');
    let previous;
    let updated;
    let fresh;
    const next = await changeHosts(async (items) => {
      const existing = vosAccount(items, origin, username, password, data.editId);
      previous = existing;
      updated = {
        lanDevice: lan.deviceAt(origin) || (existing?.origin === origin ? existing.lanDevice : undefined),
        id: existing?.id || randomUUID(), name, origin, username, pin, ...vosAccess(data),
        password: password ? safeStorage.encryptString(password).toString('base64') : existing?.password,
      };
      if (!updated.password) throw new Error('Enter valid VOS credentials.');
      if (existing?.pin && !pin) updated.pin = existing.pin;
      if (existing?.pin && existing.pin !== updated.pin && !password) throw new Error('VOS_PIN_REENTER_PASSWORD');
      if (existing?.pin === updated.pin) updated.tlsRoot = existing?.tlsRoot;
      const validation = session.fromPartition('vivi-vos-validation-' + randomUUID());
      let observed, renewed, current;
      validation.setCertificateVerifyProc((request, callback) => {
        if (request.hostname !== new URL(origin).hostname || !request.certificate?.data) return callback(-3);
        observed = certFingerprint(request.certificate.data);
        renewed = validRenewal(request.certificate.data, request.hostname, updated.tlsRoot);
        current = request.certificate.validStart * 1000 <= Date.now() && Date.now() < request.certificate.validExpiry * 1000;
        if (updated.pin) return callback((updated.tlsRoot ? renewed : observed === updated.pin) ? 0 : -2);
        callback(-3);
      });
      try {
        // Establish trust with a credential-free request before attempting login.
        await vosRequest(validation.fetch.bind(validation), origin, '/ping', { expectJson: false });
        fresh = await login(updated, validation);
        if (!updated.pin && observed && updated.lanDevice) updated.pin = observed;
      } catch (error) {
        if (observed && updated.pin && observed !== updated.pin && !renewed) {
          if (!current || !data.editId || updated.pin !== existing?.pin) throw new Error('VOS_CERT_CHANGED');
          if (!password) throw new Error('VOS_PIN_REENTER_PASSWORD');
          throw Object.assign(new Error('VOS_CERT_CONFIRM'), { origin, observed });
        }
        if (observed && !updated.pin && /ERR_CERT_(AUTHORITY_INVALID|COMMON_NAME_INVALID)/.test(error.message)) {
          throw Object.assign(new Error('VOS_CERT_CONFIRM'), { origin, observed });
        }
        throw error;
      } finally {
        validation.setCertificateVerifyProc(null);
        await validation.closeAllConnections();
        await validation.clearStorageData();
      }
      updated.sessionSuffix = existing && (existing.pin !== updated.pin || existing.username !== username)
        ? '-' + randomUUID() : existing?.sessionSuffix;
      updated.tlsRoot ??= await deviceRoot(updated);
      return [...items.filter((item) => item.id !== updated.id), updated];
    }).catch((error) => {
      if (error.message === 'VOS_CERT_CONFIRM') return { origin: error.origin, fingerprint: error.observed };
      throw error;
    });
    if (!Array.isArray(next)) return next;
    if (previous && previous.sessionSuffix !== updated.sessionSuffix) {
      for (const [key, win] of instances) if (key.startsWith(previous.id + ':')) win.destroy();
      for (const pane of [...sidebarViews.values()]) if (pane.id === previous.id) pane.reopen();
      const old = hostSession(previous);
      await old.closeAllConnections();
      await old.clearStorageData();
    }
    ssh?.disconnect(updated.id);
    lan.conflicts.delete(updated.id);
    contexts.delete(updated.id);
    void agentSkills?.refresh().catch(()=>{});
    if (fresh) contexts.set(updated.id, { ...fresh, sessionSuffix: updated.sessionSuffix });
    hostSession(updated);
    return { hosts: publicHosts(next), savedId: updated.id };
  }
  const host = hosts.find((item) => item.id === data.id);
  if (!host) throw new Error('VOS host was removed.');
  if (command === 'ssh-connect') {
    if (!ssh || !host.sshUser || !host.username || !host.password) return false;
    return ssh.connect(host, {key:data.key,password:data.password});
  }
  if (command === 'ssh-disconnect') return ssh?.disconnect(host.id);
  if (command === 'copy-ssh') {
    clipboard.writeText(['ssh', ...sshTarget(host)].join(' '));
    return;
  }
  if (command === 'check-access') {
    const remote = new URL(host.origin);
    const {sshPort,debugPort} = vosAccess(host);
    if (data.kind === 'debug') {
      const endpoint = new URL('http://' + remote.hostname + ':' + debugPort + '/ping');
      const response = await fetch(endpoint, {redirect:'error',credentials:'omit',signal:AbortSignal.timeout(4000)}).catch(()=>null);
      await response?.body?.cancel();
      return Boolean(response?.ok);
    }
    if (data.kind !== 'ssh') return false;
    return new Promise(resolve => {
      const socket = createConnection({host:remote.hostname.replace(/^\[|\]$/g,''),port:sshPort});
      const finish = ok => { clearTimeout(timer); socket.destroy(); resolve(ok); };
      const timer = setTimeout(() => finish(false),4000);
      socket.once('error',()=>finish(false));
      socket.once('end',()=>finish(false));
      let banner = '';
      socket.on('data', chunk => {
        banner += chunk.toString('ascii');
        if (banner.includes('\n') || banner.length > 255) finish(banner.startsWith('SSH-'));
      });
    });
  }
  if (command === 'delete') {
    for (const pane of sidebarViews.values()) if (pane.id === host.id) pane.close();
    for (const [key, win] of instances) if (key.startsWith(host.id + ':')) win.close();
    ssh?.disconnect(host.id);
    contexts.delete(host.id);
    await hostSession(host).clearStorageData();
    return publicHosts(await changeHosts((items) => items.filter((item) => item.id !== host.id)));
  }
  if (command === 'refresh-skills') return agentSkills?.refresh();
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
  const call = async (route, options) => client(host, route, { ...options, token: await platformToken(host) });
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
      detail: [host.username, host.origin, data.action === 'uninstall'
        ? (localized ? '卸载将保留应用的持久化数据。' : 'Uninstalling keeps the app’s persistent data.')
        : data.version].filter(Boolean).join(' · '),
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

// Keep the credential form in a sandboxed child view. The chat renderer can
// position the pane but never receives its inputs or the privileged host API.
let controlModule;
export function updateControlLocale(locale) {
  mailLocale = locale;
  mailModule?.updateLocale(locale);
  botModule?.updateLocale(locale);
  controlModule?.updateLocale(locale);
}

export function desktopVosSettings(owner, {action, locale, bounds, id, theme, mini, task}, handle, botTurn) {
  if (action === 'sidebar') return vosSidebar(owner, task, locale, false, botTurn);
  if (action === 'openmail') return showOpenMail(locale, task);
  const current = panes.get(owner);
  if (action === 'detach') {
    if (current?.id === id) current.close();
    return;
  }
  if (action !== 'layout' || !z.string().safeParse(id).success || !id ||
      ![bounds?.x,bounds?.y,bounds?.width,bounds?.height].every(Number.isFinite)) {
    throw new Error('Invalid settings layout');
  }
  const zoom = owner.webContents.getZoomFactor();
  const size = owner.getContentBounds();
  const x = Math.max(0, Math.round(bounds.x * zoom));
  const y = Math.max(0, Math.round(bounds.y * zoom));
  const width = Math.min(size.width - x, Math.round(bounds.width * zoom));
  const height = Math.min(size.height - y, Math.round(bounds.height * zoom));
  if (width <= 0 || height <= 0) {
    if (current?.id === id) current.view.setVisible(false);
    return;
  }
  if (current?.id === id) {
    current.view.setBounds({x,y,width,height});
    current.view.setVisible(true);
    return;
  }
  current?.close();
  const view = new WebContentsView({webPreferences:{
    preload: mini ? path.join(miniDir(), 'preload.cjs') : path.join(projectDir(), 'vivi-vos-hosts-preload.cjs'),
    additionalArguments: ['--vivi-language=' + (mini ? locale || 'en' : locale?.startsWith('zh') ? 'zh' : 'en'),
      '--vivi-theme=' + (theme === 'dark' ? 'dark' : 'light')],
    contextIsolation:true, sandbox:true, nodeIntegration:false,
  }});
  const wc = view.webContents;
  const parent = owner.webContents;
  const navigate = (_event, _url, inPlace, mainFrame) => { if ((_event.isMainFrame ?? mainFrame) && !(_event.isSameDocument ?? inPlace)) close(); };
  function close() {
    if (panes.get(owner)?.view !== view) return;
    panes.delete(owner);
    owners.delete(wc);
    parent.off('did-start-navigation',navigate);
    parent.off('render-process-gone',close);
    owner.off('closed',close);
    if (!owner.isDestroyed()) owner.contentView.removeChildView(view);
    if (!wc.isDestroyed()) wc.close();
  }
  panes.set(owner,{id,view,close});
  owners.set(wc,owner);
  owner.once('closed',close);
  parent.on('did-start-navigation',navigate);
  parent.once('render-process-gone',close);
  wc.setWindowOpenHandler(() => ({action:'deny'}));
  wc.on('will-navigate', event => event.preventDefault());
  wc.on('before-input-event', (event,input) => {
    if (input.type !== 'keyDown' || input.key !== 'Escape') return;
    void wc.executeJavaScript('Boolean(document.querySelector("dialog[open]"))').then(open => {
      if (!open && owners.has(wc)) {
        parent.focus();
        parent.sendInputEvent({type:'keyDown',keyCode:'Escape'});
        parent.sendInputEvent({type:'keyUp',keyCode:'Escape'});
      }
    }).catch(() => {});
  });
  owner.contentView.addChildView(view);
  view.setBounds({x,y,width,height});
  if (mini) {
    const entry = pathToFileURL(path.join(miniDir(), 'main.mjs')).href;
    return import(entry).then(module => {
      if (wc.isDestroyed()) return;
      controlModule = module;
      module.updateLocale(locale || 'en');
      return module.attachMini(wc, asrBridge, undefined, isNetworkAccessBlocked,
        selection => handle?.miniProviders ? handle.miniProviders(selection) : miniProviders(selection));
    }).catch(error => { close(); throw error; });
  }
  return wc.loadFile(managerPath()).catch(error => { close(); throw error; });
}

let asrBridge;

export async function configureVosAsr(options) {
  if (asrBridge) return;
  ssh = createSshSessions(options);
  const runtime = app.isPackaged ? path.join(process.resourcesPath, 'vivi-agent') : path.resolve(projectDir(), '../../ictrek.app/runtime');
  agentSkills = await startAgentSkills({
    mail: (await loadMail()).mailBridge(isNetworkAccessBlocked),
    root:path.join(app.getPath('userData'),'vivi-agent'), reimbursement:path.join(runtime,'skills','reimbursement'),
    reservedPorts:options.reservedPorts, computerUse:options.computerUse, blocked:options.blocked,
    hosts:loadHosts, call:skillCall, approve:approveSkill, approveRepair:approveSkill, ssh, approveSsh,
  }).catch(() => undefined);
  if (agentSkills?.pluginDir) process.env.OPENCHAMBER_VIVI_CUA_PLUGIN = agentSkills.pluginDir;
  void agentSkills?.refresh().catch(() => {});
  asrBridge = await startVosAsrBridge({
    reservedPorts:options.reservedPorts,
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
