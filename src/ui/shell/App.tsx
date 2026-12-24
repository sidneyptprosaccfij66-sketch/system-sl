// Signed-in app: one page at a time, the menu, reminders and game events.
import { useLayoutEffect, useRef } from 'react';
import { Menu } from '../components/Switcher';
import { Fx } from '../fx/Fx';
import { useLite } from '../fx/lite';
import { useEntrance } from '../fx/movement';
import { Reminders } from '../fx/Notices';
import { Backdrop, useCardLens } from '../glass/CardGlass';
import { BankScreen } from '../screens/Bank';
import { GuideScreen, GuidesScreen } from '../screens/Guides';
import { JournalScreen } from '../screens/Journal';
import { MoreScreen } from '../screens/More';
import { ReportsScreen } from '../screens/Reports';
import { SettingsScreen } from '../screens/Settings';
import { SkillsScreen } from '../screens/Skills';
import { StatusScreen } from '../screens/Status';
import { TasksScreen } from '../screens/Tasks';
import { TodayScreen } from '../screens/Today';
import { isFeed, useRoute, type Route } from './router';

const SCREENS = {
  status: StatusScreen, today: TodayScreen, tasks: TasksScreen, reports: ReportsScreen, skills: SkillsScreen,
  guides: GuidesScreen, guide: GuideScreen,
  more: MoreScreen, 'more/bank': BankScreen, 'more/journal': JournalScreen, 'more/settings': SettingsScreen,
} satisfies Record<Route, unknown>;
/** Glass is for screens that are looked at; screens with lists stay white. */
const GLASS: Route[] = ['status', 'reports'];

export function App({ onSignOut }: { onSignOut?: () => void }) {
  const route = useRoute();
  const Screen = SCREENS[route];
  const page = useRef<HTMLDivElement>(null);
  const glass = !useLite() && GLASS.includes(route);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [route]);
  useEntrance(page, route);
  useCardLens(page, glass);
  return (
    <div ref={page} className={glass ? 'app is-glass' : 'app'} data-section={route} data-app-ready="">
      {glass && <Backdrop />}
      <Screen onSignOut={onSignOut} />
      <Menu active={isFeed(route) ? route : null} onGo={(to) => {
        if (to === route) window.scrollTo(0, 0);
        else location.hash = `#/${to}`;
      }} />
      <Reminders />
      <Fx />
    </div>
  );
}
