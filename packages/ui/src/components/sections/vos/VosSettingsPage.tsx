import { LocalBots } from './LocalBots';
import { useEffect, useState } from 'react';
import { invokeDesktop, isDesktopLocalOriginActive } from '@/lib/desktop';
import { Button } from '@/components/ui/button';
import { SettingsFieldRow, SettingsSection } from '@/components/sections/shared/SettingsSection';
import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';
import { useOptionalThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { settingsPageTitleKey } from '@/lib/settings/pageTitle';

const paths = {
  'im-bot': 'bots',
  'vos-guide': 'help',
  'vos-api-operations': 'api-operations',
  'vos-diagnostics': 'diagnostics',
} as const;

type VosPage = keyof typeof paths | 'vos-hosts';
type Host = { id: string; name: string; origin: string; username: string };

function DesktopVosPage({ page, title }: { page: VosPage; title: string }) {
  const { t, locale } = useI18n();
  const [hosts, setHosts] = useState<Host[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void invokeDesktop<Host[]>('desktop_vos_settings', { action: 'list' }).then((items) => {
        if (active) setHosts(items ?? []);
      }).catch(() => { if (active) setFailed(true); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const open = (id?: string) => {
    setFailed(false);
    const action = id ? 'diagnostics' : 'manage';
    void invokeDesktop('desktop_vos_settings', { action, id, locale }).catch(() => setFailed(true));
  };
  return (
    <SettingsPageLayout title={title}>
      <SettingsSection>
        <Button variant="outline" onClick={() => open()}>{t('settings.page.vosHosts.manage')}</Button>
        {failed && <p role="alert">{t('settings.page.vosHosts.error')}</p>}
        {hosts.map((host) => (
          <SettingsFieldRow key={host.id} label={host.name} description={[host.username, host.origin].filter(Boolean).join(' · ')}>
            {page === 'vos-diagnostics' && <Button variant="outline" onClick={() => open(host.id)}>
              {title}
            </Button>}
          </SettingsFieldRow>
        ))}
      </SettingsSection>
    </SettingsPageLayout>
  );
}

export function VosSettingsPage({ page, onClose }: { page: VosPage; onClose?: () => void }) {
  const { t, locale } = useI18n();
  const title = t(settingsPageTitleKey(page));
  const theme = useOptionalThemeSystem()?.currentTheme.metadata.variant ?? 'light';
  const language = locale.startsWith('zh') ? 'zh-CN' : 'en';
  const base = window.__OPENCHAMBER_VOS_BASE__;
  if (!base && isDesktopLocalOriginActive() && page === 'im-bot') return <LocalBots title={title} onClose={onClose} />;
  if (!base && isDesktopLocalOriginActive()) return <DesktopVosPage key={page} title={title} page={page} />;
  if (!base || page === 'vos-hosts') return null;

  return (
    <SettingsPageLayout title={title} fillHeight className="min-h-0">
      <iframe
        key={page}
        title={title}
        src={`${base}_vos/${paths[page]}?embedded=1&lang=${language}&theme=${theme}`}
        className="min-h-0 w-full flex-1 border-0"
      />
    </SettingsPageLayout>
  );
}
