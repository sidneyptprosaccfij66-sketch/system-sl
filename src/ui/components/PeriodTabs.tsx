// «День · Неделя · Месяц · Год»: glass tablist with a sliding highlight; ←/→, Home, End move between tabs.
import { useRef, type CSSProperties, type KeyboardEvent } from 'react';

export type Period = 'day' | 'week' | 'month' | 'year';
export const PERIODS: { key: Period; label: string }[] = [
  { key: 'day', label: 'День' }, { key: 'week', label: 'Неделя' }, { key: 'month', label: 'Месяц' }, { key: 'year', label: 'Год' },
];
export const PANEL_ID = 'rp-panel';
export const tabId = (p: Period) => `rp-tab-${p}`;

export function PeriodTabs({ value, onChange }: { value: Period; onChange(p: Period): void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = PERIODS.findIndex((p) => p.key === value);
  const move = (i: number) => {
    const n = (i + PERIODS.length) % PERIODS.length;
    onChange(PERIODS[n].key);
    refs.current[n]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const to = ({ ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: PERIODS.length - 1 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
  };
  return (
    <div className="glass rp-tabs" role="tablist" aria-label="Период" onKeyDown={onKey} style={{ '--i': index } as CSSProperties}>
      <span className="rp-tabs-ind" aria-hidden="true" />
      {PERIODS.map((p, i) => (
        <button key={p.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={tabId(p.key)}
          aria-selected={p.key === value} aria-controls={PANEL_ID} tabIndex={p.key === value ? 0 : -1}
          className="rp-tab" onClick={() => onChange(p.key)}>{p.label}</button>
      ))}
    </div>
  );
}
