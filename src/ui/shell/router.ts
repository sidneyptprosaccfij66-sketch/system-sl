import { useEffect, useState } from 'react';
import { parseRoute, type Route } from './routes';

export { FEED, guideIdOf, isFeed, parseRoute, type FeedRoute, type Route } from './routes';

let previous: Route | null = null;
window.addEventListener('hashchange', (e) => { previous = parseRoute(new URL(e.oldURL).hash); });
/** The page before this one: pages reached from several places lead back to the right one. */
export const cameFrom = () => previous;

export function useRoute(): Route {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parseRoute(hash);
}
