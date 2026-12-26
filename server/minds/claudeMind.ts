import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { redact } from '../config';
import type { Prompt } from './prompt';
import { Decision, InvalidReply, parseDecision } from './schema';
import type { ThinkResult } from './localMind';

/** USD per million tokens: input, output, cached input. Only used to estimate spend for the budget limit. */
const PRICE: Record<string, [number, number, number]> = { 'claude-sonnet-5': [2, 10, 0.2], 'claude-sonnet-5-6': [2, 10, 0.1], 'claude-sonnet-5-5': [2, 10, 0.1], 'claude-haiku-5-5': [0.1, 0.5, 0.01], 'claude-fable-5-2': [8, 40, 0.2] };
/** One way of thinking with Claude: a model and how hard it thinks, written `model` or `model:effort`. */
export interface ClaudeBrain { id: string; model: string; effort: Effort; /** the slowest people also hold less in their heads at once */ narrow: boolean }
const EFFORTS = ['low', 'medium', 'high'] as const; type Effort = typeof EFFORTS[number];
/** Weakest first. Opus is never used: it costs too much for a world that thinks all day. */
export function parseBrains(list: string[], single: string): { brains: ClaudeBrain[]; skipped: string[] } {
  const all = [...new Set(list.length ? list : [single])], skipped = all.filter(s => /opus/i.test(s)); let ok = all.filter(s => !skipped.includes(s)); if (!ok.length) ok = ['claude-haiku-5-5'];
  return { skipped, brains: ok.map((s, i) => { const [model, e] = s.split(':'); if (e !== undefined && !EFFORTS.includes(e as Effort)) throw new Error(`CLAUDE_MINDS: "${e}" is not an effort. Use low, medium or high.`); return { id: s, model, effort: (e as Effort) ?? 'low', narrow: i === 0 && ok.length > 1 }; }) };
}
/** ClaudeMind: lives only in the backend. The key is read from the environment by the SDK and never leaves this file’s client. */
export class ClaudeMind {
  readonly source = 'claude' as const; healthy = false; error = 'no ANTHROPIC_API_KEY set'; spentUsd = 0; private client: Anthropic | null = null; private pausedUntil = 0; private fatal = false; private gone = new Set<string>(); readonly brains: ClaudeBrain[]; readonly skipped: string[];
  constructor(model: string, minds: string[], public budgetUsd: number, hasKey: boolean, baseURL?: string) { const b = parseBrains(minds, model); this.brains = b.brains; this.skipped = b.skipped; if (hasKey) { this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY?.trim(), maxRetries: 1, timeout: 60_000, ...(baseURL ? { baseURL } : {}) }); this.healthy = true; this.error = ''; } }
  get configured() { return !!this.client; }
  get model() { return this.brains.map(b => b.id).join(', '); }
  /** The brains that still answer, weakest first. */
  get working() { return this.brains.filter(b => !this.gone.has(b.id)); }
  available(): boolean { if (!this.client || this.fatal || !this.working.length) return false; if (this.spentUsd >= this.budgetUsd) { this.healthy = false; this.error = `the spending limit of $${this.budgetUsd.toFixed(2)} for this run was reached`; return false; } if (Date.now() < this.pausedUntil) return false; this.healthy = true; this.error = ''; return true; }
  /** A person changed the model or budget: clear earlier refusals and try again. */
  reset() { this.fatal = false; this.pausedUntil = 0; this.gone.clear(); }
  async think(p: Prompt, problem: string | null, signal: AbortSignal, at = this.working.at(-1)!): Promise<ThinkResult> {
    if (!this.client) throw new Error('Claude is not configured'); const haiku = at.model.includes('haiku');
    try {
      const m = await this.client.beta.messages.create({ model: at.model, max_tokens: 16000, system: [{ type: 'text', text: p.system, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: p.user + (problem ? `\n\nYour last answer could not be used: ${problem} Answer again, correctly.` : '') }], output_config: { effort: at.effort, format: zodOutputFormat(Decision) }, ...(haiku ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: [{ model: 'claude-sonnet-5' }] }) }, { signal });
      const u = m.usage, [pi, po, pc] = PRICE[m.model] ?? PRICE[at.model] ?? [8, 40, 0.8]; const cost = ((u.input_tokens ?? 0) * pi + (u.cache_creation_input_tokens ?? 0) * pi * 1.25 + (u.cache_read_input_tokens ?? 0) * pc + (u.output_tokens ?? 0) * po) / 1e6; this.spentUsd += cost;
      if (m.stop_reason === 'refusal') throw new Declined('Claude declined this one'); if (m.stop_reason !== 'end_turn') throw new InvalidReply(m.stop_reason === 'max_tokens' ? 'The reply was too long. Be brief.' : `The reply stopped early (${m.stop_reason}).`);
      const text = m.content.flatMap(b => b.type === 'text' ? [b.text] : []).join(''); return { reply: parseDecision(text), model: this.brains.length > 1 && at.id !== at.model ? `${m.model}:${at.effort}` : m.model, tokensIn: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), tokensOut: u.output_tokens, costUsd: cost };
    } catch (e) {
      if (e instanceof InvalidReply || e instanceof Declined || signal.aborted) throw e; this.healthy = false;
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { this.fatal = true; this.error = 'the API key was rejected'; } else if (e instanceof Anthropic.NotFoundError) { this.gone.add(at.id); this.error = `the model "${at.model}" was not found for this key`; } else if (e instanceof Anthropic.BadRequestError) { this.gone.add(at.id); this.error = `the request was rejected: ${redact(e.message)}`; } else if (e instanceof Anthropic.RateLimitError) { this.pausedUntil = Date.now() + 1000 * Math.min(120, Number(e.headers?.get?.('retry-after')) || 20); this.error = 'rate limited; waiting'; } else { this.pausedUntil = Date.now() + 15_000; this.error = redact(e instanceof Error ? e.message : 'unknown error'); } throw new Error(this.error);
    }
  }
}
export class Declined extends Error {}
