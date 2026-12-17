import { useEffect, useRef, useState } from 'react';
import { invokeDesktop } from '@/lib/desktop';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useI18n } from '@/lib/i18n';
import { SettingsPageLayout } from '@/components/sections/shared/SettingsPageLayout';

export function LocalBots({ title, onClose }: { title: string; onClose?: () => void }) {
  const { locale, t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string>();
  useEffect(() => {
    let active = true;
    const receive = async (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== 'null') return;
      const { kind, id, route, method, body } = event.data ?? {};
      if (kind === 'local-session' && typeof id === 'string' && /^ses_[\w-]+$/.test(id)) {
        useSessionUIStore.getState().setCurrentSession(id);
        onClose?.();
        return;
      }
      const port = event.ports[0];
      if (!port || kind !== 'local-im' || typeof route !== 'string' || route === 'page') return;
      try {
        const value = await invokeDesktop<{content?: string; image?: string}>('desktop_local_im', { route, method, body });
        if (route === 'vos-bot/wechat/qr' && value?.content) {
          const qr = await import('qrcode');
          value.image = await qr.toDataURL(value.content);
          delete value.content;
        }
        port.postMessage({ok: true, value});
      } catch { port.postMessage({ok: false}); }
      finally { port.close(); }
    };
    window.addEventListener('message', receive);
    void invokeDesktop<string>('desktop_local_im', {route: 'page', locale}).then(result => {
      if (active) setHtml(result ?? '');
    }).catch(() => { if (active) setHtml(''); });
    return () => { active = false; window.removeEventListener('message', receive); };
  }, [locale, onClose]);
  return <SettingsPageLayout title={title} fillHeight className="min-h-0">
    {html === '' && <p role="alert">{t('settings.page.localBot.error')}</p>}
    {html && <iframe title={title} ref={frame} sandbox="allow-scripts allow-forms" srcDoc={html} className="min-h-0 w-full flex-1 border-0" />}
  </SettingsPageLayout>;
}
