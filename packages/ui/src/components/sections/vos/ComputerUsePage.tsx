import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SettingsFieldRow, SettingsSection, SETTINGS_HELPER_CLASS } from '@/components/sections/shared/SettingsSection';
import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';
import { invokeDesktop } from '@/lib/desktop';
import { useI18n } from '@/lib/i18n';

type Status = { enabled: boolean; mac: boolean; accessibility: boolean; screen: boolean };
type Action = 'status' | 'enable' | 'disable' | 'accessibility' | 'screen' | 'request';

export function ComputerUsePage() {
  const { t } = useI18n();
  const [state, setState] = useState<Status>();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const sequence = useRef(0);
  const run = useCallback(async (action: Action) => {
    const id = ++sequence.current;
    if (action !== 'status') setPending(true);
    try {
      const result = await invokeDesktop<Status>('desktop_computer_use', {action});
      if (!result) throw new Error();
      if (sequence.current === id) {
        setState(result);
        setFailed(false);
      }
    } catch {
      if (sequence.current === id) setFailed(true);
    } finally {
      if (sequence.current === id) setPending(false);
    }
  }, []);
  useEffect(() => {
    const refresh = () => { void run('status'); };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { sequence.current++; window.removeEventListener('focus', refresh); };
  }, [run]);
  const granted = (allowed: boolean) => allowed ? t('settings.cua.granted') : t('settings.cua.unknown');
  return <SettingsPageLayout title={t('settings.cua.title')}>
    <SettingsSection>
      {state && <SettingsFieldRow label={state.enabled ? t('settings.cua.on') : t('settings.cua.off')} description={t('settings.cua.help')}>
        <Button size="sm" variant={state.enabled ? 'outline' : 'default'} disabled={pending}
          onClick={() => void run(state.enabled ? 'disable' : 'enable')}>
          {state.enabled ? t('settings.cua.stop') : t('settings.cua.enable')}
        </Button>
      </SettingsFieldRow>}
      <p className={SETTINGS_HELPER_CLASS}>{t('settings.cua.warning')}</p>
      {failed && <p role="alert">{t('settings.cua.error')}</p>}
    </SettingsSection>
    {state?.mac && <SettingsSection title={t('settings.cua.permissions')}>
      <SettingsFieldRow label={t('settings.cua.access')} description={granted(state.accessibility)}>
        <Button variant="outline" size="sm" onClick={() => void run('accessibility')}>{t('settings.cua.openAccess')}</Button>
      </SettingsFieldRow>
      <SettingsFieldRow label={t('settings.cua.screen')} description={granted(state.screen)}>
        <Button variant="outline" size="sm" onClick={() => void run('screen')}>{t('settings.cua.openScreen')}</Button>
      </SettingsFieldRow>
      <SettingsFieldRow label={t('settings.cua.missing')} description={t('settings.cua.restart')}>
        <Button variant="outline" size="sm" onClick={() => void run('request')}>{t('settings.cua.request')}</Button>
      </SettingsFieldRow>
    </SettingsSection>}
    {(failed || state?.mac) && <Button size="sm" variant="outline" onClick={() => void run('status')}>{t('settings.cua.refresh')}</Button>}
  </SettingsPageLayout>;
}
