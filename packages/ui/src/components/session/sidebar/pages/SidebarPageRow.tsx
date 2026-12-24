import React from 'react';
import { useI18n } from '@/lib/i18n';
import { invokeDesktop, isDesktopLocalOriginActive } from '@/lib/desktop';
import { VosSidebar } from './VosSidebar';
import { GuestIcon } from '@/components/layout/GuestRailIcon';
import { TooltipLabelWithShortcut } from '@/components/ui/action-toolbar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatShortcutForDisplay, getEffectiveShortcutCombo } from '@/lib/shortcuts';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/useUIStore';
import { sessionTreeRowPaddingLeft } from '../sessions/sessionTreeGeometry';
import type { SidebarPage } from './useSidebarPages';

export const SidebarPageRow: React.FC<{ page: SidebarPage }> = React.memo(({ page }) => {
  const { locale } = useI18n();
  const shortcutOverrides = useUIStore((state) => state.shortcutOverrides);
  const shortcut = page.shortcut ? formatShortcutForDisplay(getEffectiveShortcutCombo(page.shortcut, shortcutOverrides), '') : '';
  const row = (
    <button
      type="button"
      data-vivi-mail={page.id === 'openmail' ? '' : undefined}
      onClick={page.toggle}
      aria-pressed={page.open}
      style={{ paddingInlineStart: sessionTreeRowPaddingLeft(0) }}
      className={cn(
        'my-px flex w-full items-center gap-1.5 rounded-md py-[5px] pe-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        page.open ? 'oc-selected text-interactive-selection-foreground' : 'hover:bg-interactive-hover/60',
      )}
    >
      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-muted-foreground">
        <GuestIcon icon={page.icon} iconSrc={page.iconSrc ?? undefined} className="size-3.5" />
      </span>
      <span className={cn('min-w-0 flex-1 truncate typography-ui-label', page.open ? 'text-interactive-selection-foreground' : 'oc-title-rest')} dir="auto">
        {page.label}
      </span>
    </button>
  );
  if (page.id === 'openmail' && isDesktopLocalOriginActive() && !('viviOpenMail' in globalThis)) {
    return <><VosSidebar locale={locale} call={task => invokeDesktop<Array<{id:string; name:string; origin:string; conflict:boolean}>>('desktop_vos_settings', {action:'sidebar', locale, task})} />{row}</>;
  }
  if (!shortcut) return row;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{row}</TooltipTrigger>
      <TooltipContent side="top">
        <TooltipLabelWithShortcut label={page.label} shortcut={shortcut} />
      </TooltipContent>
    </Tooltip>
  );
});
