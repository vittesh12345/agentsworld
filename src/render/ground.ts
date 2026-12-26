import { MAP_H, MAP_W } from '../../engine/constants';
import { noise, T, type makeTerrain } from '../../engine/terrain';

/** The land itself, painted once per season into a big canvas, a few rows at a time so the page never stalls. */
const PX = 14; type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAL = [ // spring, summer, autumn, winter
  { grass: '#8fa653', grass2: '#7b9748', forest: '#5f7f42', fertile: '#8a8a48', sand: '#d8c08a', rock: '#a39a88', mount: '#80776c', high: '#b9b0a3', wet: '#b39c6c', shallow: '#5fa6a3', deep: '#2c6f80' },
  { grass: '#9aa84e', grass2: '#86993f', forest: '#5a773a', fertile: '#8f8640', sand: '#dfc78e', rock: '#aba08a', mount: '#857a6b', high: '#bdb2a0', wet: '#b69d69', shallow: '#5aa5a4', deep: '#276a7d' },
  { grass: '#b39a4c', grass2: '#a58540', forest: '#8a6c36', fertile: '#977a3f', sand: '#d6b984', rock: '#a59680', mount: '#7f7265', high: '#b5a896', wet: '#a98f62', shallow: '#5a9593', deep: '#2a6170' },
  { grass: '#dcdfda', grass2: '#cdd3d0', forest: '#b9c3bd', fertile: '#d2cfc2', sand: '#ddd4c2', rock: '#bdbcb8', mount: '#8c8a88', high: '#eceeed', wet: '#b9b3a5', shallow: '#8dbcc4', deep: '#3f7385' },
].map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, hex(v)])) as Record<string, RGB>);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Ground {
  ready: (HTMLCanvasElement | null)[] = [null, null, null, null]; mini: HTMLCanvasElement | null = null; private job: { s: number; row: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null = null; private f: Record<string, Float32Array>;
  constructor(private t: ReturnType<typeof makeTerrain>, private seed: number) {
    const mask = (...k: number[]) => { const a = new Float32Array(MAP_W * MAP_H); for (let i = 0; i < a.length; i++) a[i] = k.includes(t.type[i]) ? 1 : 0; return a; };
    this.f = { water: mask(T.DEEP, T.SHALLOW), deep: mask(T.DEEP), sand: mask(T.SAND), rock: mask(T.ROCK), mount: mask(T.MOUNTAIN, T.CAVE), forest: mask(T.FOREST), fertile: mask(T.FERTILE), elev: t.elev };
  }
  private at(k: string, x: number, y: number) { const f = this.f[k]; x -= 0.5; y -= 0.5; const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi; const g = (X: number, Y: number) => f[Math.min(MAP_H - 1, Math.max(0, Y)) * MAP_W + Math.min(MAP_W - 1, Math.max(0, X))]; return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v; }
  /** Works on the wanted season for at most `ms`. Returns the best canvas there is. */
  get(season: number, ms = 7): HTMLCanvasElement | null {
    if (!this.ready[season]) { if (this.job?.s !== season) { const c = document.createElement('canvas'); c.width = MAP_W * PX; c.height = MAP_H * PX; this.job = { s: season, row: 0, c, g: c.getContext('2d')! }; } const j = this.job!, end = performance.now() + (this.ready.some(Boolean) ? ms : 30); while (j.row < c_h && performance.now() < end) this.band(j, 7); if (j.row >= c_h) { this.ready[season] = j.c; this.job = null; if (!this.mini || season >= 0) { const m = document.createElement('canvas'); m.width = MAP_W * 2; m.height = MAP_H * 2; m.getContext('2d')!.drawImage(j.c, 0, 0, m.width, m.height); this.mini = m; } } }
    return this.ready[season] ?? this.ready.find(Boolean) ?? null;
  }
  get progress() { return this.job ? this.job.row / c_h : 1; }
  private band(j: NonNullable<Ground['job']>, rows: number) {
    const W = MAP_W * PX, n = Math.min(rows, c_h - j.row), img = j.g.createImageData(W, n), d = img.data, p = PAL[j.s], s = this.seed % 1000; const snow = j.s === 3;
    for (let r = 0; r < n; r++) for (let X = 0; X < W; X++) {
      const Y = j.row + r, x = X / PX, y = Y / PX; const w1 = noise(x * 1.1, y * 1.1, s) - 0.5, w2 = noise(x * 1.1 + 40, y * 1.1, s) - 0.5, fine = noise(x * 5, y * 5, s + 3) - 0.5, grain = noise(x * 13, y * 13, s + 8) - 0.5; const qx = x + w1 * 1.1 + fine * 0.25, qy = y + w2 * 1.1 + fine * 0.25;
      const big = noise(x * 0.22, y * 0.22, s + 20); let c = mix(p.grass, p.grass2, smooth(0.3, 0.7, big)); c = mix(c, p.forest, smooth(0.35, 0.65, this.at('forest', qx, qy)) * 0.85); c = mix(c, p.fertile, smooth(0.3, 0.7, this.at('fertile', qx, qy)) * 0.8);
      const rock = this.at('rock', qx, qy); if (rock > 0.3) c = mix(c, p.rock, smooth(0.36, 0.56, rock + fine * 0.2)); const sand = this.at('sand', qx, qy); if (sand > 0.2) c = mix(c, p.sand, smooth(0.3, 0.5, sand));
      let l = grain * 9 + fine * 9;
      const m = this.at('mount', x + w1 * 0.7, y + w2 * 0.7); if (m > 0.4) { const e = this.at('elev', qx, qy), ex = this.at('elev', qx + 0.8, qy + 0.9), ridge = Math.abs(noise(x * 0.55, y * 0.75, s + 31) - 0.5) * 2, slab = noise(x * 1.6 + y * 0.5, y * 0.7, s + 33); const a = smooth(0.45, 0.53, m); let k = mix(p.mount, p.high, smooth(0.9, 1.25, e + (0.5 - ridge) * 0.3)); k = mix(k, [k[0] * 0.66, k[1] * 0.66, k[2] * 0.72], smooth(0.35, 0.85, ridge)); c = mix(c, k, a); l += a * ((e - ex) * 260 + (slab - 0.5) * 26); if (m < 0.62) l -= (1 - Math.abs(m - 0.52) / 0.1) * 26 * a; }
      const wa = this.at('water', x + w1 * 0.6, y + w2 * 0.6); if (wa > 0.3) { c = mix(c, p.wet, smooth(0.3, 0.46, wa) * 0.8); if (wa > 0.44) { const edge = smooth(0.44, 0.5, wa); const de = smooth(0.35, 0.8, this.at('deep', qx, qy)); let k = mix(p.shallow, p.deep, de * 0.9 + smooth(0.6, 1, wa) * 0.12); if (wa < 0.53) k = mix(k, [236, 240, 226], snow ? 0.7 : 0.45); l = grain * 4 + (noise(x * 1.3, y * 5, s + 60) - 0.5) * 12; c = mix(c, k, edge); } }
      const o = (r * W + X) * 4; d[o] = c[0] + l; d[o + 1] = c[1] + l; d[o + 2] = c[2] + l * 0.8; d[o + 3] = 255;
    }
    j.g.putImageData(img, 0, j.row); j.row += n;
  }
}
const c_h = MAP_H * PX;
