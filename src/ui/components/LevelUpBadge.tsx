// Level Up emblem: dark glass seal (230 px) with a chrome level number, and an orbit ribbon
// tilted −14° that two comets ride. The front half of the ribbon is a clipped copy above the seal,
// and the comets switch z-index at the orbit's ends, so they pass behind and in front of it.
import { useId } from 'react';
import { orbitPath, scallopPath } from './badgeGeometry';

const SEAL = scallopPath(100, 100, 12, 76, 84);
const ORBIT = orbitPath(195, 128, 40);
const RIBBON = 'M67,60 a128,40 0 1,0 256,0 a128,40 0 1,0 -256,0';

function Comet({ n }: { n: 1 | 2 }) {
  return (
    <div className={`lvl-comet is-${n}`} style={{ offsetPath: `path("${ORBIT}")` }} aria-hidden="true">
      <svg width="36" height="28" viewBox="0 0 36 28">
        <path d="M18 0C19.6 9.6 23.4 12.3 36 14C23.4 15.7 19.6 18.4 18 28C16.4 18.4 12.6 15.7 0 14C12.6 12.3 16.4 9.6 18 0Z" fill="#8DB4FF" />
        <path d="M18 8C18.7 12 20.3 13.2 25 14C20.3 14.8 18.7 16 18 20C17.3 16 15.7 14.8 11 14C15.7 13.2 17.3 12 18 8Z" fill="#DCE8FF" />
      </svg>
    </div>
  );
}

function Ribbon({ front }: { front?: boolean }) {
  return (
    <svg className={`lvl-ribbon${front ? ' is-front' : ''}`} width="390" height="120" viewBox="0 0 390 120" aria-hidden="true">
      <path className="lvl-rib" pathLength={100} d={RIBBON} fill="none" stroke="#8DB4FF" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

export function LevelUpBadge({ level }: { level: number }) {
  const id = useId().replace(/:/g, '');
  const big = String(level).length > 2;
  return (
    <div className="lvl-stage" aria-hidden="true">
      <div className="lvl-orbit">
        <Ribbon />
        <div className="lvl-badge-pos">
          <div className="lvl-badge">
            <svg width="230" height="230" viewBox="0 0 200 200" className="lvl-seal">
              <defs>
                <linearGradient id={`${id}seal`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="rgba(70,80,104,.55)" /><stop offset=".5" stopColor="rgba(18,22,34,.62)" /><stop offset="1" stopColor="rgba(4,6,12,.78)" />
                </linearGradient>
                <linearGradient id={`${id}band`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="rgba(255,255,255,0)" /><stop offset=".5" stopColor="rgba(255,255,255,.22)" /><stop offset="1" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
                <clipPath id={`${id}clip`}><path d={SEAL} /></clipPath>
              </defs>
              <path d={SEAL} fill={`url(#${id}seal)`} stroke="rgba(255,255,255,.6)" strokeWidth="1.5" />
              <path d={SEAL} fill="none" stroke="rgba(141,180,255,.25)" strokeWidth="6" transform="translate(100 100) scale(.93) translate(-100 -100)" />
              <g clipPath={`url(#${id}clip)`}>
                <ellipse cx="80" cy="50" rx="64" ry="28" fill="rgba(255,255,255,.13)" />
                <g transform="rotate(25 100 100)"><rect className="lvl-sheen" x="70" y="-40" width="60" height="280" fill={`url(#${id}band)`} /></g>
              </g>
              <path d="M38 88l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="#F4F7FF" stroke="#0A0D16" strokeWidth="2.5" paintOrder="stroke" />
              <circle cx="55" cy="80" r="3.2" fill="#F4F7FF" stroke="#0A0D16" strokeWidth="2" paintOrder="stroke" />
            </svg>
            <span className={`num lvl-n is-shadow${big ? ' is-big' : ''}`}>{level}</span>
            <span className={`num lvl-n is-chrome${big ? ' is-big' : ''}`}>{level}</span>
            <span className="num lvl-unit is-shadow">lvl</span>
            <span className="num lvl-unit">lvl</span>
          </div>
        </div>
        <Comet n={1} />
        <Comet n={2} />
        <Ribbon front />
      </div>
    </div>
  );
}
