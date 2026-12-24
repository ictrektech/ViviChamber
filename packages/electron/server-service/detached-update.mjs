import { compareVersions } from '@openchamber/web/server/lib/version-order.js';
import { ViviUpdater } from '../vivi-updater.mjs';

// The detached service can report a signed Vivi release. Only the desktop owns installation.
export const checkDetachedDesktopUpdate = async ({ currentVersion }) => {
  const release = await new ViviUpdater({}, {}).getLatestVersion();
  const available = compareVersions(release.version, currentVersion) > 0;
  return {
    available,
    currentVersion,
    version: available ? release.version : null,
    body: null,
    date: null,
    installBlocked: 'desktop-host',
  };
};
