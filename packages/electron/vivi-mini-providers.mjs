import { readConfigLayers } from '@openchamber/web/server/lib/opencode/config-files.js';
import { providerDiscoveryOwner } from '@openchamber/web/server/lib/opencode/provider-discovery-owner.js';
import { isNetworkAccessBlocked } from '@openchamber/web/server/lib/enterprise-mode.js';
import { getSmallModelClient, listModelInfos } from '@openchamber/web/server/lib/small-model/client.js';
import { readOpenCodeProviders, getProviderAuth, getStoredLogin, readKeyCredentials } from '@openchamber/web/server/lib/opencode/auth.js';

import { loginGrantOf, loginEnded } from '@openchamber/web/server/lib/spaces/space-opencode.js';

export async function miniProviders(selection) {
  const { mergedConfig, layerErrors } = readConfigLayers(null);
  if (layerErrors.length) return {};
  if (isNetworkAccessBlocked()) return {};
  const keys = await readKeyCredentials().catch(() => ({}));
  const providers = {};
  for (const id of Object.keys({ ...mergedConfig.provider, ...mergedConfig.providers })) {
    const owner = providerDiscoveryOwner(id, null);
    if (!owner.authorized) continue;
    const config = mergedConfig.providers?.[id] ?? mergedConfig.provider[id];
    providers[id] = { ...config, options: undefined, settings: { baseURL: owner.url, apiKey: owner.inlineKey ?? keys[id]?.key ?? '' } };
  }
  const runtime = [];
  const client = getSmallModelClient();
  if (client) {
    const [models, connected] = await Promise.all([
      listModelInfos(client).catch(() => []), readOpenCodeProviders().catch(() => []),
    ]);
    const credentials = new Map();
    const credential = account => {
      if (!credentials.has(account)) credentials.set(account, getProviderAuth(account).catch(() => null));
      return credentials.get(account);
    };
    for (const m of models) {
      const provider = connected.find(p => p.id === m.providerID);
      if (!provider || m.enabled === false || (m.status && m.status !== 'active') ||
          !m.capabilities?.input?.includes('image') || !m.capabilities.output?.includes('text')) continue;
      const id = provider.id;
      if (mergedConfig.disabled_providers?.includes(id) ||
          (mergedConfig.enabled_providers && !mergedConfig.enabled_providers.includes(id))) continue;
      const zen = id === 'opencode' || id === 'opencode-go';
      if (id.startsWith('vivi-vos-') || (zen && m.settings?.apiKey === 'public')) continue;
      const account = zen && provider.integrationID === 'opencode' ? 'opencode' : id;
      const auth = await credential(account);
      const local = providers[id];
      let url = zen ? 'https://opencode.ai/zen/' + (id === 'opencode-go' ? 'go/v1' : 'v1')
        : local?.settings.baseURL;
      let token = zen ? keys[account]?.key || auth?.key : local?.settings.apiKey;
      let headers = zen ? {} : { ...local?.headers };
      let codex = false;
      const bearer = zen || auth?.type === 'oauth';
      if (auth?.type === 'oauth') {
        if (zen) {
          if (!auth.access || auth.server !== 'https://opencode.ai/console' || !auth.orgID ||
              (auth.expires && auth.expires <= Date.now())) continue;
          token = auth.access;
          headers = {'x-org-id':auth.orgID};
        } else {
          const login = await getStoredLogin(account).catch(() => null);
          const grant = login && loginGrantOf(account, login);
          if (!grant || loginEnded(account, login, Date.now()) || !grant.upstream.startsWith('https://')) continue;
          url = grant.upstream;
          token = grant.secret;
          codex = url === 'https://chatgpt.com/backend-api/codex';
          headers = codex && auth.accountId ? {'chatgpt-account-id':auth.accountId} : {};
        }
      }
      if (!url || (zen && (!token || token === 'public'))) continue;
      const model = m.modelID || m.id;
      const key = JSON.stringify([id, m.id, url]);
      if (selection && selection !== key) continue;
      const pkg = m.package ?? provider.package ?? '';
      const api = codex ? 'openai-responses' : pkg.includes('anthropic') ? 'anthropic-messages' :
        pkg.endsWith('/openai') || pkg.includes('responses') ? 'openai-responses' : 'openai-chat-completions';
      const row = {id:key, label:provider.name+' · '+(m.name || model), model, url, api};
      if (selection) Object.assign(row, {token,headers,bearer,codex});
      runtime.push(row);
    }
  }
  if (selection) return runtime;
  for (const row of runtime) {
    const [provider, model] = JSON.parse(row.id);
    if (providers[provider]?.models?.[model]) {
      providers[provider].models = {...providers[provider].models};
      delete providers[provider].models[model];
    }
  }
  return { providers, runtime, enabled_providers: mergedConfig.enabled_providers, disabled_providers: mergedConfig.disabled_providers };
}
