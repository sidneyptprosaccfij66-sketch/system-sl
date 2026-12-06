// Rank crest look per rank (redesign spec §4а): colours and which ornaments it gets.
import type { Rank } from '../../game/types';

export interface RankLook {
  /** Light / dark end of the edge gradient. */
  c1: string;
  c2: string;
  /** Opacity of the soft glow behind the crest (0 = none). */
  glow: number;
  /** Second inner line (C and up). */
  double: boolean;
  /** Light sweep across the core (B and up). */
  shine: boolean;
  /** Rotating conic edge (A, S); null = static gradient edge. */
  spin: string | null;
  /** Glow breathes (A, S). */
  pulse: boolean;
  /** Spark on an orbit (S). */
  orbit: boolean;
  /** Edge thickness in px. */
  edge: number;
}

export const RANK_STYLE: Record<Rank, RankLook> = {
  E: { c1: '#A3ADBE', c2: '#566173', glow: 0, double: false, shine: false, spin: null, pulse: false, orbit: false, edge: 2 },
  D: { c1: '#5EEAD4', c2: '#0D9488', glow: 0.38, double: false, shine: false, spin: null, pulse: false, orbit: false, edge: 2.5 },
  C: { c1: '#7CB4FF', c2: '#2563EB', glow: 0.45, double: true, shine: false, spin: null, pulse: false, orbit: false, edge: 2.5 },
  B: { c1: '#C4B5FD', c2: '#7C3AED', glow: 0.5, double: true, shine: true, spin: null, pulse: false, orbit: false, edge: 2.5 },
  A: {
    c1: '#FDE68A', c2: '#D97706', glow: 0.5, double: true, shine: true, pulse: true, orbit: false, edge: 3,
    spin: 'conic-gradient(from 0deg, #D97706, #FFFFFF 12%, #FDE68A 25%, #D97706 50%, #FFFBEB 62%, #FDE68A 75%, #D97706)',
  },
  S: {
    c1: '#FB7185', c2: '#BE123C', glow: 0.6, double: true, shine: true, pulse: true, orbit: true, edge: 3,
    spin: 'conic-gradient(from 0deg, #FB7185, #F472B6, #A78BFA, #38BDF8, #5EEAD4, #FDE68A, #FB7185)',
  },
};

/** Corner radius of a crest of side `size` (≈ 28 %, like a checkbox). */
export const crestRadius = (size: number): number => Math.round(size * 0.28);

/** Levels at which each rank starts (mirrors game/levels.hunterRank). */
export const RANK_FROM: Record<Rank, number> = { E: 1, D: 10, C: 20, B: 35, A: 50, S: 75 };
