// The sign of the app: an S that fills up like a level, its tip is «now». The icon has the same shape (scripts/icons.mjs).
const S = 'M158 330C170 378 210 402 260 402C318 402 358 374 358 328C358 282 318 268 258 254C200 241 160 226 160 182C160 138 200 110 254 110C302 110 338 132 350 174';

export const Mark = () => (
  <svg className="mark" viewBox="110 64 294 384" fill="none" strokeWidth="62" aria-hidden="true">
    <path d={S} pathLength="1000" /><path d={S} pathLength="1000" />
  </svg>
);
