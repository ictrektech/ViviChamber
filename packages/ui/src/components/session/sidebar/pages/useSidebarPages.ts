import { invokeDesktop, isDesktopLocalOriginActive } from '@/lib/desktop';
import { useDesktopRemoteHostActive } from '@/hooks/useDesktopRemoteHostActive';
import React from 'react';
import type { IconName } from '@/components/icon/icons';
import { useGuestPages } from '@/hooks/useGuestSurfaces';
import { useI18n } from '@/lib/i18n';
import { guestPackageIconSrc, resolveGuestIconName } from '@/lib/guests/icon';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import type { ShortcutActionId } from '@/lib/shortcuts';
import { useEnterpriseMode } from '@/stores/useEnterprisePolicyStore';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { useUIStore } from '@/stores/useUIStore';
import { orderSidebarPages } from './sidebarPageOrder';

type BuiltinPageId = 'overview' | 'source-board' | 'scheduled' | 'archive' | 'stats' | 'integrations';

function builtinPageIcon(id: BuiltinPageId): IconName {
  switch (id) {
    case 'overview': return 'compass-3';
    case 'source-board': return 'git-pull-request';
    case 'scheduled': return 'calendar-schedule';
    case 'archive': return 'archive';
    case 'stats': return 'bar-chart';
    case 'integrations': return 'apps-2-add';
  }
}

export type SidebarPage = {
  id: string;
  label: string;
  icon: IconName;
  iconSrc: string | null;
  open: boolean;
  toggle: () => void;
  shortcut: ShortcutActionId | null;
};

function subscribeMail(notify: () => void) {
  window.addEventListener('vivi-mail-change', notify);
  const unsubscribe = useUIStore.subscribe((state, previous) => {
    if ((mailVisible() || botVisible()) && (
      state.isOverviewOpen !== previous.isOverviewOpen ||
      state.isSourceBoardOpen !== previous.isSourceBoardOpen ||
      state.isScheduledTasksDialogOpen !== previous.isScheduledTasksDialogOpen ||
      state.isArchivePageOpen !== previous.isArchivePageOpen ||
      state.isUsageStatsPageOpen !== previous.isUsageStatsPageOpen ||
      state.isIntegrationsCatalogOpen !== previous.isIntegrationsCatalogOpen ||
      state.openGuestPageId !== previous.openGuestPageId
    )) window.dispatchEvent(new Event('vivi-mail-dismiss'));
  });
  return () => {
    unsubscribe();
    window.removeEventListener('vivi-mail-change', notify);
  };
}

const botVisible = () => document.documentElement.hasAttribute('data-vivi-bot-open');
const mailVisible = () => document.documentElement.hasAttribute('data-vivi-mail-open');

export const useSidebarPages = (enabled: boolean): readonly SidebarPage[] => {
  const pages = useArrangedSidebarPages(enabled);
  const hiddenPages = useSessionDisplayStore((state) => state.hiddenPages);
  return React.useMemo(() => {
    if (hiddenPages.length === 0) return pages;
    const hidden = new Set(hiddenPages);
    return pages.filter((page) => !hidden.has(page.id));
  }, [hiddenPages, pages]);
};

export const useArrangedSidebarPages = (enabled: boolean): readonly SidebarPage[] => {
  const pages = useAvailableSidebarPages(enabled);
  const pageOrder = useSessionDisplayStore((state) => state.pageOrder);
  return React.useMemo(() => (pageOrder.length === 0 ? pages : orderSidebarPages(pages, pageOrder)), [pageOrder, pages]);
};

