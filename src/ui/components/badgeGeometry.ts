// SVG paths for the Level Up emblem: a scalloped seal and the orbit ellipse around it.

/** Seal with `lobes` round bumps: points on radius `r`, each bump's control point beyond `R`. Starts at the top. */
export function scallopPath(cx: number, cy: number, lobes: number, r: number, R: number): string {
  const at = (rad: number, a: number) => `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  const angle = (i: number) => (i / lobes) * Math.PI * 2 - Math.PI / 2;
  let d = `M${at(r, angle(0))}`;
  for (let i = 1; i <= lobes; i++) d += ` Q${at(R + 14, angle(i - 0.5))} ${at(r, angle(i))}`;
  return `${d}Z`;
}

/** Closed ellipse centred at x = `cx`, y = 0, drawn as two arcs from its left edge (CSS offset-path friendly). */
export function orbitPath(cx: number, rx: number, ry: number): string {
  return `M${cx - rx},0 a${rx},${ry} 0 1,0 ${2 * rx},0 a${rx},${ry} 0 1,0 ${-2 * rx},0 z`;
}
