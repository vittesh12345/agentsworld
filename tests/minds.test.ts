import { afterEach, describe, expect, it } from 'vitest';
import type { MindMeta, MindReply, ThinkRequest } from '../engine/mind';
import { DAY } from '../engine/constants';
import { Sim } from '../engine/sim';
import { createWorld } from '../engine/world';
import { cast, ladder, readModel, sharpness } from '../server/minds/cast';
import { fallbackThink } from '../server/minds/fallbackMind';
import { MindGateway } from '../server/minds/gateway';
import { LocalMind, parseStation } from '../server/minds/localMind';
import { buildPrompt } from '../server/minds/prompt';
import { parseBrains } from '../server/minds/claudeMind';
import { cfg, claudeSays, decision, fake, idsIn, ollama, run, small, wait } from './helpers';

const closers: (() => void)[] = []; afterEach(() => { closers.splice(0).forEach(f => f()); delete process.env.ANTHROPIC_API_KEY; });
const open = async <T extends { close: () => void }>(p: Promise<T>) => { const x = await p; closers.push(x.close); return x; };
/** A world whose requests are handed to a real gateway. */
function setup(c: Parameters<typeof cfg>[0], claudeBaseUrl?: string) {
  const sim = new Sim(createWorld(7, 14)), reqs: ThinkRequest[] = []; sim.onThink = r => reqs.push(r); while (reqs.filter(r => r.type === 'act' && r.category !== 'danger' && r.category !== 'child').length < 3) sim.tick(); const done: { key: number; r: MindReply; m: MindMeta }[] = [], left = new Set(reqs.map(r => r.key));
  const g = new MindGateway(cfg(c), { world: () => sim.w, isPending: k => left.has(k), apply: (key, r, m) => { left.delete(key); done.push({ key, r, m }); return null; } }, { claudeBaseUrl }); return { sim, g, done, req: reqs.find(r => r.type === 'act' && r.category !== 'danger' && r.category !== 'child' && !r.options[0].topic)!, reqs };
}

describe('private minds', () => {
  it('never put one person’s thoughts, memories or lies into another person’s context', () => {
    const q: ThinkRequest[] = []; const sim = run(7, 3 * DAY); const people = Object.values(sim.w.agents); for (const a of people) { const s = `SECRET${a.id}X`; a.thought = `${s} thought`; a.shortTerm.push(`${s} moment`); a.beliefs.push({ ...(a.beliefs[0] ?? { topic: 'work', stance: 1, confidence: 1, t: 0 }), text: `${s} belief`, confidence: 1, stance: 1 } as never); a.memories.push(Object.assign({ about: [], kind: 'event', emotion: 0.5, source: 'self', credibility: 1 }, a.memories[0], { id: 1e6 + a.id, text: `${s} memory`, importance: 10, strength: 1, t: sim.w.tick }) as never); for (const g of a.goals) g.text = `${s} goal`; }
    sim.onThink = r => q.push(r); let seen = 0, own = 0; for (let i = 0; i < DAY; i++) { sim.tick(); for (const r of q.splice(0)) { for (const tiny of [true, false]) { const p = buildPrompt(sim.w, r, tiny), text = p.system + p.user; for (const m of text.matchAll(/SECRET(\d+)X/g)) { expect(+m[1]).toBe(r.agent); own++; } seen++; } if (sim.pending.has(r.key)) sim.apply(r.key, { ...fallbackThink(sim.w, r), reasoning: `SECRET${r.agent}X new thought` }, { source: 'fallback' }); } } expect(seen).toBeGreaterThan(100); expect(own).toBeGreaterThan(50);
  }, 60_000);
});

