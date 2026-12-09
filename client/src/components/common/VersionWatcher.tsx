import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { reloadIfOutdated } from '@/lib/buildVersion';

/** Pages where a reload out of the blue would interrupt something: a running game, an open editor */
const BUSY = /^\/(host|play\/|display|quiz\/|preview-frame)/;

/**
 * Reloads the app when a newer build has been deployed: after every
 * navigation (the new page has no state to lose yet), and when a page that
 * is not in the middle of something comes back into view.
 */
export default function VersionWatcher() {
  const { pathname } = useLocation();

  useEffect(() => {
    // The preview's embedded screens follow the page that embeds them
    if (pathname.startsWith('/preview-frame')) return;
    void reloadIfOutdated();
  }, [pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !BUSY.test(pathname)) void reloadIfOutdated();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [pathname]);

  return null;
}
