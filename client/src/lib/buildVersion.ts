/**
 * Keeps a running app from staying on an old build after a deploy.
 *
 * index.html is served with `Cache-Control: no-cache`, so a fresh page load
 * gets the current build. But a tab can stay open across a deploy, and a
 * browser may still hold an index.html it cached before that header existed.
 * So the app asks the server which build is current and reloads itself when
 * it is not the one running.
 */
export const BUILD_ID = __BUILD_ID__;

const VERSION_URL = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/version.json`;
const MIN_INTERVAL_MS = 30_000;
/** Build we last reloaded for, so a deploy that cannot be reached does not cause a reload loop */
const RELOADED_FOR_KEY = 'quiz_reloaded_for_build';

let lastCheck = 0;

async function latestBuildId(): Promise<string | null> {
  try {
    const response = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.buildId === 'string' ? data.buildId : null;
  } catch {
    return null;
  }
}

/**
 * Reloads the page if a newer build has been deployed. Call it at moments
 * when a reload loses nothing: right after a navigation, or when an idle
 * page comes back into view.
 */
export async function reloadIfOutdated(): Promise<void> {
  if (BUILD_ID === 'dev') return;
  const now = Date.now();
  if (now - lastCheck < MIN_INTERVAL_MS) return;
  lastCheck = now;

  const latest = await latestBuildId();
  if (!latest || latest === BUILD_ID) return;
  if (sessionStorage.getItem(RELOADED_FOR_KEY) === latest) return;
  sessionStorage.setItem(RELOADED_FOR_KEY, latest);
  window.location.reload();
}
