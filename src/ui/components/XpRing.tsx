// XP ring: gradient arc (#2563EB → #67E8F9) drawn from 0 when the screen opens; the level sits inside.
import { useId, type ReactNode } from 'react';

const R = 104;
const C = 2 * Math.PI * R;

export function XpRing({ level, into, needed, size, href, children }: { level: number; into: number; needed: number; size: number; href: string; children?: ReactNode }) {
  const gid = `xpg${useId().replace(/:/g, '')}`;
  const ratio = needed > 0 ? Math.min(1, Math.max(0, into / needed)) : 0;
  return (
    <a className="xp-ring" href={href} aria-label={`Уровень ${level}, ${into} из ${needed} XP`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 236 236" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2563EB" />
            <stop offset="1" stopColor="#67E8F9" />
          </linearGradient>
        </defs>
        <circle cx="118" cy="118" r={R} fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.10)" strokeWidth="12" />
        <circle className="xp-ring-arc" cx="118" cy="118" r={R} fill="none" stroke={`url(#${gid})`} strokeWidth="12" strokeLinecap="round"
          transform="rotate(-90 118 118)" strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - ratio)).toFixed(1)}
          style={{ ['--ring-c' as string]: C.toFixed(1) }} />
      </svg>
      <span className="xp-ring-body">
        <span className="xp-ring-label">Уровень</span>
        {children}
        <span className="xp-ring-label num">{into} / {needed} XP</span>
      </span>
    </a>
  );
}
