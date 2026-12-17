import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const bridge = z.object({
  origin: z.string().regex(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/),
  key: z.string().regex(/^[0-9a-f]{64}$/),
});

export async function readDesktopVosBridge(file: string) {
  return bridge.parse(JSON.parse(await readFile(file, 'utf8')));
}

const providerId = z.string().regex(/^vivi-vos-[0-9a-f-]{36}-(chat|responses|messages)$/);
const providers = z.record(providerId, z.object({
  name: z.string(),
  package: z.enum(['aisdk:@ai-sdk/openai-compatible', 'aisdk:@ai-sdk/openai', 'aisdk:@ai-sdk/anthropic']),
  activation: z.literal('enabled'),
  settings: z.object({ baseURL: z.string(), apiKey: z.string() }),
  models: z.record(z.string(), z.object({
    modelID: z.string(),
    name: z.string(),
    capabilities: z.object({ tools: z.boolean(), input: z.array(z.string()), output: z.array(z.string()) }),
  })),
}));

export type DesktopVosProviders = z.infer<typeof providers>;

export async function readDesktopVosProviders(file: string): Promise<DesktopVosProviders> {
  const { origin, key } = await readDesktopVosBridge(file);
  const response = await fetch(origin + '/v1/chat/providers', {
    headers: { authorization: 'Bearer ' + key }, redirect: 'error', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Could not read models from ViviChamber’s VOS connections.');
  const parsed = providers.parse(await response.json());
  for (const provider of Object.values(parsed)) {
    const endpoint = new URL(provider.settings.baseURL);
    if (endpoint.origin !== origin || provider.settings.apiKey !== key ||
        !/^\/hosts\/[0-9a-f-]{36}\/(?:chat|responses|messages)\/v1$/.test(endpoint.pathname)) {
      throw new Error('Invalid ViviChamber model endpoint.');
    }
  }
  return parsed;
}
