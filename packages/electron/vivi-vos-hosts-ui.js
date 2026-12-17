const chinese = window.viviVos.chinese;
document.documentElement.lang = chinese ? 'zh-CN' : 'en';
const t = (en, zh) => chinese ? zh : en;
const byId = (id) => document.getElementById(id);
const form = byId('host-form');
const filter = byId('filter');
const notice = byId('notice');
const list = byId('hosts');
const save = byId('save-button');
for (const [id, en, zh] of [
  ['title', 'VOS hosts', 'VOS 主机'], ['add-title', 'Add or update a host', '添加或更新主机'],
  ['address-label', 'IP address or HTTPS URL', 'IP 地址或 HTTPS URL'], ['name-label', 'Name', '名称'],
  ['user-label', 'VOS username', 'VOS 用户名'], ['password-label', 'VOS password', 'VOS 密码'],
  ['tls-label', 'Custom VOS certificate', '自定义 VOS 证书'], ['pin-label', 'Certificate SHA-256 fingerprint', '证书 SHA-256 指纹'],
  ['save-button', 'Connect', '连接'], ['hosts-title', 'Connected hosts', '已配置的主机'],
  ['filter-label', 'Find a host, app, or model', '查找主机、应用或模型'],
]) byId(id).textContent = t(en, zh);

let hosts = [];
const status = new Map();
const tasks = new Map();
const locale = chinese ? 'zh-CN' : 'en';
const request = (command, payload) => window.viviVos.request(command, payload);

function localized(value, fallback) {
  if (typeof value === 'string') return value;
  return value?.[locale] || value?.en || Object.values(value || {}).find((label) => typeof label === 'string') || fallback;
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function action(label, onClick) {
  const button = element('button', label);
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    try { await onClick(); }
    catch (error) { (operationPanel.open ? byId('operation-status') : notice).textContent = error.message; }
    finally { button.disabled = false; }
  });
  return button;
}

function itemName(app) {
  return localized(app.name, app.id);
}

function modelName(model) {
  return model.name || model.qualified || model.id || model.model_id || model.model || t('Unnamed model', '未命名模型');
}

function connectionError(error) {
  const message = error.message.replace(/^Error invoking remote method .*?: Error: /, '');
  if (message.includes('Enter a SHA-256')) return t('Enter a valid SHA-256 fingerprint.', '请输入有效的 SHA-256 证书指纹。');
  if (/VOS_CERT_CHANGED|ERR_CERT/.test(message)) {
    return t('Certificate verification failed. Check the host address and saved fingerprint.', '证书校验失败。请核对主机地址和已保存的指纹，证书变更后请先向管理员确认。');
  }
  if (/VOS HTTP 40[13]|VOS error/.test(message)) return t('Check the VOS account, password and permissions.', '请检查 VOS 账号、密码和权限。');
  if (/net::|timeout/i.test(message)) return t('Cannot reach this host. Check the address, port and network.', '无法连接主机，请检查地址、端口和网络。');
  return message;
}

async function confirmCertificate({ origin, fingerprint }) {
  const dialog = byId('trust');
  byId('trust-title').textContent = t('Trust this VOS certificate?', '信任这台 VOS 主机的证书？');
  byId('trust-origin').textContent = origin + ' · SHA-256';
  byId('fingerprint').textContent = fingerprint.match(/../g).join(':').toUpperCase();
  byId('trust-hint').textContent = t('Verify the fingerprint with your administrator. Continuing saves it for this host and account after sign-in.', '请与管理员核对指纹。确认后才会发送登录信息，登录成功后为该主机和账号记住此证书。');
  byId('trust-cancel').textContent = t('Cancel', '取消');
  byId('trust-accept').textContent = t('Trust and connect', '信任并连接');
  dialog.returnValue = '';
  dialog.showModal();
  await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
  return dialog.returnValue === 'accept';
}

async function refresh(host) {
  try { status.set(host.id, await request('probe', { id: host.id })); }
  catch (error) { status.set(host.id, { error: connectionError(error) }); }
  render();
}

