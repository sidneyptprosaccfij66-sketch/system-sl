// The liquid glass switch in its three roles: tabs, a choice inside a form, the bottom menu.
import type { ReactNode } from 'react';
import type { FeedRoute } from '../shell/router';
import GlassSwitch from '../glass/GlassSwitch';

export interface Option<T extends string> { value: T; label: ReactNode; /** Full name when the label is shortened. */ name?: string; id?: string }

export function Switcher<T extends string>({ label, value, options, onChange, tabs, controls, className = '' }: {
  label: string; value: T; options: Option<T>[]; onChange: (value: T) => void; tabs?: boolean; controls?: string; className?: string;
}) {
  return (
    <GlassSwitch className={`n-switch ${className}`} role={tabs ? 'tablist' : 'radiogroup'} aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" id={o.id} role={tabs ? 'tab' : 'radio'} aria-label={o.name} aria-controls={controls}
          {...{ [tabs ? 'aria-selected' : 'aria-checked']: o.value === value }}
          className={o.value === value ? 'active' : undefined} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </GlassSwitch>
  );
}

// Outlines from lucide.dev (ISC license). The lens redraws them, so only plain stroked shapes work here.
const ICONS: Record<FeedRoute, ReactNode> = {
  status: <><path d="m12 14 4-4" /><path d="M3.34 19a10 10 0 1 1 17.32 0" /></>,
  today: <><path d="M8 2v3" /><path d="M16 2v3" /><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18" /><path d="M8 13h.01" /><path d="M12 13h.01" /><path d="M16 13h.01" /><path d="M8 17h.01" /><path d="M12 17h.01" /><path d="M16 17h.01" /></>,
  tasks: <><path d="M13 5h8" /><path d="M13 12h8" /><path d="M13 19h8" /><path d="m3 17 2 2 4-4" /><path d="m3 7 2 2 4-4" /></>,
  reports: <><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>,
  skills: <><path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526" /><circle cx="12" cy="8" r="6" /></>,
};
const ITEMS: [FeedRoute, string][] = [['status', 'Статус'], ['today', 'Сегодня'], ['tasks', 'Задания'], ['reports', 'Отчёты'], ['skills', 'Навыки']];

export function Menu({ active, onGo }: { active: FeedRoute | null; onGo: (route: FeedRoute) => void }) {
  return (
    <GlassSwitch as="nav" className="n-menu" aria-label="Разделы">
      {ITEMS.map(([route, label]) => (
        <button key={route} type="button" className={route === active ? 'active' : undefined} onClick={() => onGo(route)} {...(route === 'status' && { 'data-fly-target': '' })}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[route]}</svg>
          {label}
        </button>
      ))}
    </GlassSwitch>
  );
}
