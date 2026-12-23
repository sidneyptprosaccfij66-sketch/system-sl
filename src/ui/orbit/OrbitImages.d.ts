import type { ReactElement, ReactNode } from 'react';
interface Props {
  images: (string | { src: string; alt?: string })[];
  shape?: 'ellipse' | 'circle' | 'infinity';
  baseWidth?: number; radiusX?: number; radiusY?: number; radius?: number; rotation?: number;
  duration?: number; itemSize?: number; itemRadius?: number | string; depth?: number; shadow?: number;
  hoverScale?: number; hoverSpeed?: number; showPath?: boolean; pathColor?: string; pathWidth?: number;
  paused?: boolean; intro?: boolean; className?: string; centerContent?: ReactNode;
  onItemClick?: (index: number, src: string) => void;
}
/** Pictures that travel along a closed path; drag sideways to spin them. */
export default function OrbitImages(props: Props): ReactElement;
