const chinese = navigator.language.startsWith('zh');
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
    catch (error) { notice.textContent = error.message; }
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

async function refresh(host) {
  try { status.set(host.id, await request('probe', { id: host.id })); }
  catch (error) { status.set(host.id, { error: error.message }); }
  render();
}

async function followTask(host, app, taskId) {
  for (let i = 0; i < 60 && hosts.some((entry) => entry.id === host.id); i++) {
    const task = await request('task', { id: host.id, taskId });
    tasks.set(host.id, itemName(app) + ' · ' + (task.stage || task.status));
    render();
    if (['Completed', 'Failed', 'Canceled', 'Cancelled', 'TimedOut', 'Terminated'].includes(task.status)) {
      await refresh(host);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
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
        row.append(action(t('Restart', '重启'), async () => {
          const task = await request('restart', { id: host.id, appId: app.id });
          if (task?.task_id) await followTask(host, app, task.task_id);
        }));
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
    hosts = await request('save', data);
    resetForm();
    notice.textContent = '';
    render();
    await Promise.allSettled(hosts.map(refresh));
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    save.disabled = false;
  }
});

request('list').then((saved) => {
  hosts = saved;
  render();
  return Promise.allSettled(hosts.map(refresh));
}).catch((error) => { notice.textContent = error.message; });
