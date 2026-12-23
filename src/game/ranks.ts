import type { Rank } from './types';

/** Rank → base points (spec §3.1). */
export const RANK_POINTS: Record<Rank, number> = { E: 1, D: 2, C: 3, B: 5, A: 8, S: 13 };

export const clampPoints = (p: number): number => Math.min(50, Math.max(1, Math.round(p)));
