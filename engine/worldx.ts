import type { World } from './types';
import { nearestBuilding } from './world';
export * from './world';
export const commons = (w: World, p: { x: number; y: number }) => nearestBuilding(w, p, b => b.kind === 'storehouse' && b.done);