const useAvailableSidebarPages = (enabled: boolean): readonly SidebarPage[] => {
  const { t, locale } = useI18n();
  const remote = useDesktopRemoteHostActive();
  const botOpen = React.useSyncExternalStore(subscribeMail, botVisible, () => false);
  const mailOpen = React.useSyncExternalStore(subscribeMail, mailVisible, () => false);
  const overviewAvailable = useUIStore((state) => state.overviewFeatureAvailable);
  const isOverviewOpen = useUIStore((state) => state.isOverviewOpen);
  const isSourceBoardOpen = useUIStore((state) => state.isSourceBoardOpen);
  const isScheduledOpen = useUIStore((state) => state.isScheduledTasksDialogOpen);
  const isArchiveOpen = useUIStore((state) => state.isArchivePageOpen);
  const isUsageOpen = useUIStore((state) => state.isUsageStatsPageOpen);
  const isIntegrationsCatalogOpen = useUIStore((state) => state.isIntegrationsCatalogOpen);
  const openGuestPageId = useUIStore((state) => state.openGuestPageId);
  const enterpriseMode = useEnterpriseMode();
  const guestPages = useGuestPages();

  return React.useMemo((): readonly SidebarPage[] => {
    if (!enabled) return [];
    const ui = useUIStore.getState;
    const builtin = (id: BuiltinPageId, label: string, open: boolean, set: (open: boolean) => void, shortcut: ShortcutActionId | null = null): SidebarPage => (
      { id, label, icon: builtinPageIcon(id), iconSrc: null, open: !botOpen && !mailOpen && open, toggle: () => set(mailOpen || !open), shortcut }
    );
    const pages: SidebarPage[] = [];
    if (overviewAvailable) {
      pages.push(builtin('overview', t('overview.title'), isOverviewOpen, (open) => ui().setOverviewOpen(open), 'open_overview'));
    }
    pages.push(
      builtin('source-board', t('sourceBoard.title'), isSourceBoardOpen, (open) => ui().setSourceBoardOpen(open), 'toggle_source_board'),
      builtin('scheduled', t('sessions.sidebar.header.actions.scheduledTasks'), isScheduledOpen, (open) => ui().setScheduledTasksDialogOpen(open)),
      builtin('archive', t('sessions.sidebar.nav.archive'), isArchiveOpen, (open) => ui().setArchivePageOpen(open), 'open_archive'),
      builtin('stats', t('usageStats.openAction'), isUsageOpen, (open) => ui().setUsageStatsPageOpen(open)),
    );
    const openBot = (globalThis as { viviOpenBot?: () => void }).viviOpenBot;
    if (!remote && !enterpriseMode && (openBot || isDesktopLocalOriginActive())) {
      pages.push({
        id: 'vivibot', label: 'ViviBot', icon: 'chat-ai-3', iconSrc: null, open: botOpen, shortcut: null,
        toggle: () => openBot ? openBot() : void invokeDesktop('desktop_vos_settings', { action: 'sidebar', locale, task: { op: 'vivibot' } })
          .catch((error) => window.alert(String(error))),
      });
    }
    const mail = (globalThis as { viviOpenMail?: (locale: string) => void }).viviOpenMail;
    if (!remote && (mail || isDesktopLocalOriginActive())) {
      pages.push({
        id: 'openmail', label: t('sessions.sidebar.nav.mail'), icon: 'mail',
        iconSrc: null, open: mailOpen, shortcut: null,
        toggle: () => mail ? mail(locale) : void invokeDesktop('desktop_vos_settings', { action: 'openmail', locale })
          .catch((error) => window.alert(String(error))),
      });
    }
    if (!enterpriseMode) {
      pages.push(builtin('integrations', t('integrationsCatalog.sidebar.open'), isIntegrationsCatalogOpen, (open) => ui().setIntegrationsCatalogOpen(open)));
    }
    for (const guest of guestPages) {
      const open = !botOpen && !mailOpen && openGuestPageId === guest.id;
      pages.push({
        id: `guest:${guest.id}`,
        label: guest.pageTitle ?? guest.name,
        icon: resolveGuestIconName(guest.icon),
        iconSrc: guestPackageIconSrc(guest.id, guest.icon, getRuntimeUrlResolver().authenticatedAsset) ?? null,
        open,
        toggle: () => ui().setOpenGuestPage(open ? null : guest.id),
        shortcut: null,
      });
    }
    return pages;
  }, [enabled, locale, botOpen, mailOpen, remote, enterpriseMode, guestPages, isArchiveOpen, isIntegrationsCatalogOpen, isOverviewOpen, isScheduledOpen, isSourceBoardOpen, isUsageOpen, openGuestPageId, overviewAvailable, t]);
};
