// Where the «now» line stands in the day plan, in px from the top of the feed.
// Each card covers the time from its start to its end (or to the next card's start when they overlap);
// the gap between two cards covers the free time between them. So the line moves steadily down the day.
export interface NowRow { top: number; height: number; start: number; end?: number }

export function nowOffset(rows: NowRow[], now: number): number | null {
  if (!rows.length) return null;
  if (now <= rows[0].start) return rows[0].top;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const next = rows[i + 1];
    const end = Math.max(r.start, Math.min(r.end ?? r.start + 60, next ? next.start : Infinity));
    const bottom = r.top + r.height;
    if (now < end) return r.top + r.height * ((now - r.start) / (end - r.start));
    if (!next) return bottom;
    if (now < next.start) return bottom + (next.top - bottom) * ((now - end) / (next.start - end));
  }
  return rows[rows.length - 1].top + rows[rows.length - 1].height;
}
