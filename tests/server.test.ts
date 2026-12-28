import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { config } from '../server/config';
import { startServer } from '../server/index';
import { cfg, claudeSays, decision, fake, idsIn, wait } from './helpers';

const KEY = 'sk-ant-api03-VERY-SECRET-0123456789'; const closers: (() => unknown)[] = []; afterEach(async () => { for (const f of closers.splice(0)) await f(); delete process.env.ANTHROPIC_API_KEY; vi.restoreAllMocks(); });
async function up(c: Parameters<typeof cfg>[0] = {}, url?: string) { const s = await startServer(cfg(c), { claudeBaseUrl: url }); closers.push(s.close); const raw: string[] = [], ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`); ws.on('message', d => raw.push(String(d))); await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); }); const all = (op: string) => raw.map(r => JSON.parse(r)).filter(m => m.op === op); return { s, raw, ws, all, say: (m: object) => ws.send(JSON.stringify(m)) }; }

it('runs the world with nobody clicking, keeps private thoughts back until asked, and saves and loads', async () => {
  const { s, ws, all, say } = await up(); const t0 = s.host.w.tick; say({ op: 'speed', v: 24 }); await wait(() => s.host.w.tick > t0 + 400); await wait(() => all('frame').length > 3 && all('society').length > 0); expect(all('frame').at(-1).tick).toBeGreaterThan(t0);
  const id = Object.values(s.host.w.agents).find(a => a.age > 14 && a.decisions.length > 1)!.id; const a = s.host.w.agents[id]; say({ op: 'watch', id, reveal: false }); await wait(() => all('detail').some(d => d.id === id)); const shut = all('detail').at(-1); expect(shut.thought).toBeUndefined(); expect(shut.beliefs).toBeUndefined(); expect(shut.recent.every((r: any) => r.thought === '' && !r.options.length)).toBe(true); for (const f of all('frame')) for (const g of f.agents ?? []) expect(g.b?.[1]).not.toBe('think');
  say({ op: 'watch', id, reveal: true }); await wait(() => all('detail').some(d => d.revealed)); const openD = all('detail').filter(d => d.revealed).at(-1); expect(openD.recent.some((r: any) => r.thought)).toBe(true); expect(openD.recent.every((r: any) => r.source === 'fallback')).toBe(true); expect(a).toBeTruthy();
  say({ op: 'pause', v: true }); say({ op: 'save', name: 'before' }); await wait(() => all('saves').some(x => x.saves.some((q: any) => q.name === 'before'))); const slot = all('saves').at(-1).saves.find((q: any) => q.name === 'before').slot, tick = s.host.w.tick; say({ op: 'step', what: 'second' }); await wait(() => s.host.w.tick >= tick + 10); say({ op: 'load', slot }); await wait(() => s.host.w.tick === tick);
  say({ op: 'nonsense' }); ws.send('not json'); say({ op: 'speed', v: 'fast' }); await new Promise(r => setTimeout(r, 100)); expect(ws.readyState).toBe(WebSocket.OPEN);
}, 30_000);

it('never lets the Claude key out: not to the page, the logs, the health check, or the built files', async () => {
  process.env.ANTHROPIC_API_KEY = KEY; const logs: string[] = []; for (const k of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, k).mockImplementation((...a) => { logs.push(a.map(String).join(' ')); });
  const c = await fake((q, n) => n % 3 === 0 ? { status: 500, body: { type: 'error', error: { type: 'api_error', message: `broken for x-api-key: ${KEY}` } } } : { body: claudeSays(decision(idsIn(q.body.messages[0].content)[0])) }); closers.push(c.close); const real = config(); expect(real.hasClaudeKey).toBe(true); expect(JSON.stringify(real)).not.toContain(KEY);
  const { s, raw, say } = await up({ mode: 'claude_always', hasClaudeKey: true }, c.url); say({ op: 'speed', v: 8 }); const id = +Object.keys(s.host.w.agents)[2]; say({ op: 'watch', id, reveal: true }); await wait(() => s.host.gateway.counts.claude > 3 && c.seen.length > 5, 15_000); await wait(() => raw.length > 20); const health = await (await fetch(`http://127.0.0.1:${s.port}/api/health`)).text(); expect(c.seen[0].key ?? c.seen[0].auth).toContain(KEY); s.host.save('leak'); const out = [raw.join('\n'), logs.join('\n'), health, JSON.stringify(s.host.w)].join('\n'); expect(out).not.toContain(KEY); expect(out).not.toContain('VERY-SECRET');
  const { build } = await import('vite'); const r = await build({ logLevel: 'silent', build: { write: false } }) as { output: { code?: string; source?: unknown }[] }; for (const f of r.output) expect(String(f.code ?? f.source)).not.toMatch(/VERY-SECRET|ANTHROPIC_API_KEY\s*[=:]\s*['"]sk/);
  const src = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? src(join(d, e.name)) : [join(d, e.name)]); for (const f of [...src('src'), ...src('engine')]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/process\.env|anthropic-ai|server\/minds/);
}, 60_000);

