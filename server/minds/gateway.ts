import type { MindMeta, MindReply, ThinkRequest } from '../../engine/mind';
import { checkReply } from '../../engine/mind';
import type { MindSource, World } from '../../engine/types';
import { MODES, redact, type Config, type Mode } from '../config';
import { cast } from './cast';
import { ClaudeMind, Declined, type ClaudeBrain } from './claudeMind';
import { fallbackThink } from './fallbackMind';
import { Limited, LocalMind, type Station } from './localMind';
import { buildPrompt } from './prompt';
import { InvalidReply } from './schema';

/**
 * MindGateway is the only door between the world and any mind. It holds the decision queue, picks a provider for each
 * request, validates what comes back, retries once, and otherwise uses the fallback mind, always recording who really decided.
 */
interface Job { req: ThinkRequest; since: number; skip: Set<MindSource>; notes: string[]; abort?: AbortController; lane?: 'local' | 'claude' }
export interface CallLog { id: number; at: number; agent: string; type: string; category: string; source: MindSource; model?: string; ms: number; waitedMs: number; ok: boolean; retried: boolean; note?: string; tokensIn?: number; tokensOut?: number; costUsd?: number }
export interface Host { world(): World; apply(key: number, r: MindReply, m: MindMeta): string | null; isPending(key: number): boolean }

export class MindGateway {
  local: LocalMind; claude: ClaudeMind; mode: Mode; log: CallLog[] = []; counts = { claude: 0, local: 0, fallback: 0, invalid: 0, retried: 0 }; watched: number | null = null; /** different local models for different people */ mix = true;
  private jobs = new Map<number, Job>(); private running = { local: 0, claude: 0 }; private busy = new Map<string, number>(); private n = 1; private probing = 0; private failures = new Map<string, number>(); private paused = new Map<string, number>(); private avg = new Map<string, number>(); private loaded = new Map<string, string>(); private minds = { at: 0, key: '', map: new Map<number, Station>() }; private claudes = { at: 0, key: '', map: new Map<number, ClaudeBrain>() };
  constructor(private cfg: Config, private host: Host, opts: { claudeBaseUrl?: string } = {}) { this.mode = cfg.mode; this.local = new LocalMind(cfg.ollamaUrl, cfg.ollamaModel, cfg.localMinds, cfg.modelKeys); this.claude = new ClaudeMind(cfg.claudeModel, cfg.claudeMinds, cfg.claudeBudgetUsd, cfg.hasClaudeKey, opts.claudeBaseUrl); }

  setMode(m: Mode) { if (!MODES.includes(m)) return; this.mode = m; for (const j of this.jobs.values()) j.skip.clear(); this.pump(); }
  async probe() { this.probing = Date.now(); await this.local.probe(); this.pump(); }
  private working() { const now = Date.now(); return this.local.healthy ? this.local.stations.filter(x => (this.paused.get(x.url) ?? 0) < now) : []; }
  /** The local model this person thinks with. If one goes quiet, its people move to those that still answer. */
  brain(agent: number): Station | undefined {
    const up = this.working(); if (!this.mix || up.length < 2) return up[up.length - 1]; const key = up.map(x => x.id).join('|');
    if (Date.now() - this.minds.at > 1000 || this.minds.key !== key) this.minds = { at: Date.now(), key, map: cast(this.host.world(), up) }; return this.minds.map.get(agent) ?? up[0];
  }
  /** The Claude this person thinks with, shared out the same way. */
  claudeBrain(agent: number): ClaudeBrain | undefined {
    const up = this.claude.working; if (!this.mix || up.length < 2) return up[up.length - 1]; const key = up.map(x => x.id).join('|');
    if (Date.now() - this.claudes.at > 1000 || this.claudes.key !== key) this.claudes = { at: Date.now(), key, map: cast(this.host.world(), up) }; return this.claudes.map.get(agent) ?? up[0];
  }
  /** What this person usually thinks with under the current mode, for the page. */
  brainName(agent: number): string { const c = this.claude.available() ? this.claudeBrain(agent)?.id : undefined, l = this.brain(agent)?.id; if (c && l && (this.mode === 'claude_important' || this.mode === 'auto')) return `${l} day to day, ${c} for big moments`; return (['claude_always', 'claude_important', 'auto'].includes(this.mode) && this.claude.available() ? this.claudeBrain(agent)?.id : undefined) ?? this.brain(agent)?.id ?? ''; }
  setMix(v: boolean) { this.mix = v; this.minds.at = this.claudes.at = 0; this.pump(); }
  private localUp() { return this.working().length > 0; }

