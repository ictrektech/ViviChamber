import { useEffect, useState } from 'react';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';

export function useSchedulerDictationSettings(enabled: boolean) {
    const { schedulerDictation } = useRuntimeAPIs();
    const [choice, setChoice] = useState(() => schedulerDictation?.readSelection() ?? null);
    const [models, setModels] = useState<Array<{ id: string; name: string }>>([]);
    const [catalog, setCatalog] = useState<'loading' | 'ready' | 'error'>('loading');

    const [revision, refresh] = useState(0);
    useEffect(() => {
        if (!schedulerDictation?.requiresHost || !enabled) return;
        const onFocus = () => refresh(value => value + 1);
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [enabled, schedulerDictation]);

    useEffect(() => {
        if (!schedulerDictation || !enabled) return;
        const controller = new AbortController();
        void schedulerDictation.listModels(controller.signal).then((currentModels) => {
            if (controller.signal.aborted) return;
            setModels(currentModels);
            setCatalog('ready');
        }).catch(() => {
            if (!controller.signal.aborted) { setModels([]); setCatalog('error'); }
        });
        return () => controller.abort();
    }, [enabled, schedulerDictation, revision]);

    if (!schedulerDictation) return null;
    return {
        choice, models, catalog, requiresHost: schedulerDictation.requiresHost,
        save(next: typeof choice) {
            schedulerDictation.saveSelection(next);
            setChoice(next);
        },
    };
}