it('turns away other websites', async () => { const { s } = await up(); const r = await fetch(`http://127.0.0.1:${s.port}/api/health`, { headers: { origin: 'https://evil.example' } }); expect(r.status).toBe(403); const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, { origin: 'https://evil.example' }); await expect(new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); })).rejects.toThrow(/403/); });

it('keeps strangers out of a world on the internet, and lets in whoever knows the password', async () => {
  const s = await startServer(cfg({ password: 'open sesame 42' })); closers.push(s.close); const at = `http://127.0.0.1:${s.port}`, host = 'my-world.example'; const ask = (path: string, o: RequestInit = {}) => fetch(at + path, { redirect: 'manual', ...o }); const knock = (cookie?: string, origin = at) => new Promise<string>(ok => { const ws = new WebSocket(at.replace('http', 'ws') + '/ws', { origin, headers: cookie ? { cookie } : {} }); ws.on('message', d => { ok(JSON.parse(String(d)).op); ws.close(); }); ws.on('error', e => ok(e.message)); });
  for (const p of ['/api/health', '/assets/x.js']) { const r = await ask(p); expect(r.status).toBe(401); expect(await r.text()).not.toContain('people'); } const front = await ask('/'); expect(front.status).toBe(401); expect(await front.text()).toContain('type="password"'); expect(await knock()).toMatch(/403/); expect(await knock('first_society=nope')).toMatch(/403/);
  const login = (password: string, h: Record<string, string> = {}) => ask('/login', { method: 'POST', body: new URLSearchParams({ password }), headers: h }); expect((await login('wrong')).status).toBe(401); const r = await login('open sesame 42', { 'x-forwarded-proto': 'https' }); expect(r.status).toBe(303); const set = r.headers.get('set-cookie')!; expect(set).toMatch(/HttpOnly/); expect(set).toMatch(/Secure/); expect(set).not.toContain('sesame'); const cookie = set.split(';')[0];
  expect((await ask('/api/health', { headers: { cookie } })).status).toBe(200); expect(await knock(cookie)).toBe('hello'); expect(await knock(cookie, `https://${host}`)).toMatch(/403/);
  for (let i = 0; i < 10; i++) await login('guess', { 'x-forwarded-for': '9.9.9.9' }); expect((await login('open sesame 42', { 'x-forwarded-for': '9.9.9.9' })).status).toBe(429); expect((await login('open sesame 42', { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' })).status).toBe(303);
}, 20_000);

it('stops the clock a minute after the last page closes, when asked to', async () => {
  const { s, ws, say } = await up({ pauseWhenEmpty: true }); say({ op: 'speed', v: 24 }); const t0 = s.host.w.tick; await wait(() => s.host.w.tick > t0 + 50); ws.close(); await wait(() => !s.host.watching); const now = performance.now(), clock = vi.spyOn(performance, 'now'); clock.mockImplementation(() => now + 61_000); await new Promise(r => setTimeout(r, 120)); const t1 = s.host.w.tick; await new Promise(r => setTimeout(r, 300)); expect(s.host.w.tick).toBe(t1); s.host.watch(true); clock.mockRestore();
});