  /** Which minds may answer this request, in order of preference, under the current mode. */
  route(r: ThinkRequest): MindSource[] {
    if (r.category === 'danger' || r.category === 'child') return ['fallback']; // reflexes and toddlers: a model would answer too late to matter
    const important = r.weight >= 6 || ['politics', 'conflict', 'life', 'important talk', 'invention'].includes(r.category);
    switch (this.mode) { case 'fallback': return ['fallback']; case 'local': return ['local', 'fallback']; case 'claude_important': return important ? ['claude', 'local', 'fallback'] : ['local', 'fallback']; case 'claude_always': return ['claude', 'local', 'fallback']; default: return important ? ['claude', 'local', 'fallback'] : ['local', 'fallback']; }
  }
  private up(s: MindSource) { return s === 'fallback' || (s === 'local' ? this.localUp() : this.claude.available()); }
  /** How long one decision may wait in line. Automatic mode keeps the world moving; the others hold out for a model. */
  private patience() { return this.mode === 'auto' ? 14_000 : 90_000; }

  submit(req: ThinkRequest) { this.jobs.set(req.key, { req, since: Date.now(), skip: new Set(), notes: [] }); queueMicrotask(() => this.pump()); }
  cancel(key: number) { const j = this.jobs.get(key); if (j) { this.jobs.delete(key); j.abort?.abort(); } }
  clear() { for (const k of [...this.jobs.keys()]) this.cancel(k); }
  private priority(j: Job) { const r = j.req; return r.weight + (Date.now() - j.since) / 4000 + (r.type === 'reply' || r.type === 'close' ? 3 : 0) + (r.agent === this.watched ? 5 : 0) + (r.type === 'reflect' ? -3 : 0) + (r.urgent ? 6 : 0) + (this.warm(r.agent) ? 2 : 0); /* swapping models costs time, so people who share one tend to be asked together */ }

  private warm(agent: number) { const b = this.brain(agent); return !!b && this.loaded.get(b.url) === b.id; }

  pump() {
    const waiting = [...this.jobs.values()].filter(j => !j.lane).sort((a, b) => this.priority(b) - this.priority(a)); const ahead = new Map<string, number>();
    for (const j of waiting) {
      if (!this.jobs.has(j.req.key)) continue; const pick = this.route(j.req).find(s => !j.skip.has(s) && this.up(s)) ?? 'fallback';
      if (pick === 'fallback') { const want = this.route(j.req)[0]; if (want !== 'fallback' && !j.notes.length) j.notes.push(want === 'claude' && !this.claude.available() ? `Claude unavailable (${this.claude.error}); local model unavailable (${this.local.error || 'resting after errors'})` : `local model unavailable (${this.local.error || 'resting after errors'})`); this.fallback(j); continue; }
      const at = pick === 'local' ? this.brain(j.req.agent) : undefined, line = at?.url ?? 'claude', cap = at ? this.cfg.localConcurrency : this.cfg.claudeConcurrency; if ((this.busy.get(line) ?? 0) < cap) { if (pick === 'local' && this.route(j.req)[0] === 'claude' && !j.notes.length) j.notes.push(`Claude unavailable (${this.claude.error}); answered by the local model`); void this.run(j, pick as 'local' | 'claude', at); continue; }
      const waited = Date.now() - j.since, n = (ahead.get(line) ?? 0) + 1, eta = (n * (this.avg.get(line) ?? (at ? 6000 : 4000))) / cap; ahead.set(line, n); if (waited > this.patience() || (this.mode === 'auto' && waited + eta > this.patience() * 1.6)) { j.notes.push('too many decisions were waiting for a model'); this.fallback(j); }
    }
  }
  /** Regular upkeep: let impatient requests through and look for a model that has come up. */
  heartbeat() { if (Date.now() - this.probing > (this.local.healthy ? 30_000 : 10_000)) void this.probe(); this.pump(); }