async function followTask(host, app, taskId) {
  for (let i = 0; i < 60 && hosts.some((entry) => entry.id === host.id); i++) {
    const task = await request('task', { id: host.id, taskId });
    const progress = [itemName(app), task.status, task.stage, task.error].filter(Boolean).join(' · ');
    tasks.set(host.id, progress);
    if (byId('operations').open) byId('operation-status').textContent = progress;
    render();
    if (['Completed', 'Failed', 'Canceled', 'Cancelled', 'TimedOut', 'Terminated'].includes(task.status)) {
      await refresh(host);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function runLifecycle(host, app, action, extra = {}) {
  const task = await request('lifecycle', { id: host.id, appId: app.id, action, ...extra });
  if (task?.task_id) await followTask(host, app, task.task_id);
}

const operationPanel = byId('operations');
const operationTitle = byId('operation-title');
const operationBody = byId('operation-body');
byId('close-operations').textContent = t('Close', '关闭');

function showOperation(title, ...content) {
  operationTitle.textContent = title;
  operationBody.replaceChildren(...content);
  byId('operation-status').textContent = '';
  if (!operationPanel.open) operationPanel.showModal();
}

async function showDiagnosis(host, app) {
  const current = await request('app-status', { id: host.id, appId: app.id });
  const summary = element('p', [current.version, current.state, current.status, current.stage].filter(Boolean).join(' · '));
  const diagnostic = current.error ? element('pre', current.error) : element('p',
    t('VOS has no recorded app error. Check container health and logs in Diagnostics if the problem persists.',
      'VOS 暂无应用错误记录。若问题仍在，请在「诊断与修复」查看容器健康状态和日志。'));
  const assist = action(t('Copy a diagnostic prompt', '复制诊断指令'), async () => {
    await request('diagnostic-prompt', { id: host.id, appId: app.id });
    assist.textContent = t('Copied', '已复制');
  });
  showOperation(host.name + ' · ' + itemName(app), summary, diagnostic, assist,
    action(t('Open diagnostics', '打开诊断与修复'), () => request('diagnostics', { id: host.id })));
}

async function configureInstall(host, app, sourceId) {
  const selection = { appId: app.id, version: app.version, sourceId };
  const options = await request('install-options', { id: host.id, ...selection });
  const volumeLabel = element('label', t('Storage volume', '存储卷'));
  const volume = element('select');
  const placeholder = element('option', t('Choose a volume', '选择存储卷'));
  placeholder.value = '';
  volume.append(placeholder);
  for (const entry of options.volumes) {
    const option = element('option', entry.name);
    option.value = entry.id;
    volume.append(option);
  }
  volumeLabel.append(volume);
  const profiles = element('div', undefined, 'profile-options');
  const selected = new Set();
  for (const profile of options.profiles) {
    const name = localized(profile.title, profile.name);
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.disabled = profile.compatible === false;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(profile.name);
      else selected.delete(profile.name);
    });
    const label = element('label');
    label.append(checkbox, name);
    profiles.append(label);
  }
  const install = action(t('Install', '安装'), () => runLifecycle(host, app, 'install',
    { version: app.version, sourceId, volumeId: volume.value, profiles: [...selected] }));
  install.disabled = true;
  volume.addEventListener('change', () => { install.disabled = !volume.value || options.compatible === false; });
  const hint = element('p', options.compatible === false
    ? t('This release is incompatible with the host.', '此版本与主机不兼容。')
    : t('Select compatible profiles when required. Use the VOS portal for app-specific installation settings.',
      '应用要求配置档案时请选择兼容项。应用需要额外安装参数时可在 VOS 门户配置。'));
  showOperation(host.name + ' · ' + itemName(app), volumeLabel, profiles, hint, install);
}

async function openStore(host) {
  const keyword = element('input');
  keyword.placeholder = t('App name or ID', '应用名称或 ID');
  keyword.setAttribute('aria-label', keyword.placeholder);
  const results = element('div');
  const search = async () => {
    const catalog = await request('store', { id: host.id, keyword: keyword.value });
    const rows = element('ul', undefined, 'rows');
    for (const entry of catalog.apps) {
      const app = { id: entry.appId, name: entry.name, version: entry.version };
      const row = element('li', [itemName(app), app.version, entry.state].filter(Boolean).join(' · '));
      if (entry.compatible !== false && entry.state === 'not_installed') {
        row.append(action(t('Configure installation', '配置安装'), () => configureInstall(host, app, catalog.sourceId)));
      } else if (entry.compatible !== false && entry.upgradable) {
        row.append(action(t('Upgrade', '升级'), () => runLifecycle(host, app, 'upgrade',
          { version: app.version, sourceId: catalog.sourceId })));
      }
      rows.append(row);
    }
    const summary = t('Showing ' + catalog.apps.length + ' of ' + catalog.total, '显示 ' + catalog.apps.length + ' 项，共 ' + catalog.total + ' 项');
    const status = catalog.stale ? t(' · Cached catalog', ' · 缓存目录') : '';
    results.replaceChildren(element('p', summary + status), rows);
  };
  const form = element('form', undefined, 'actions');
  const submit = element('button', t('Search', '搜索'));
  form.append(keyword, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void search().catch((error) => { results.textContent = error.message; });
  });
  showOperation(host.name + ' · ' + t('App Store', '应用商店'), form, results);
  await search();
}

