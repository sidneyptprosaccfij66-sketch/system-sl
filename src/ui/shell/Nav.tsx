import type { FeedRoute } from './router';

// Line icons: 20 px, stroke 1.6.
const ICONS: Record<FeedRoute, string[]> = {
  status: ['M12 3a9 9 0 1 0 9 9', 'M12 7a5 5 0 1 0 5 5', 'M12 12l7-7', 'M16 5h3v3'],
  today: ['M4 6h16v14H4z', 'M4 10h16', 'M9 3v5', 'M15 3v5', 'M12 14v3h3'],
  tasks: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6l1 1 2-2', 'M4 12l1 1 2-2', 'M4 18l1 1 2-2'],
  reports: ['M6 3h9l4 4v14H6z', 'M14 3v5h5', 'M9 12h7', 'M9 16h5'],
  skills: ['M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z'],
};
const ITEMS: [FeedRoute, string][] = [['status', 'Статус'], ['today', 'Сегодня'], ['tasks', 'Задания'], ['reports', 'Отчёты'], ['skills', 'Навыки']];

export function Nav({ active, onGo }: { active: FeedRoute | null; onGo: (r: FeedRoute) => void }) {
  return (
    <nav className="nav" aria-label="Разделы">
      {ITEMS.map(([r, label]) => (
        <a key={r} href={`#/${r}`} className="nav-link" aria-label={label} aria-current={active === r ? 'page' : undefined}
          onClick={(e) => { e.preventDefault(); onGo(r); }} {...(r === 'status' ? { 'data-fly-target': '' } : {})}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICONS[r].map((d, i) => <path key={i} d={d} />)}
          </svg>
          <span aria-hidden="true">{label}</span>
        </a>
      ))}
    </nav>
  );
}
