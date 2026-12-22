import { Button } from '@/components/ui/button';
import { Icon } from '@/components/icon/Icon';
import { invokeDesktop, isDesktopLocalOriginActive } from '@/lib/desktop';
import { useI18n } from '@/lib/i18n';

type Entry = { id: string; title: string; at: number };

declare global {
  interface Window {
    viviImportCalendar?: (locale: string, entry: Entry) => void;
  }
}

export function ScheduledTaskActions({ disabled, onRun, id, title, at }: {
  disabled: boolean;
  onRun: () => void;
  id: string;
  title: string;
  at?: number | null;
}) {
  const { t, locale } = useI18n();
  const importCalendar = window.viviImportCalendar;
  const addToCalendar = () => {
    if (!at) return;
    const task = { id: 'vivichamber-' + id, title, at };
    if (importCalendar) importCalendar(locale, task);
    else void invokeDesktop('desktop_vos_settings', { action: 'openmail', locale, task })
      .catch(error => window.alert(String(error)));
  };
  return (
    <>
      <Button variant="outline" size="sm" onClick={onRun} disabled={disabled}>
        <Icon name="play" className="h-4 w-4" /> {t('sessions.scheduledTasks.dialog.actions.runNow')}
      </Button>
      {at && (importCalendar || isDesktopLocalOriginActive()) ? (
        <Button variant="outline" size="sm" disabled={disabled} onClick={addToCalendar}>
          {locale.startsWith('zh') ? '导入邮箱日历' : 'Add to mail calendar'}
        </Button>
      ) : null}
    </>
  );
}
