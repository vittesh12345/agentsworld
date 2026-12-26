import { totalmem } from 'node:os';
import type { MindReply } from '../../engine/mind';
import { redact } from '../config';
import { ladder, readModel } from './cast';
import type { Prompt } from './prompt';
import { fromLocal, InvalidReply, localSchema } from './schema';

export interface ThinkResult { reply: MindReply; model: string; tokensIn?: number; tokensOut?: number; costUsd?: number }
export class Limited extends Error { constructor(m: string, public waitMs: number) { super(m); } }
/** One model at one address. Every station has its own queue, so stations at different addresses think at the same time. */
export interface Station { id: string; model: string; url: string; remote: boolean; /** the common chat-completions style, instead of Ollama’s own */ chat: boolean }
interface Tag { name: string; size?: number; capabilities?: string[]; details?: { parameter_size?: string } }
const isHere = (url: string) => { try { return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(new URL(url).hostname); } catch { return false; } };
const place = (url: string) => { try { return new URL(url).host; } catch { return 'a bad address'; } };
const isChat = (url: string) => /\/v\d+$/.test(url);
/** A limit is not a fault: wait as long as we are told, or longer each time we are not. */
async function refusal(r: Response, at: Station): Promise<Error> {
  if (r.status !== 429 && r.status !== 402) return new Error(r.status === 401 || r.status === 403 ? `${at.id} refused the key` : `${at.id} answered ${r.status}`); const text = await r.text().catch(() => ''), after = Number(r.headers.get('retry-after')), reset = Number(r.headers.get('x-ratelimit-reset') ?? /X-RateLimit-Reset"?\s*:\s*"?(\d{12,})/i.exec(text)?.[1]);
  const wait = after > 0 ? after * 1000 : reset > 1e12 ? reset - Date.now() : r.status === 402 || /per[- ]day|daily/i.test(text) ? 3_600_000 : 60_000; return new Limited(r.status === 402 ? `${at.id} has no credit left` : `${at.id} reached its request limit`, Math.min(86_400_000, Math.max(2000, wait)));
}
/** "model" or "model@http://address" */
export function parseStation(s: string, home: string): { model: string; url: string } { const m = /^(.+?)@(https?:\/\/.+)$/.exec(s); return m ? { model: m[1].trim(), url: m[2].replace(/\/+$/, '') } : { model: s, url: home }; }