function render() {
  const query = filter.value.trim().replace(/^@/, '').toLowerCase();
  const matches = (...values) => values.some((value) => String(value || '').toLowerCase().includes(query));
  const rows = [];
  for (const host of hosts) {
    const current = status.get(host.id);
    const whole = matches(host.name, host.origin, host.username);
    const apps = (current?.apps || []).filter((app) => whole || matches(app.id, itemName(app)));
    const models = (current?.models || []).filter((model) => whole || matches(modelName(model), model.qualified, model.id, model.kind));
    if (!whole && apps.length === 0 && models.length === 0) continue;
    const section = element('article', undefined, 'host');
    section.append(element('h3', host.name + ' · ' + host.origin));
    section.append(element('p', current?.error || (current?.online
      ? (current.signedIn ? t('Connected', '已连接') : t('Online · sign in to read apps', '在线 · 登录后可读取应用'))
      : t('Checking…', '检查中…'))));
    const buttons = element('div', undefined, 'actions');
    buttons.append(
      action(t('Open workspace', '打开工作区'), () => request('workspace', { id: host.id })),
      action(t('Open VOS', '打开 VOS'), () => request('portal', { id: host.id })),
      action(t('Refresh', '刷新'), () => refresh(host)),
      action(t('Edit', '编辑'), () => {
        form.elements.password.value = '';
        for (const key of ['origin', 'name', 'username', 'pin']) form.elements[key].value = host[key] || '';
        form.elements.origin.readOnly = true;
        form.elements.username.readOnly = true;
        byId('cancel-edit').hidden = false;
        form.elements.name.focus();
      }),
      action(t('Remove', '移除'), async () => {
        if (!window.confirm(t('Remove this saved VOS host?', '移除此已保存的 VOS 主机？'))) return;
        hosts = await request('delete', { id: host.id });
        status.delete(host.id);
        tasks.delete(host.id);
        render();
      }),
    );
    if (current?.signedIn) {
      buttons.append(
        action(t('IM bots', 'IM 机器人'), () => request('bots', { id: host.id })),
        action(t('Diagnostics', '诊断与修复'), () => request('diagnostics', { id: host.id })),
        action(t('App Store', '应用商店'), () => openStore(host)),
      );
    }
    section.append(buttons);
    if (tasks.has(host.id)) section.append(element('p', tasks.get(host.id)));
    if (apps.length) {
      const details = element('details');
      details.open = Boolean(query);
      details.append(element('summary', t('Apps', '应用') + ' · ' + apps.length));
      const entries = element('ul', undefined, 'rows');
      for (const app of apps) {
        const row = element('li', [itemName(app), app.version, app.state].filter(Boolean).join(' · '));
        row.append(
          action(t('Inspect', '排查'), () => showDiagnosis(host, app)),
          action(t('Restart', '重启'), () => runLifecycle(host, app, 'restart')),
          action(t('Uninstall', '卸载'), () => runLifecycle(host, app, 'uninstall')),
        );
        entries.append(row);
      }
      details.append(entries);
      section.append(details);
    }
    if (models.length || current?.catalogError) {
      const details = element('details');
      details.open = Boolean(query);
      details.append(element('summary', 'V-Scheduler · ' + models.length));
      if (current?.catalogError) details.append(element('p', current.catalogError));
      const entries = element('ul', undefined, 'rows');
      for (const model of models) {
        const capabilities = Array.isArray(model.capabilities) ? model.capabilities.filter((capability) => typeof capability === 'string') : [];
        entries.append(element('li', [modelName(model), model.kind, ...capabilities].filter(Boolean).join(' · ')));
      }
      details.append(entries);
      section.append(details);
    }
    rows.push(section);
  }
  list.replaceChildren(...rows);
}

function resetForm() {
  form.reset();
  form.elements.origin.readOnly = false;
  form.elements.username.readOnly = false;
  byId('cancel-edit').hidden = true;
}

filter.addEventListener('input', render);
byId('cancel-edit').textContent = t('Cancel edit', '取消编辑');
byId('cancel-edit').addEventListener('click', resetForm);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  save.disabled = true;
  notice.textContent = t('Connecting…', '连接中…');
  try {
    const data = Object.fromEntries(new FormData(form));
    form.elements.password.value = '';
    let result = await request('save', data);
    if (result.fingerprint) {
      if (!await confirmCertificate(result)) {
        notice.textContent = t('Connection cancelled.', '已取消连接。');
        return;
      }
      result = await request('save', { ...data, pin: result.fingerprint });
    }
    hosts = result;
    resetForm();
    notice.textContent = '';
    render();
    await Promise.allSettled(hosts.map(refresh));
  } catch (error) {
    notice.textContent = connectionError(error);
  } finally {
    save.disabled = false;
  }
});

request('list').then((saved) => {
  hosts = saved;
  render();
  return Promise.allSettled(hosts.map(refresh));
}).catch((error) => { notice.textContent = connectionError(error); });
