import { readConfigLayers } from '@openchamber/web/server/lib/opencode/config-files.js';
import { providerDiscoveryOwner } from '@openchamber/web/server/lib/opencode/provider-discovery-owner.js';
import { isNetworkAccessBlocked } from '@openchamber/web/server/lib/enterprise-mode.js';
import { readKeyCredentials } from '@openchamber/web/server/lib/opencode/auth.js';

export async function miniProviders() {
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
  return { providers, enabled_providers: mergedConfig.enabled_providers, disabled_providers: mergedConfig.disabled_providers };
}
