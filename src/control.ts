import { MAP_W } from '../engine/constants';
import { footing, PACE, RUN, solid, stride, walk } from '../engine/stride';
import { inMap } from '../engine/terrain';
import { game, type FrameAgent } from './game';

const KEYS: Record<string, string> = { w: 'up', W: 'up', ArrowUp: 'up', s: 'down', S: 'down', ArrowDown: 'down', a: 'left', A: 'left', d: 'right', D: 'right', ArrowLeft: 'turnl', ArrowRight: 'turnr', Shift: 'run' };
/** Turns held keys and the touch stick into steps, and shows them at once while the server catches up. */
class Control {
  private held = new Set<string>(); stick = { x: 0, y: 0 }; pos: { x: number; y: number } | null = null; moving = false; dir = { x: 0, y: 1 }; private sent = 0; private was = false; private who = -1; private stopped = 0;
  /** May the player steer right now? */
  get on() { const m = game.me; return !!m && !m.auto && !game.replay && game.link === 'open'; }
  key(e: KeyboardEvent, down: boolean): boolean { const k = KEYS[e.key]; if (!k) return false; if (down) { if (e.metaKey || e.ctrlKey || e.altKey || !this.on) return false; if (k !== 'run' && game.settings.paused && !e.repeat) game.notice('The world is paused. Press play to walk.'); this.held.add(k); } else this.held.delete(k); return true; }
  drop() { this.held.clear(); this.stick = { x: 0, y: 0 }; }
  /** left/right turning asked for by the arrow keys */ get turn() { return this.on ? (this.held.has('turnr') ? 1 : 0) - (this.held.has('turnl') ? 1 : 0) : 0; }
  /** sideways and forward, as the player sees it */
  want(map: boolean) { const h = (k: string) => this.held.has(k) ? 1 : 0; let x = h('right') - h('left') + this.stick.x, y = h('up') - h('down') + this.stick.y; if (map) x += h('turnr') - h('turnl'); const l = Math.hypot(x, y); if (l < 0.15) return null; return { x: x / Math.max(1, l), y: y / Math.max(1, l), run: this.held.has('run') || Math.hypot(this.stick.x, this.stick.y) > 0.93 }; }
  /** One drawn frame. Returns where the player's own person should be shown. */
  step(dt: number, yaw: number, map: boolean, f: FrameAgent): { x: number; y: number } {
    const now = performance.now(), m = game.me!; if (!this.pos || this.who !== m.id) { this.pos = { x: f.x, y: f.y }; this.who = m.id; } const p = this.pos, w = this.on && !m.busy && !m.ask && !game.settings.paused ? this.want(map) : null; this.moving = !!w;
    if (w) {
      const dx = Math.cos(yaw) * w.x + Math.sin(yaw) * w.y, dy = Math.sin(yaw) * w.x - Math.cos(yaw) * w.y, ty = game.terrain!.type, bs = game.soc?.buildings.filter(solid) ?? []; this.dir = { x: dx, y: dy }; const at = (x: number, y: number) => ty[Math.floor(y) * MAP_W + Math.floor(x)];
      const far = PACE * (w.run && m.needs.rest > 6 && m.health > 25 ? RUN : 1) * (m.health < 30 ? 0.7 : 1) * footing(at(p.x, p.y)) * dt; [p.x, p.y] = stride(p.x, p.y, dx, dy, far, (x, y) => !inMap(x, y) || !walk(at(x, y)), (x, y) => bs.some(b => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h));
      if (now - this.sent > 110) { this.sent = now; game.play({ do: 'move', x: Math.round(dx * 1000) / 1000, y: Math.round(dy * 1000) / 1000, ...(w.run ? { run: true } : {}) }); }
    } else if (this.was) { this.stopped = now; game.play({ do: 'move', x: 0, y: 0 }); }
    this.was = !!w; const ex = f.x - p.x, ey = f.y - p.y, e = Math.hypot(ex, ey); if (e > 3) { p.x = f.x; p.y = f.y; } else { const k = 1 - Math.exp(-dt * (w ? 1.1 : now - this.stopped < 350 ? 1.5 : 7)); p.x += ex * k; p.y += ey * k; } return p;
  }
}
export const control = new Control();
