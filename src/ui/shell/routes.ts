// Pure route helpers (no React) so they can be unit-tested.
export type FeedRoute = 'status' | 'today' | 'tasks' | 'reports' | 'skills';
/** «Ещё» and its sub-pages are separate pages, reached from the profile button. */
export type Route = FeedRoute | 'more' | 'more/bank' | 'more/journal' | 'more/settings';
export const FEED: FeedRoute[] = ['status', 'today', 'tasks', 'reports', 'skills'];
const ROUTES: Route[] = [...FEED, 'more', 'more/bank', 'more/journal', 'more/settings'];

export function parseRoute(hash: string): Route {
  const r = hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'status';
}
export const isFeed = (r: Route): r is FeedRoute => (FEED as string[]).includes(r);

