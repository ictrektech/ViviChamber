import { z } from 'zod';
import type { SchedulerDictation } from '@openchamber/ui/lib/api/types';
import { runtimeFetch } from '@openchamber/ui/lib/runtime-fetch';
import { getSafeStorage } from '@openchamber/ui/stores/utils/safeStorage';

const modelPrefix = 'model:';

const schedulerAPI = (selectionKey: string, defaultToScheduler: boolean): SchedulerDictation => ({
  requiresHost: !defaultToScheduler,
  readSelection() {
    const stored = getSafeStorage().getItem(selectionKey);
    if (stored === 'configured') return null;
    if (stored?.startsWith(modelPrefix)) return { model: stored.slice(modelPrefix.length) };
    return defaultToScheduler || stored === 'auto' ? {} : null;
  },
  saveSelection(choice) {
    if (choice === null) getSafeStorage().setItem(selectionKey, 'configured');
    else if (choice.model) getSafeStorage().setItem(selectionKey, modelPrefix + choice.model);
    else getSafeStorage().setItem(selectionKey, 'auto');
  },
  async listModels(signal) {
    const response = await runtimeFetch('/api/dictation/status', { query: { provider: 'v-scheduler' }, signal });
    if (!response.ok) throw new Error('V-Scheduler ASR discovery failed');
    const payload = z.object({ models: z.array(z.object({ id: z.string(), name: z.string() })) })
      .parse(await response.json());
    return payload.models;
  },
});

export const schedulerDictation = schedulerAPI('vos.dictation.schedulerSelection', true);
export const desktopSchedulerDictation = schedulerAPI('vivi.dictation.schedulerSelection', false);
