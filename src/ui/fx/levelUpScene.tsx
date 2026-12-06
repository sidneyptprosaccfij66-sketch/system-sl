// Full-screen System window for LEVEL_UP / RANK_UP (spec §5 «Level Up»).
// «LEVEL UP» → «Уровень N» → emblem with orbiting comets → rank line → XP tiles → «Продолжить».
// RANK UP uses the same window with the new rank crest in the centre. It waits for the player.
import { useEffect, useRef } from 'react';
import type { Rank } from '../../game/types';
import { hunterRank, totalXpForLevel } from '../../game/levels';
import { LevelUpBadge } from '../components/LevelUpBadge';
import { RankCrest } from '../components/RankCrest';
import { RANK_FROM } from '../components/rankStyle';
import { plural } from '../components/format';

const ORDER: Rank[] = ['E', 'D', 'C', 'B', 'A', 'S'];
const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');

function rankLine(level: number): string {
  const rank = hunterRank(level);
  const next = ORDER[ORDER.indexOf(rank) + 1];
  if (!next) return `Ранг ${rank} — высший`;
  const left = RANK_FROM[next] - level;
  return `Ранг ${rank}, до ранга ${next} ещё ${left} ${plural(left, ['уровень', 'уровня', 'уровней'])}`;
}

export function LevelUpScene({ variant, from, to, xp = 0, onDone }: { variant: 'level' | 'rank'; from: number | Rank; to: number | Rank; xp?: number; onDone: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const done = useRef(false);
  const word = variant === 'level' ? 'LEVEL UP' : 'RANK UP';
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };

  useEffect(() => {
    btn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const level = typeof to === 'number' ? to : 0;
  const total = Math.max(xp, totalXpForLevel(level));
  const toNext = Math.max(0, totalXpForLevel(level + 1) - total);

  return (
    <div className="scene scene-levelup" role="dialog" aria-modal="true" aria-label={`${word}: ${from} → ${to}`}>
      <div className="lvl-glow" aria-hidden="true" />
      <div className="lvl-head">
        <span className="lvl-kicker">{word}</span>
        <h2 className="lvl-title">{variant === 'level' ? `Уровень ${to}` : `Ранг ${to}`}</h2>
      </div>
      {variant === 'level'
        ? <LevelUpBadge level={level} />
        : <div className="lvl-crest"><RankCrest rank={to as Rank} size={150} /></div>}
      <p className="lvl-sub">{variant === 'level' ? rankLine(level) : `Ранг ${from} → ${to}`}</p>
      {variant === 'level' && (
        <div className="lvl-tiles">
          <div className="glass lvl-tile"><span className="lvl-tile-k">Всего XP</span><span className="num lvl-tile-v">{fmt(total)}</span></div>
          <div className="glass lvl-tile"><span className="lvl-tile-k">До уровня {level + 1}</span><span className="num lvl-tile-v">{fmt(toNext)} XP</span><span className="lvl-tile-s">осталось</span></div>
        </div>
      )}
      <button ref={btn} type="button" className="lvl-go tap" onClick={finish}>Продолжить</button>
    </div>
  );
}
