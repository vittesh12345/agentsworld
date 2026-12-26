import { kit, shade } from './people';
const { line, blob, poly } = kit; type C = CanvasRenderingContext2D;
/** Plants and rocks are painted once per season and reused, so a whole forest costs one drawImage each. */
const cache = new Map<string, HTMLCanvasElement>(); const R = 96; const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
const LEAF = [['#7fa04a', '#658a3c', '#94b45c'], ['#5f8a3c', '#4a7332', '#7aa34c'], ['#c4762e', '#a4582a', '#dc9a40'], ['#d9dedd', '#a9b4b2', '#f2f5f3']], PINE = [['#4c7446', '#3a5e3a'], ['#446c40', '#335637'], ['#4f6b3c', '#3f5733'], ['#7d9488', '#e8eeec']];
/** Size in tiles: width, height, and where the foot is. */
const BOX: Record<string, [number, number]> = { tree: [2.4, 3.1], berry: [1.3, 1.2], root: [1, 0.9], wildgrain: [1.2, 1.2], herb: [0.9, 0.9], reed: [1.1, 1.6], rock: [1.5, 1.3], flint: [1.1, 0.9], clay: [1.2, 0.8], ore: [1.4, 1.2], shell: [0.8, 0.6], fishing: [1.2, 0.8] };
export function sprite(kind: string, v: number, season: number, full: number): { c: HTMLCanvasElement; w: number; h: number } {
  const [w, h] = BOX[kind], key = `${kind}|${v}|${season}|${full}`; let c = cache.get(key); if (!c) { c = document.createElement('canvas'); c.width = w * R; c.height = h * R; const g = c.getContext('2d')!; g.scale(R, R); g.translate(w / 2, h - 0.12); g.lineCap = 'round'; paint(g, kind, v, season, full); cache.set(key, c); } return { c, w, h };
}
function paint(c: C, kind: string, v: number, s: number, full: number) {
  const r = (i: number) => rnd(v * 13 + i + 1), snow = s === 3;
  switch (kind) {
    case 'tree': {
      if (v % 3 === 2) { const [a, b] = PINE[s]; line(c, '#5a4230', 0.17, 0, 0, 0, -0.6); for (let i = 0; i < 4; i++) { const y = -0.35 - i * 0.55, w = 0.85 - i * 0.18; poly(c, snow ? PINE[1][0] : a, -w, y, 0, y - 0.95, w, y); poly(c, 'rgba(15,30,20,.22)', -w, y, 0, y - 0.95, -w * 0.12, y); if (snow) poly(c, b, -w * 0.55, y - 0.36, 0, y - 0.95, w * 0.62, y - 0.32, w * 0.2, y - 0.45, 0, y - 0.32, -w * 0.25, y - 0.47); } return; }
      line(c, '#6a4c34', 0.2, 0, 0, 0.02, -0.9); line(c, '#6a4c34', 0.1, 0, -0.75, -0.42, -1.4); line(c, '#6a4c34', 0.1, 0.02, -0.8, 0.42, -1.45); line(c, 'rgba(255,230,190,.2)', 0.05, 0.06, -0.05, 0.07, -0.8);
      if (snow) { for (const [x, y] of [[-0.42, -1.4], [0.42, -1.45], [0, -1.6]]) for (let i = 0; i < 4; i++) line(c, '#6a4c34', 0.045, x * 0.7, y * 0.86, x + (r(i) - 0.5) * 0.9, y - 0.35 - r(i + 4) * 0.55); line(c, '#f2f5f3', 0.06, -0.3, -1.3, -0.5, -1.55); line(c, '#f2f5f3', 0.06, 0.3, -1.33, 0.52, -1.62); return; }
      const [a, b, d] = LEAF[s]; const P = [[-0.55, -1.35, 0.5], [0.55, -1.4, 0.5], [0, -1.2, 0.55], [-0.28, -1.95, 0.52], [0.33, -2, 0.5], [0, -2.3, 0.42]]; for (const [x, y, q] of P) blob(c, b, x, y + 0.08, q + 0.02); for (const [x, y, q] of P) blob(c, a, x + 0.05, y - 0.02, q * 0.92); for (const [x, y, q] of P) blob(c, d, x + q * 0.32, y - q * 0.34, q * 0.42, q * 0.34); if (s === 0 && v % 3 === 1) for (let i = 0; i < 16; i++) blob(c, '#f3d9d8', (r(i) - 0.5) * 1.5, -1.1 - r(i + 20) * 1.4, 0.055); return;
    }
    case 'berry': { const [a, b, d] = snow ? ['#8d8a6f', '#6f6d58', '#dfe4e2'] : LEAF[s === 2 ? 1 : s]; blob(c, b, 0, -0.3, 0.55, 0.36); blob(c, a, -0.2, -0.42, 0.34, 0.3); blob(c, a, 0.22, -0.45, 0.34, 0.32); blob(c, d, 0.26, -0.58, 0.17, 0.12); for (let i = 0; i < Math.round(full * 13); i++) { const x = (r(i) - 0.5) * 0.9, y = -0.18 - r(i + 30) * 0.5; blob(c, '#8f2347', x, y, 0.055); blob(c, '#e07a98', x + 0.015, y - 0.02, 0.018); } return; }
    case 'root': for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.12; line(c, snow ? '#9aa184' : i % 2 ? '#6d9142' : '#87a955', 0.055, x * 0.4, 0, x * 1.7, -0.32 - r(i) * 0.25); } if (full > 0.3) for (let i = 0; i < 3; i++) blob(c, '#c9925a', -0.16 + i * 0.16, 0.01, 0.075, 0.055); return;
    case 'wildgrain': for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.1, h = 0.5 + r(i) * 0.4, t = x * 1.25; line(c, s === 0 ? '#93a953' : snow ? '#b9ad8a' : '#c6a24a', 0.03, x, 0, t, -h); if (full > 0.25) blob(c, s === 0 ? '#adbd68' : '#e2bd5c', t + 0.01, -h - 0.05, 0.04, 0.1, 0.15); } return;
    case 'herb': for (let i = 0; i < 7; i++) { const a = -2.7 + i * 0.36; blob(c, i % 2 ? '#5b8f58' : '#7bb06e', Math.cos(a) * 0.2, Math.sin(a) * 0.22, 0.15, 0.06, a); } if (full > 0.3) for (let i = 0; i < 4; i++) { line(c, '#5b8f58', 0.02, 0, -0.1, (i - 1.5) * 0.15, -0.5); blob(c, '#b894cf', (i - 1.5) * 0.15, -0.52, 0.055, 0.07); } return;
    case 'reed': for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.1, h = (0.75 + r(i) * 0.55) * (0.45 + full * 0.55); line(c, snow ? '#b7ab84' : i % 2 ? '#7c9450' : '#98a75c', 0.035, x, 0, x * 1.35, -h); if (i % 3 === 0) line(c, '#6d4a2c', 0.075, x * 1.32, -h + 0.04, x * 1.36, -h - 0.14); } return;
    case 'rock': case 'ore': { const g = kind === 'ore' ? 0.95 : 1; poly(c, '#7f786d', -0.6 * g, 0, -0.52, -0.45, -0.16, -0.78, 0.25, -0.72, 0.58, -0.32, 0.62 * g, 0); poly(c, '#a79f92', -0.16, -0.78, 0.25, -0.72, 0.58, -0.32, 0.1, -0.4); poly(c, '#938b7f', -0.16, -0.78, 0.1, -0.4, 0.05, 0, -0.34, 0, -0.52, -0.45); if (kind === 'ore') for (let i = 0; i < 6; i++) blob(c, i % 2 ? '#3f9b7f' : '#63c0a0', -0.32 + r(i) * 0.7, -0.12 - r(i + 9) * 0.42, 0.075, 0.05, r(i) * 3); if (snow) poly(c, '#f2f5f3', -0.3, -0.64, -0.16, -0.78, 0.25, -0.72, 0.44, -0.5, 0.1, -0.56, -0.05, -0.62); return; }
    case 'flint': poly(c, '#4b4a4d', -0.4, 0, -0.28, -0.32, 0, -0.18, 0.05, 0); poly(c, '#6c6a6e', -0.28, -0.32, -0.1, -0.36, 0, -0.18); poly(c, '#39383b', 0, 0, 0.12, -0.4, 0.38, -0.2, 0.42, 0); poly(c, '#7d7a80', 0.12, -0.4, 0.3, -0.36, 0.38, -0.2, 0.2, -0.22); return;
    case 'clay': blob(c, '#8f5136', 0, -0.05, 0.52, 0.17); blob(c, '#b5704c', 0.02, -0.12, 0.4, 0.15); blob(c, '#cc8a63', 0.08, -0.17, 0.2, 0.06); return;
    case 'shell': for (let i = 0; i < 1 + Math.round(full * 4); i++) { const x = (r(i) - 0.5) * 0.55, y = -r(i + 7) * 0.24; c.fillStyle = i % 2 ? '#f5e7d6' : '#e8c3ae'; c.beginPath(); c.arc(x, y, 0.09, Math.PI, 0); c.fill(); line(c, '#b98c74', 0.012, x, y, x, y - 0.08); } return;
    default: return;
  }
}
export { shade };
