import { LocalBots } from './LocalBots';
import { useLayoutEffect, useRef, useState } from 'react';
import { invokeDesktop, isDesktopLocalOriginActive } from '@/lib/desktop';
import { ComputerUsePage } from './ComputerUsePage';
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

type VosPage = keyof typeof paths | 'vos-hosts' | 'computer-use' | 'miniskydive';

function DesktopVosPage({ title, mini }: { title: string; mini: boolean }) {
  const { t, locale } = useI18n();
  const theme = useOptionalThemeSystem()?.currentTheme.metadata.variant ?? 'light';
  const pane = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const node = pane.current;
    if (!node) return;
    let active = true;
    const id = crypto.randomUUID();
    const update = () => {
      const { x, y, width, height } = node.getBoundingClientRect();
      void invokeDesktop('desktop_vos_settings', {action:'layout', mini, id, locale, theme, bounds:{x,y,width,height}})
        .catch(() => { if (active) setFailed(true); });
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    window.addEventListener('resize', update);
    document.addEventListener('transitionend', update, true);
    update();
    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener('resize', update);
      document.removeEventListener('transitionend', update, true);
      void invokeDesktop('desktop_vos_settings', {action:'detach',id}).catch(() => {});
    };
  }, [locale,theme,mini]);
  return <SettingsPageLayout title={title} fillHeight className="min-h-0">
    {failed && <p role="alert">{t('settings.page.desktopPanel.error')}</p>}
    <div ref={pane} data-vos-host-pane className="min-h-0 w-full flex-1" />
  </SettingsPageLayout>;
}

export function VosSettingsPage({ page, onClose }: { page: VosPage; onClose?: () => void }) {
  const { t, locale } = useI18n();
  const title = t(settingsPageTitleKey(page));
  const theme = useOptionalThemeSystem()?.currentTheme.metadata.variant ?? 'light';
  const language = locale.startsWith('zh') ? 'zh-CN' : 'en';
  const base = window.__OPENCHAMBER_VOS_BASE__;
  if (page === 'computer-use') return !base && isDesktopLocalOriginActive() ? <ComputerUsePage /> : null;
  if (!base && isDesktopLocalOriginActive() && page === 'im-bot') return <LocalBots title={title} onClose={onClose} />;
  if (!base && isDesktopLocalOriginActive() && (page === 'vos-hosts' || page === 'miniskydive')) return <DesktopVosPage title={title} mini={page === 'miniskydive'} />;
  if (!base || page === 'vos-hosts' || page === 'miniskydive') return null;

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