describe('the gateway', () => {
  it('asks again once when a reply is impossible, then uses it if the second is good', async () => {
    const o = await open(ollama([{ name: 'm:1b' }], (s, n) => ({ body: { message: { content: JSON.stringify(small(n < 3 ? 'fly_to_the_moon' : idsIn(s.body.messages[1].content)[0])) } } }))); const { g, done, req } = setup({ mode: 'local', ollamaUrl: o.url }); await g.probe(); g.submit(req); await wait(() => done.length > 0);
    expect(done[0].m).toMatchObject({ source: 'local', model: 'm:1b', retried: true }); expect(req.options.map(x => x.id)).toContain(done[0].r.choice); const chats = o.seen.filter(s => s.path === '/api/chat'); expect(chats).toHaveLength(2); expect(chats[1].body.messages[1].content).toContain('fly_to_the_moon');
  });
  it('falls back safely after two bad replies, and says so', async () => {
    const o = await open(ollama([{ name: 'm:1b' }], () => ({ body: { message: { content: 'I would rather sing.' } } }))); const { g, done, req } = setup({ mode: 'local', ollamaUrl: o.url }); await g.probe(); g.submit(req); await wait(() => done.length > 0); expect(done[0].m.source).toBe('fallback'); expect(done[0].m.note).toMatch(/unusable twice/); expect(done[0].m.model).toBeUndefined(); expect(o.seen.filter(s => s.path === '/api/chat')).toHaveLength(2);
  });
  it('works with no model and no key at all', async () => { const { g, done, req } = setup({ mode: 'auto' }); await g.probe(); g.submit(req); await wait(() => done.length > 0); expect(done[0].m.source).toBe('fallback'); expect(done[0].m.note).toMatch(/unavailable/); });
});

describe('ClaudeMind (against a pretend API)', () => {
  const KEY = 'sk-ant-test-0123456789abcdef';
  it('sends a well-formed request and labels the answer as Claude', async () => {
    process.env.ANTHROPIC_API_KEY = KEY; const c = await open(fake(s => ({ body: claudeSays(decision(idsIn(s.body.messages[0].content)[0])) }))); const { g, done, req } = setup({ mode: 'claude_always', hasClaudeKey: true }, c.url); g.submit(req); await wait(() => done.length > 0);
    expect(done[0].m).toMatchObject({ source: 'claude', model: 'claude-haiku-5-5' }); const b = c.seen[0]; expect(b.path).toContain('/v1/messages'); expect(b.key ?? b.auth?.replace('Bearer ', '')).toBe(KEY); expect(b.body.model).toBe('claude-haiku-5-5'); expect(b.body.output_config).toMatchObject({ effort: 'low', format: { type: 'json_schema' } }); expect(b.body).not.toHaveProperty('fallbacks'); expect(b.body).not.toHaveProperty('temperature'); expect(g.claude.spentUsd).toBeCloseTo(0.0002, 6);
  });
  it('sends only important decisions to Claude in that mode', () => { const { g, req } = setup({ mode: 'claude_important' }); expect(g.route({ ...req, weight: 2, category: 'routine' })[0]).toBe('local'); for (const category of ['politics', 'conflict', 'life', 'invention']) expect(g.route({ ...req, category })[0]).toBe('claude'); expect(g.route({ ...req, category: 'danger' })).toEqual(['fallback']); });
  it('stops at the budget, and stops asking when the key is refused', async () => {
    process.env.ANTHROPIC_API_KEY = KEY; const c = await open(fake((s, n) => n === 1 ? { body: claudeSays(decision(idsIn(s.body.messages[0].content)[0])) } : { status: 401, body: { type: 'error', error: { type: 'authentication_error', message: `invalid x-api-key ${KEY}` } } })); const x = setup({ mode: 'claude_always', hasClaudeKey: true, claudeBudgetUsd: 0.0001 }, c.url); x.g.submit(x.req); await wait(() => x.done.length > 0); const more = x.reqs.filter(r => r !== x.req && r.category !== 'child')[0]; x.g.submit(more); await wait(() => x.done.length > 1); expect(x.done[1].m.source).toBe('fallback'); expect(c.seen).toHaveLength(1);
    const y = setup({ mode: 'claude_always', hasClaudeKey: true }, c.url); y.g.submit(y.req); await wait(() => y.done.length > 0); expect(y.done[0].m.source).toBe('fallback'); expect(y.g.claude.available()).toBe(false); expect(JSON.stringify([y.g.status(), y.done])).not.toContain(KEY);
  });
});

