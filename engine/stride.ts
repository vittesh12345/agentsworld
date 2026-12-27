import { T, walk } from './terrain';
import type { Building } from './types';

/** Walking by hand. The server and the page share this, so the page can show a step before the server confirms it. */
export const PACE = 3.1; export const RUN = 1.65; // tiles in a real second
/** Things you walk around rather than through. */
export const solid = (b: Pick<Building, 'kind' | 'done'>) => b.done && b.kind !== 'field' && b.kind !== 'campfire' && b.kind !== 'pen';
export const footing = (t: number) => t === T.SHALLOW ? 0.5 : t === T.FOREST ? 0.92 : t === T.ROCK ? 0.85 : 1;
export { walk };
/** Moves along (dx, dy), sliding past what is in the way. Someone already inside something may always step out. */
export function stride(x: number, y: number, dx: number, dy: number, far: number, wall: (x: number, y: number) => boolean, block: (x: number, y: number) => boolean): [number, number] {
  const l = Math.hypot(dx, dy); if (l < 0.01) return [x, y]; dx /= l; dy /= l; const m = 0.18, open = (X: number, Y: number) => !wall(X, Y) && (!block(X, Y) || block(x, y));
  for (let left = Math.min(far, 3); left > 0; left -= 0.2) { const d = Math.min(0.2, left), X = x + dx * d, Y = y + dy * d, ex = Math.sign(dx) * m * Math.min(1, Math.abs(dx) * 2), ey = Math.sign(dy) * m * Math.min(1, Math.abs(dy) * 2); const clear = (px: number, py: number, qx: number, qy: number) => open(px, py) && open(px + qx, py + qy); /* where the feet land and a little ahead of them */ if (clear(X, Y, ex, ey)) { x = X; y = Y; } else if (clear(X, y, ex, 0)) x = X; else if (clear(x, Y, 0, ey)) y = Y; else break; } return [x, y];
}
