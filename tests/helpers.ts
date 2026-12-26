import { mkdtempSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ThinkRequest } from '../engine/mind';
import { Sim } from '../engine/sim';
import { createWorld } from '../engine/world';
import type { Config } from '../server/config';
import { fallbackThink } from '../server/minds/fallbackMind';

export const cfg = (o: Partial<Config> = {}): Config => ({ port: 0, host: '127.0.0.1', saveDir: mkdtempSync(join(tmpdir(), 'society-')), seed: 7, people: 12, mode: 'fallback', ollamaUrl: 'http://127.0.0.1:9', ollamaModel: '', localMinds: [], modelKeys: {}, localConcurrency: 1, claudeModel: 'claude-haiku-5-5', claudeMinds: [], claudeConcurrency: 3, claudeBudgetUsd: 2, hasClaudeKey: false, ...o });
/** Runs a world with FallbackMind only, as fast as it will go. */
export function run(seed: number, ticks: number, people = 14, each?: (s: Sim) => void) { const sim = new Sim(createWorld(seed, people)), q: ThinkRequest[] = []; sim.onThink = r => q.push(r); for (let i = 0; i < ticks; i++) { sim.tick(); for (const r of q.splice(0)) if (sim.pending.has(r.key)) sim.apply(r.key, fallbackThink(sim.w, r), { source: 'fallback' }); each?.(sim); } return sim; }
export const wait = async (ok: () => boolean, ms = 8000) => { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) throw new Error('waited too long'); await new Promise(r => setTimeout(r, 20)); } };

export interface Seen { path: string; auth?: string; key?: string; body: any }
export async function fake(answer: (s: Seen, n: number) => { status?: number; body: unknown; headers?: Record<string, string> }): Promise<{ url: string; seen: Seen[]; close: () => void; server: Server }> {
  const seen: Seen[] = []; const server = createServer(async (q: IncomingMessage, r) => { let t = ''; for await (const c of q) t += c; const s: Seen = { path: q.url ?? '', auth: q.headers.authorization, key: q.headers['x-api-key'] as string, body: t ? JSON.parse(t) : null }; seen.push(s); const a = answer(s, seen.length); r.writeHead(a.status ?? 200, { 'content-type': 'application/json', ...a.headers }); r.end(JSON.stringify(a.body)); });
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, server, close: () => { server.closeAllConnections(); server.close(); } };
}
/** Option ids, read out of the prompt exactly as a model would see them. */
export const idsIn = (prompt: string) => [...prompt.slice(prompt.lastIndexOf('Options (')).matchAll(/^- ([a-z0-9_]+):/gm)].map(m => m[1]);
export const decision = (id: string, x: object = {}) => ({ private_reasoning: 'A thought no one hears.', options_considered: [{ option_id: id, thought: 'it seems right' }], chosen_option_id: id, intention: 'do it', public_speech: 'Come, let us talk.', speech_is_sincere: true, immediate_plan: ['go'], follow_up_option_ids: [], belief_changes: [], goal_changes: [], relationship_changes: [], memories_to_keep: [], confidence: 0.8, emotion: 'calm', ...x });
export const small = (id: string) => ({ a_thought: 'A thought no one hears.', b_weighed: [id], c_choice: id, d_intention: 'do it', e_say: 'Come, let us talk.', f_honest: true, g_plan: ['go'], h_then: [], n_mood: 'calm' });
export const claudeSays = (d: unknown, x: object = {}) => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: typeof d === 'string' ? d : JSON.stringify(d) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, ...x });
/** A pretend Ollama with the given models. */
export const ollama = (models: { name: string; parameter_size?: string }[], reply: (s: Seen, n: number) => { status?: number; body: unknown } = s => ({ body: { message: { content: JSON.stringify(small(idsIn(s.body.messages[1].content)[0])) }, done_reason: 'stop' } })) => fake((s, n) => s.path === '/api/tags' ? { body: { models: models.map(m => ({ name: m.name, size: 1e9, details: { parameter_size: m.parameter_size } })) } } : reply(s, n));