describe('different models for different people', () => {
  it('gives sharper people the stronger model, and shifts as they change', () => {
    const w = createWorld(7, 16), adults = Object.values(w.agents).filter(a => a.age >= 14); const m = cast(w, ['weak', 'middling', 'strong']); const by = (k: string) => adults.filter(a => m.get(a.id) === k).map(sharpness); expect(Math.max(...by('weak'))).toBeLessThanOrEqual(Math.min(...by('middling'))); expect(Math.max(...by('middling'))).toBeLessThanOrEqual(Math.min(...by('strong')));
    const slow = adults.find(a => m.get(a.id) === 'weak')!; slow.traits.intelligence = 1; expect(cast(w, ['weak', 'middling', 'strong']).get(slow.id)).toBe('strong'); expect(new Set(cast(w, adults.map((_, i) => `model ${i}`)).values()).size).toBe(adults.length);
  });
  it('knows bigger from smaller and newer from older, and skips what will not fit', () => { const t = (name: string, p: string, size = 1e9) => readModel({ name, size, details: { parameter_size: p } }); expect(ladder([t('qwen3:4b', '4.0B'), t('qwen2.5:4b', '4.0B'), t('huge:70b', '70B', 4e10), t('qwen3:0.6b', '751.63M')], 1.6e10)).toEqual({ rungs: ['qwen3:0.6b', 'qwen2.5:4b', 'qwen3:4b'], tooBig: ['huge:70b'] }); });
  it('leaves room for the rest of the computer when several models would be loaded together', () => { const t = (name: string, p: string, size: number) => readModel({ name, size, details: { parameter_size: p } }); expect(ladder([t('a:1b', '1B', 1.4e9), t('b:4b', '4B', 2.5e9), t('c:14b', '14B', 9.1e9)], 2.4e10)).toEqual({ rungs: ['a:1b', 'b:4b'], tooBig: ['c:14b'] }); expect(ladder([t('c:14b', '14B', 9.1e9)], 2.4e10).rungs).toEqual(['c:14b']); });
  it('shares out several Claude minds by wits, and gives the slowest a narrower view', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real'; const c = await open(fake(s => ({ body: claudeSays(decision(idsIn(s.body.messages[0].content)[0]), { model: s.body.model }) }))); const { sim, g, done, reqs } = setup({ mode: 'claude_always', hasClaudeKey: true, claudeMinds: ['claude-haiku-5-5:low', 'claude-haiku-5-5:high', 'claude-sonnet-5-6:low'] }, c.url);
    const ask = reqs.filter(r => !['danger', 'child'].includes(r.category)); for (const r of ask) g.submit(r); await wait(() => done.length === ask.length); for (const d of done) { const agent = ask.find(r => r.key === d.key)!.agent; expect(d.m).toMatchObject({ source: 'claude', model: g.claudeBrain(agent)!.id }); expect(g.brainName(agent)).toBe(d.m.model); }
    expect(new Set(c.seen.map(s => `${s.body.model}:${s.body.output_config.effort}`)).size).toBe(3); for (const s of c.seen) expect(s.body.fallbacks).toEqual(s.body.model.includes('sonnet') ? [{ model: 'claude-sonnet-5' }] : undefined);
    const slow = Object.values(sim.w.agents).find(a => g.claudeBrain(a.id)?.narrow)!; expect(g.claudeBrain(slow.id)!.id).toBe('claude-haiku-5-5:low'); const r = ask[0]; expect(buildPrompt(sim.w, r, false, true).ids.length).toBeLessThanOrEqual(12); expect(buildPrompt(sim.w, r, false, true).system).toBe(buildPrompt(sim.w, r, false).system);
    g.setMix(false); expect(g.claudeBrain(slow.id)!.id).toBe('claude-sonnet-5-6:low');
  });
  it('never uses Opus, even when it is asked for', () => { expect(parseBrains([], 'claude-opus-5-6')).toMatchObject({ skipped: ['claude-opus-5-6'], brains: [{ model: 'claude-haiku-5-5' }] }); expect(parseBrains(['claude-haiku-5-5', 'claude-opus-5-5:high'], 'x').brains.map(b => b.id)).toEqual(['claude-haiku-5-5']); expect(() => parseBrains(['claude-haiku-5-5:huge'], 'x')).toThrow(/effort/); });
  it('really asks each person’s own model, at its own address, at the same time', async () => {
    let now = 0, most = 0; const slow = async (name: string) => { const o = await open(ollama([{ name }])); o.server.prependListener('request', (q, r) => { if (q.url === '/api/chat') { most = Math.max(most, ++now); const end = r.end.bind(r); r.end = ((x: never) => setTimeout(() => { now--; end(x); }, 120)) as never; } }); return o; }; const a = await slow('small:1b'), b = await slow('big:8b'); const x = setup({ mode: 'local', localMinds: [`small:1b@${a.url}`, `big:8b@${b.url}`] }); await x.g.probe(); const reqs = x.reqs.filter(r => r.category !== 'danger' && r.category !== 'child'); const who = cast(x.sim.w, ['small:1b', 'big:8b']); reqs.forEach(r => x.g.submit(r)); await wait(() => x.done.length >= reqs.length);
    for (const d of x.done) expect(d.m.model).toBe(who.get(reqs.find(r => r.key === d.key)!.agent)); expect(new Set(x.done.map(d => d.m.model)).size).toBe(2); expect(most).toBe(2);
  });
  it('speaks to hosted services, names where the model runs, and gives each key only to its own host', async () => {
    expect(parseStation('a/b:free@https://openrouter.ai/api/v1', 'x')).toEqual({ model: 'a/b:free', url: 'https://openrouter.ai/api/v1' }); const real = globalThis.fetch, calls: { url: string; auth: string | null }[] = []; globalThis.fetch = (async (u: string, i: RequestInit) => { calls.push({ url: u, auth: new Headers(i.headers).get('authorization') }); if (u.endsWith('/models')) return Response.json({ data: [{ id: 'a/b:free' }, { id: 'c' }] }); const b = JSON.parse(String(i.body)); if (u.includes('groq')) return new Response('{}', { status: 429, headers: { 'retry-after': '40' } }); return Response.json({ choices: [{ message: { content: `<think>hm {}</think>${JSON.stringify(small(idsIn(b.messages[1].content)[0]))}` }, finish_reason: 'stop' }] }); }) as never;
    try { const x = setup({ mode: 'local', localMinds: ['a/b:free@https://openrouter.ai/api/v1', 'c@https://api.groq.com/openai/v1'], modelKeys: { 'openrouter.ai': 'key-for-openrouter', 'api.groq.com': 'key-for-groq' } }); await x.g.probe(); const reqs = x.reqs.filter(r => r.category !== 'danger' && r.category !== 'child'); reqs.forEach(r => x.g.submit(r)); await wait(() => x.done.length >= reqs.length); expect(x.done.map(d => d.m.model)).toEqual(reqs.map(() => 'a/b:free at openrouter.ai')); expect(calls.filter(c => c.url.includes('groq') && c.url.endsWith('completions')).length).toBeLessThanOrEqual(1); for (const c of calls) expect(c.auth).toBe(c.url.includes('groq') ? 'Bearer key-for-groq' : 'Bearer key-for-openrouter'); expect(JSON.stringify(x.g.status())).not.toMatch(/key-for/); } finally { globalThis.fetch = real; }
    const plain = await open(ollama([{ name: 'm' }])); const l = new LocalMind(plain.url, '', [], { [new URL(plain.url).host]: 'nope' }); await l.probe(); expect(plain.seen[0].auth).toBeUndefined();
  });
});
