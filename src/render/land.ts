import { MAP_H, MAP_W } from '../../engine/constants';

/** Where the eye is. `yaw` 0 looks up the map; `f` is the lens, in pixels; `hy` the horizon, `cx` the middle of the view. */
export interface Eye { x: number; y: number; yaw: number; h: number; f: number; cx: number; hy: number }
export interface Patch { c: HTMLCanvasElement; x: number; y: number; size: number; n: number }
type RGB = [number, number, number];

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D far, near; uniform vec2 size, map, eye, dir; uniform vec4 lens, patchAt; uniform vec3 high, low, hill; uniform float t, still, cloudy, snow; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float ridge(float a, float s) { float k = a * s; return noise(vec2(cos(a) * s, sin(a) * s) + 40.) * .7 + noise(vec2(cos(a) * s, sin(a) * s) * 2.7 + 9.) * .3; }
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) * vec2(1); float f = lens.x, cx = lens.y, hy = lens.z, h = lens.w; vec2 right = vec2(-dir.y, dir.x);
  float side = (px.x - cx) / f, below = px.y - hy, d = f * h / max(below, .35); vec2 w = eye + dir * d + right * side * d;
  vec3 a = texture(far, w / map).rgb; vec2 q = (w - patchAt.xy) / patchAt.z; vec3 b = texture(near, clamp(q, 0., 1.)).rgb; vec2 e = min(q, 1. - q); a = mix(a, b, smoothstep(0., .06, min(e.x, e.y)));
  float wet = smoothstep(.03, .12, a.b - a.r), close = 1. - smoothstep(5., 20., d);
  float grain = noise(w * 11.) * .5 + noise(w * 27.) * .5; a *= 1. + (grain - .5) * .3 * close * (1. - wet * .8);
  if (snow < .5) { float s = noise(w * vec2(2.2, 5.) + vec2(t * .5, t * .25)) * noise(w * vec2(4.5, 9.) - vec2(t * .4, 0.)); a = mix(a, mix(low, high, .5), wet * .28); a += wet * smoothstep(.38, .7, s) * .2 * (1. - smoothstep(12., 40., d)); }
  float out_ = max(max(-w.x, w.x - map.x), max(-w.y, w.y - map.y)); a = mix(a, hill, smoothstep(-1., 3., out_)); vec3 land = mix(a, low, smoothstep(14., 62., d) * .92);
  float ang = atan(dir.x, -dir.y) + atan(side), up = -below / f; vec3 sky = mix(low, high, smoothstep(0., .5, up));
  vec2 cl = vec2(ang * 2.2 + t * .004 * still, up * 7.); float c = noise(cl * vec2(1.6, 1.)) * .6 + noise(cl * vec2(4., 2.3) + 7.) * .4; sky = mix(sky, mix(vec3(1.), low, .35), smoothstep(.62 - cloudy * .4, .95 - cloudy * .3, c) * .75 * smoothstep(.03, .2, up));
  float r1 = .035 + ridge(ang, 3.) * .11, r2 = .012 + ridge(ang + 2., 6.) * .055; sky = mix(sky, mix(hill, low, .62), smoothstep(r1 + .0015, r1 - .0015, up)); sky = mix(sky, mix(hill, low, .38), smoothstep(r2 + .0015, r2 - .0015, up));
  o = vec4(mix(sky, land, smoothstep(-.6, .6, below)), 1.);
}`;

/** The ground in perspective, with a sky over it. Everything that stands up is drawn on top by the scene. */
export class Land {
  readonly el = document.createElement('canvas'); private gl: WebGL2RenderingContext; private at: Record<string, WebGLUniformLocation | null> = {}; private far: HTMLCanvasElement | null = null; private near = -1; private tex: WebGLTexture[] = [];
  /** null when the browser has no WebGL; the page then stays on the map. */
  static make(): Land | null { try { return new Land(); } catch (e) { console.warn('No 3D view:', (e as Error).message); return null; } }
  private constructor() {
    const gl = this.el.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) throw new Error('WebGL2 is not available'); this.gl = gl; const pr = gl.createProgram()!;
    for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const h = gl.createShader(k)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) ?? 'shader'); gl.attachShader(pr, h); }
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'link'); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['far', 'near', 'size', 'map', 'eye', 'dir', 'lens', 'patchAt', 'high', 'low', 'hill', 't', 'still', 'cloudy', 'snow']) this.at[n] = gl.getUniformLocation(pr, n); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    for (let i = 0; i < 2; i++) { const t = gl.createTexture()!; this.tex.push(t); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    gl.uniform1i(this.at.far, 0); gl.uniform1i(this.at.near, 1);
  }
  get lost() { return this.gl.isContextLost(); }
  destroy() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  private load(i: number, c: HTMLCanvasElement) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); }
  draw(w: number, h: number, r: number, e: Eye, far: HTMLCanvasElement, p: Patch, sky: { high: RGB; low: RGB; hill: RGB; cloudy: number }, t: number, snow: boolean, still: boolean) {
    const gl = this.gl, W = Math.round(w * r), H = Math.round(h * r); if (this.el.width !== W || this.el.height !== H) { this.el.width = W; this.el.height = H; } gl.viewport(0, 0, W, H); if (this.far !== far) { this.far = far; this.load(0, far); } if (this.near !== p.n) { this.near = p.n; this.load(1, p.c); } const a = this.at;
    gl.uniform2f(a.size, W, H); gl.uniform2f(a.map, MAP_W, MAP_H); gl.uniform2f(a.eye, e.x, e.y); gl.uniform2f(a.dir, Math.sin(e.yaw), -Math.cos(e.yaw)); gl.uniform4f(a.lens, e.f * r, e.cx * r, e.hy * r, e.h); gl.uniform4f(a.patchAt, p.x, p.y, p.size, 0); gl.uniform3f(a.high, ...sky.high); gl.uniform3f(a.low, ...sky.low); gl.uniform3f(a.hill, ...sky.hill); gl.uniform1f(a.t, t); gl.uniform1f(a.still, still ? 0 : 1); gl.uniform1f(a.cloudy, sky.cloudy); gl.uniform1f(a.snow, snow ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DAYSKY = ['#6fa8c4', '#5f9fc6', '#7ea0b4', '#9db6c4'].map(hex), HAZE = ['#dbe6d3', '#e3e2c4', '#e8d6b4', '#e9eeee'].map(hex), HILL = ['#5f7d5a', '#66794a', '#86693e', '#9aa9ad'].map(hex), GLOW = hex('#f2ad74'), DUSK = hex('#7c6f9c'), GREY = hex('#9aa3a6'), GREY2 = hex('#c0c5c2');
/** The colour of the air. Night itself is laid over everything afterwards, exactly as on the map. */
export function skyAt(hour: number, season: number, weather: string) {
  const g = Math.max(0, 1 - Math.abs(hour - 19) / 1.9, 1 - Math.abs(hour - 6.2) / 1.5), bad = weather === 'storm' ? 0.9 : weather === 'rain' ? 0.7 : weather === 'snow' ? 0.6 : 0; let high = mix(DAYSKY[season], DUSK, g * 0.7), low = mix(HAZE[season], GLOW, g * 0.8); high = mix(high, GREY, bad); low = mix(low, GREY2, bad); return { high, low, hill: mix(HILL[season], low, 0.12), cloudy: bad };
}
