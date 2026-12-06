// Rank crest: rounded square that gets richer with the rank (glow → double line → shine →
// running edge and pulse → orbiting spark). Layers share the corner radius: calc(var(--R) - inset).
import type { CSSProperties } from 'react';
import type { Rank } from '../../game/types';
import { RANK_STYLE, crestRadius } from './rankStyle';

export function RankCrest({ rank, size, label }: { rank: Rank; size: number; label?: string }) {
  const look = RANK_STYLE[rank];
  const core = look.edge;
  const style = {
    '--c1': look.c1,
    '--c2': look.c2,
    '--R': `${crestRadius(size)}px`,
    width: size,
    height: size,
  } as CSSProperties;
  const inset = (px: number): CSSProperties => ({ inset: px, borderRadius: `calc(var(--R) - ${px}px)` });
  const line = Math.max(5, Math.round(size * 0.085));
  return (
    <span className={`crest is-${rank}`} role="img" aria-label={label ?? `Ранг ${rank}`} style={style} data-rank={rank}>
      {look.glow > 0 && <span className={`l glow${look.pulse ? ' pulse' : ''}`} style={{ opacity: look.glow }} />}
      {look.orbit && <span className="orb" aria-hidden="true"><span /></span>}
      <span className="l edge">{look.spin && <span className="spin" style={{ background: look.spin }} />}</span>
      <span className="l core" style={inset(core)} />
      {look.double && <><span className="l line" style={inset(line)} /><span className="l core" style={inset(line + 1.5)} /></>}
      {look.shine && <span className="l shine-box" style={inset(3)}><span className="shine" /></span>}
      <span className="letter" aria-hidden="true" style={{ fontSize: Math.round(size * 0.43) }}>{rank}</span>
    </span>
  );
}