  private async run(j: Job, lane: 'local' | 'claude', at?: Station) {
    const line = at?.url ?? 'claude', count = (d: number) => { this.running[lane] += d; this.busy.set(line, (this.busy.get(line) ?? 0) + d); }; if (at) this.loaded.set(line, at.id); j.lane = lane; count(1); const t0 = Date.now(); j.abort = new AbortController(); const timer = setTimeout(() => j.abort!.abort(), 75_000); let problem: string | null = null, tokensIn = 0, tokensOut = 0, cost = 0;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!this.host.isPending(j.req.key)) return; const cb = lane === 'claude' ? this.claudeBrain(j.req.agent) : undefined; const p = buildPrompt(this.host.world(), j.req, lane === 'local', cb?.narrow && this.mix);
        try { const r = await (lane === 'local' ? this.local.think(p, problem, j.abort.signal, at) : this.claude.think(p, problem, j.abort.signal, cb)); tokensIn += r.tokensIn ?? 0; tokensOut += r.tokensOut ?? 0; cost += r.costUsd ?? 0; if (!this.jobs.has(j.req.key)) return; const label = new Map(j.req.options.map(o => [o.id, o.label])); r.reply.plan = r.reply.plan.map(s => label.get(s.trim()) ?? (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(s) ? s.replaceAll('_', ' ') : s)); problem = checkReply(j.req, r.reply); if (!problem) { const ms = Date.now() - t0; this.avg.set(line, (this.avg.get(line) ?? ms) * 0.8 + ms * 0.2); this.failures.delete(line); this.finish(j, r.reply, { source: lane, model: r.model, ms, retried: attempt > 0, note: j.notes.join('; ') || undefined }, { tokensIn, tokensOut, costUsd: cost }); return; } }
        catch (e) { if (!(e instanceof InvalidReply)) throw e; problem = e.message; }
        this.counts.invalid++; if (attempt === 0) this.counts.retried++;
      }
      j.skip.add('claude'); j.skip.add('local'); j.notes.push(`the ${lane === 'local' ? 'local model' : 'Claude'} reply was unusable twice (${redact(problem ?? '')})`.replace('the Claude', 'Claude’s'));
    } catch (e) {
      if (!this.jobs.has(j.req.key)) return; const why = j.abort.signal.aborted ? 'took too long' : redact(e instanceof Error ? e.message : String(e)); j.skip.add(lane); j.notes.push(`${lane === 'claude' ? 'Claude' : 'local model'} failed: ${why}`); if (at && e instanceof Limited) { this.paused.set(line, Date.now() + e.waitMs); if (this.working().length) { j.skip.delete('local'); j.notes.push('asked another model'); } } else if (at) { const f = (this.failures.get(line) ?? 0) + 1; this.failures.set(line, f); if (f >= 3) { this.paused.set(line, Date.now() + 20_000); this.failures.delete(line); void this.probe(); } } if (e instanceof Declined) j.skip.add('claude');
    } finally { clearTimeout(timer); count(-1); j.lane = undefined; setTimeout(() => this.pump(), 0); }
  }
  private fallback(j: Job) { if (!this.host.isPending(j.req.key)) { this.jobs.delete(j.req.key); return; } this.finish(j, fallbackThink(this.host.world(), j.req), { source: 'fallback', ms: 0, note: j.notes.join('; ') || undefined }, {}); }
  private finish(j: Job, r: MindReply, m: MindMeta, x: Partial<CallLog>) {
    const a = this.host.world().agents[j.req.agent]; this.jobs.delete(j.req.key); this.host.apply(j.req.key, r, m); if (m.source !== 'you') this.counts[m.source]++; if (m.source !== 'fallback' || (m.note && this.mode !== 'fallback')) { this.log.push({ id: this.n++, at: Date.now(), agent: a?.name ?? '?', type: j.req.type, category: j.req.category, source: m.source, model: m.model, ms: m.ms ?? 0, waitedMs: Date.now() - j.since - (m.ms ?? 0), ok: m.source !== 'fallback', retried: !!m.retried, note: m.note, ...x }); if (this.log.length > 200) this.log.shift(); }
  }
  /** Which model serves how many people, strongest first. */
  private crew() { const n = new Map<string, number>(); for (const a of Object.values(this.host.world().agents)) if (a.age >= 14) { const b = this.brain(a.id); if (b) n.set(b.id, (n.get(b.id) ?? 0) + 1); } const up = this.working(); return [...this.local.stations].reverse().map(x => ({ model: x.id, people: n.get(x.id) ?? 0, remote: x.remote, up: up.includes(x), backIn: Math.max(0, Math.round(((this.paused.get(x.url) ?? 0) - Date.now()) / 1000)), avgMs: Math.round(this.avg.get(x.url) ?? 0) })); }
  private claudeCrew() { const n = new Map<string, number>(); for (const a of Object.values(this.host.world().agents)) if (a.age >= 14) { const b = this.claudeBrain(a.id); if (b) n.set(b.id, (n.get(b.id) ?? 0) + 1); } const up = this.claude.working; return [...this.claude.brains].reverse().map(x => ({ model: x.id, people: n.get(x.id) ?? 0, up: up.includes(x) })); }
  /** Decisions a language model still owes the world. */
  get backlog() { return this.jobs.size; }
  status() { const l = this.local, c = this.claude; c.available(); return { mode: this.mode, queue: this.jobs.size, running: { ...this.running }, counts: { ...this.counts }, local: { up: this.localUp(), model: l.model, models: l.models, minds: this.crew(), tooBig: l.tooBig, missing: l.missing, remote: l.stations.some(x => x.remote), error: l.error, avgMs: Math.round(l.main ? this.avg.get(l.main.url) ?? 0 : 0) }, claude: { configured: c.configured, up: c.configured && c.available(), model: c.model, minds: this.claudeCrew(), skipped: c.skipped, error: c.error, spentUsd: Math.round(c.spentUsd * 1e4) / 1e4, budgetUsd: c.budgetUsd }, log: this.log.slice(-60) }; }
}