/** LocalMind: open models served by Ollama on this machine by default. Models listed with their own address may run elsewhere, and are always labelled with that address. */
export class LocalMind {
  readonly source = 'local' as const; healthy = false; error = 'not checked yet'; models: string[] = []; /** weakest first */ stations: Station[] = []; tooBig: string[] = []; missing: string[] = [];
  constructor(public url: string, public wanted = '', public named: string[] = [], private keys: Record<string, string> = {}) {}
  /** The strongest one, used when everyone shares a model. */
  get main(): Station | undefined { return this.stations[this.stations.length - 1]; }
  get model() { return this.main?.model ?? ''; }
  private listed = new Map<string, { at: number; tags: Tag[] }>(); private plain = new Set<string>();
  /** Each key goes to its own host and nowhere else, and only over an encrypted address. */
  private headers(url: string): Record<string, string> { return { 'content-type': 'application/json', ...(url.startsWith('https:') && this.keys[place(url)] ? { authorization: `Bearer ${this.keys[place(url)]}` } : {}) }; }
  private async tags(url: string): Promise<Tag[]> {
    const old = this.listed.get(url); if (old && !isHere(url) && Date.now() - old.at < 600_000) return old.tags; const chat = isChat(url);
    let r: Response; try { r = await fetch(chat ? `${url}/models` : `${url}/api/tags`, { headers: this.headers(url), signal: AbortSignal.timeout(isHere(url) ? 2500 : 6000) }); } catch { throw new Error(chat ? `could not reach ${place(url)}` : `no Ollama server at ${place(url)}`); } if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? `${place(url)} needs a valid key` : `${place(url)} answered ${r.status}`);
    const j = await r.json() as { models?: Tag[]; data?: { id: string }[] }; const tags = (chat ? (j.data ?? []).map((m): Tag => ({ name: m.id })) : j.models ?? []).filter(m => !/embed/i.test(m.name) && (!m.capabilities || m.capabilities.includes('completion'))); this.listed.set(url, { at: Date.now(), tags }); return tags;
  }
  async probe(): Promise<boolean> {
    const want = this.named.map(n => parseStation(n, this.url)), found = new Map<string, Tag[]>(), errors: string[] = []; await Promise.all([...new Set(want.length ? want.map(w => w.url) : [this.url])].map(async u => { try { found.set(u, await this.tags(u)); } catch (e) { errors.push(redact((e as Error).message)); } }));
    const has = (u: string, m: string) => found.get(u)?.find(t => t.name === m || t.name === `${m}:latest`)?.name; const make = (model: string, url: string): Station => ({ id: isHere(url) ? model : `${model} at ${place(url)}`, model, url, remote: !isHere(url), chat: isChat(url) }); let out: Station[] = []; this.tooBig = []; this.missing = []; this.models = [...new Set([...found.values()].flat().map(t => t.name))];
    if (want.length) for (const w of want) { const n = has(w.url, w.model); if (n) out.push(make(n, w.url)); else this.missing.push(`${w.model} at ${place(w.url)}`); }
    else if (this.wanted) { const n = has(this.url, this.wanted); if (n) out = [make(n, this.url)]; else if (!errors.length) errors.push(`the model "${this.wanted}" is not installed (try: ollama pull ${this.wanted})`); }
    else { const l = ladder((found.get(this.url) ?? []).map(readModel), isHere(this.url) ? totalmem() : Infinity); out = l.rungs.map(m => make(m, this.url)); this.tooBig = l.tooBig; if (!out.length && !errors.length) errors.push(l.tooBig.length ? 'every installed model is too big for this computer’s memory' : 'Ollama is running but no model is installed'); }
    for (const s of out) if (out.filter(x => x.model === s.model).length > 1) s.id = `${s.model} at ${place(s.url)}`; const seen = new Set<string>(); this.stations = out.filter(s => !seen.has(s.id) && seen.add(s.id)); this.healthy = this.stations.length > 0; this.error = this.healthy ? '' : errors[0] ?? `not installed: ${this.missing.join(', ')}`; return this.healthy;
  }
  /** Services that speak the common chat-completions style: OpenRouter, Groq, LM Studio, vLLM and others. */
  private async chat(p: Prompt, problem: string | null, signal: AbortSignal, at: Station): Promise<ThinkResult> {
    const schema = localSchema(p.ids, p.names, p.speak, p.full); const messages = [{ role: 'system', content: `${p.system}\n\nAnswer with one JSON object that fits this schema, and nothing else:\n${JSON.stringify(schema)}` }, { role: 'user', content: p.user + (problem ? `\n\nYour last answer could not be used: ${problem} Answer again, correctly.` : '') }];
    const call = () => fetch(`${at.url}/chat/completions`, { method: 'POST', headers: this.headers(at.url), signal, body: JSON.stringify({ model: at.model, messages, temperature: 0.8, max_tokens: 2500, ...(this.plain.has(at.id) ? {} : { response_format: { type: 'json_object' } }) }) });
    let r = await call(); if (r.status === 400 && !this.plain.has(at.id)) { this.plain.add(at.id); r = await call(); } if (!r.ok) throw await refusal(r, at); const j = await r.json() as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } }; if (j.error) throw new Error(`${at.id}: ${redact(j.error.message ?? 'error')}`);
    const c = j.choices?.[0]; if (c?.finish_reason === 'length') throw new InvalidReply('The reply was too long. Be brief.'); const text = (c?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, ''); return { reply: fromLocal(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), model: at.id, tokensIn: j.usage?.prompt_tokens, tokensOut: j.usage?.completion_tokens };
  }
  async think(p: Prompt, problem: string | null, signal: AbortSignal, at = this.main!): Promise<ThinkResult> {
    if (at.chat) return this.chat(p, problem, signal, at); const messages = [{ role: 'system', content: p.system }, { role: 'user', content: p.user + (problem ? `\n\nYour last answer could not be used: ${problem} Answer again, correctly.` : '') }];
    const call = (think: boolean) => fetch(`${at.url}/api/chat`, { method: 'POST', headers: this.headers(at.url), signal, body: JSON.stringify({ model: at.model, stream: false, ...(think ? { think: false } : {}), format: localSchema(p.ids, p.names, p.speak, p.full), messages, keep_alive: '30m', options: { temperature: 0.8, num_ctx: 4096, num_predict: 520 } }) });
    let r = await call(true); if (r.status === 400) r = await call(false); /* models without a thinking switch reject the field */ if (!r.ok) throw await refusal(r, at); const j = await r.json() as { message?: { content?: string }; prompt_eval_count?: number; eval_count?: number; done_reason?: string }; if (j.done_reason === 'length') throw new InvalidReply('The reply was too long. Be brief.'); return { reply: fromLocal(j.message?.content ?? ''), model: at.id, tokensIn: j.prompt_eval_count, tokensOut: j.eval_count };
  }
}
