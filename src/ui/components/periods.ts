export type Period = 'day' | 'week' | 'month' | 'year';
export const PERIODS: { key: Period; label: string }[] = [
  { key: 'day', label: 'День' }, { key: 'week', label: 'Неделя' }, { key: 'month', label: 'Месяц' }, { key: 'year', label: 'Год' },
];
export const PANEL_ID = 'report-panel';
export const tabId = (p: Period) => `report-tab-${p}`;
