import { useSyncExternalStore } from 'react';
import type { ClientMsg, Detail, Frame, FrameAgent, FrameAnimal, Person, PlayMe, PlayMsg, SaveInfo, ServerMsg, Settings, Society } from '../engine/protocol';
import { makeTerrain } from '../engine/terrain';
import type { Building, Id, ResourceNode, WorldEvent } from '../engine/types';

export interface MindStatus {
  mode: string; queue: number; running: { local: number; claude: number }; counts: { claude: number; local: number; fallback: number; invalid: number; retried: number };
  local: { up: boolean; model: string; models: string[]; minds: { model: string; people: number; remote: boolean; up: boolean; backIn: number; avgMs: number }[]; tooBig: string[]; missing: string[]; remote: boolean; error: string; avgMs: number };
  claude: { configured: boolean; up: boolean; model: string; minds: { model: string; people: number; up: boolean }[]; skipped: string[]; error: string; spentUsd: number; budgetUsd: number };
  log: { id: number; at: number; agent: string; type: string; category: string; source: 'claude' | 'local' | 'fallback'; model?: string; ms: number; waitedMs: number; ok: boolean; retried: boolean; note?: string; tokensIn?: number; tokensOut?: number; costUsd?: number }[];
}
export type Overlay = 'none' | 'hunger' | 'danger' | 'groups' | 'ownership' | 'jobs' | 'wealth' | 'territory' | 'influence';
export type Follow = { kind: 'agent' | 'household' | 'clan' | 'building'; id: Id } | { kind: 'leader' } | null;
export type Selection = { kind: 'agent' | 'building' | 'household' | 'clan'; id: Id } | null;
interface Taped { at: number; frame: Frame; soc: Society }

const TAPE_MS = 6 * 60_000;
/** Everything the page knows. React reads it through useGame; the renderer reads it directly every frame. */
class Game {
  link: 'connecting' | 'open' | 'lost' = 'connecting';
  terrain: ReturnType<typeof makeTerrain> | null = null; seed = 0; worldKey = 0;
  nodes = new Map<Id, ResourceNode>(); frame: Frame | null = null; soc: Society | null = null; people = new Map<Id, Person>(); events: WorldEvent[] = [];
  /** the person the player lives as */ me: PlayMe | null = null; /** how the player sees while living as someone */ eyes: 'map' | 'behind' | 'own' = 'behind'; /** false when this browser cannot draw the view on foot */ canWalkView = true; /** opens the You panel, perhaps with someone to talk to */ youAt = 0; youWho: Id | null = null;
  detail: Detail | null = null; minds: MindStatus | null = null; settings: Settings = { mode: 'auto', waitForMinds: true, mix: true, speed: 1, paused: false }; faults: { t: number; what: string }[] = []; saves: SaveInfo[] = [];
  notices: { id: number; text: string; bad?: boolean }[] = [];
  overlay: Overlay = 'none'; follow: Follow = null; select: Selection = null; reveal = false; director = false; focus: { x: number; y: number; zoom?: number; at: number } | null = null; caption: { text: string; at: number } | null = null;
  tape: Taped[] = []; clips = new Map<number, Taped[]>(); replay: { from: Taped[]; i: number; t0: number; label: string; rate: number } | null = null;
  private ws: WebSocket | null = null; private subs = new Set<() => void>(); private v = 0; private n = 1; private queued = false; private retry = 600; private pendingClips: { id: number; until: number }[] = [];

  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  version = () => this.v;
  /** Tell React something changed, at most once per animation frame. */
  touch() { if (this.queued) return; this.queued = true; setTimeout(() => { this.queued = false; this.v++; this.subs.forEach(f => f()); }, 30); }
  set(p: Partial<Pick<Game, 'overlay' | 'follow' | 'select' | 'reveal' | 'director' | 'focus' | 'caption'>>) {
    Object.assign(this, p);
    if ('select' in p || 'reveal' in p) { const id = this.select?.kind === 'agent' ? this.select.id : null; if (this.detail && (this.detail.id !== id || !this.reveal)) this.detail = null; this.send({ op: 'watch', id, reveal: this.reveal }); }
    this.touch();
  }
  open(s: Selection, move = true) {
    if (s?.kind === 'agent' && this.select?.id !== s.id) this.reveal = false;
    this.set({ select: s, ...(move && s ? { follow: s as Follow, director: false } : {}) });
  }
  goto(x: number, y: number, zoom?: number) { this.set({ focus: { x, y, zoom, at: performance.now() }, follow: null, director: false }); }

  private resting = false; private nap?: ReturnType<typeof setTimeout>;
  /** A world on another computer sends a lot of data. A page nobody can see lets go of it after a minute, and picks it up again when it is looked at. */
  rest() { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return; document.addEventListener('visibilitychange', () => { clearTimeout(this.nap); if (document.hidden) this.nap = setTimeout(() => { this.resting = true; this.ws?.close(); }, 60_000); else if (this.resting) { this.resting = false; this.connect(); } }); }
  connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); this.ws = ws;
    ws.onopen = () => { this.link = 'open'; this.retry = 600; if (this.select?.kind === 'agent') this.set({ select: this.select }); this.touch(); };
    ws.onmessage = e => this.take(JSON.parse(e.data) as ServerMsg);
    ws.onclose = () => { if (this.ws !== ws) return; this.link = 'lost'; this.touch(); if (this.resting) return; setTimeout(() => this.connect(), this.retry = Math.min(6000, this.retry * 1.6)); };
  }
  /** Look from above, from behind your own person, or through their eyes. */
  look(v: Game['eyes']) { if (v !== 'map' && !this.canWalkView) { v = 'map'; this.notice('This browser cannot draw the view on foot, so you stay on the map.', true); } this.eyes = v; if (this.me) this.follow = { kind: 'agent', id: this.me.id }; this.director = false; this.replay = null; this.touch(); }
  /** Is the player on foot, rather than looking at the map? */
  get onFoot() { return !!this.me && this.eyes !== 'map' && this.canWalkView && !this.replay && !this.director && this.follow?.kind === 'agent' && this.follow.id === this.me.id; }
  play(p: PlayMsg) { this.send({ op: 'play', p }); }
  openYou(who: Id | null = null) { this.youAt = Date.now(); this.youWho = who; this.touch(); }
  send(m: ClientMsg) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  notice(text: string, bad?: boolean) { const id = this.n++; this.notices = [...this.notices.slice(-2), { id, text, bad }]; setTimeout(() => { this.notices = this.notices.filter(x => x.id !== id); this.touch(); }, bad ? 8000 : 5000); this.touch(); }

  private take(m: ServerMsg) {
    switch (m.op) {
      case 'hello': {
        const same = this.terrain && this.seed === m.seed; if (!same) this.terrain = makeTerrain(m.seed);
        this.seed = m.seed; this.worldKey++; this.nodes = new Map(m.nodes.map(n => [n.id, n])); this.events = m.events; this.settings = m.settings; this.tape = []; this.clips.clear(); this.replay = null; this.pendingClips = [];
        if (!same || (this.frame && m.tick < this.frame.tick - 50)) { this.select = null; this.follow = null; this.detail = null; this.focus = { x: m.cave.x + 1, y: m.cave.y + 6, zoom: 30, at: performance.now() }; }
        break;
      }
      case 'frame': {
        this.frame = m; const now = performance.now();
        if (this.soc && (!this.tape.length || now - this.tape[this.tape.length - 1].at > 180) && !(m.paused && this.tape.length && this.tape[this.tape.length - 1].frame.tick === m.tick)) { this.tape.push({ at: now, frame: m, soc: this.soc }); while (this.tape.length && now - this.tape[0].at > TAPE_MS) this.tape.shift(); }
        for (const p of [...this.pendingClips]) if (now > p.until) { this.pendingClips.splice(this.pendingClips.indexOf(p), 1); const c = this.tape.filter(x => x.at > p.until - 14_000 && x.at <= p.until); if (c.length > 12) { this.clips.set(p.id, c); if (this.clips.size > 40) this.clips.delete(this.clips.keys().next().value!); this.touch(); } }
        return;
      }
      case 'society': this.soc = m; this.people = new Map(m.people.map(p => [p.id, p])); break;
      case 'detail': if (this.select?.kind === 'agent' && this.select.id === m.id && (m.dead || m.revealed === this.reveal)) this.detail = m; break;
      case 'play': { const was = this.me; this.me = m.me; if (m.me && was?.id !== m.me.id) { this.eyes = 'behind'; this.follow = { kind: 'agent', id: m.me.id }; this.director = false; this.replay = null; const a = this.frame?.agents.find(x => x.i === m.me!.id); if (a) this.focus = { x: a.x, y: a.y, zoom: 38, at: performance.now() }; } break; }
      case 'nodes': for (const n of m.set) this.nodes.set(n.id, n); for (const i of m.del) this.nodes.delete(i); return;
      case 'events': this.events = [...this.events, ...m.events].slice(-400); for (const e of m.events) if (e.weight >= 5) this.pendingClips.push({ id: e.id, until: performance.now() + 6000 }); break;
      case 'status': this.minds = m.minds as MindStatus; this.settings = m.settings; this.faults = m.faults; break;
      case 'saves': this.saves = m.saves; break;
      case 'notice': return this.notice(m.text, m.bad);
    }
    this.touch();
  }

  // ── replay ──
  watch(tape: Taped[], label: string, rate = 1) { if (tape.length < 2) return; this.replay = { from: tape, i: 0, t0: performance.now(), label, rate }; this.touch(); }
  rewind(seconds: number) { const now = performance.now(), t = this.tape.filter(x => x.at > now - seconds * 1000); if (t.length < 5) return this.notice('Nothing has been recorded yet. Watch for a little while first.'); this.watch([...t], `The last ${Math.round((now - t[0].at) / 1000)} seconds`); }
  live() { this.replay = null; this.touch(); }
  /** What to draw right now: the live world, or a moment from the tape. */
  view(): { frame: Frame | null; soc: Society | null } {
    const r = this.replay; if (!r) return { frame: this.frame, soc: this.soc }; const t = r.from[0].at + (performance.now() - r.t0) * r.rate; while (r.i < r.from.length - 1 && r.from[r.i + 1].at <= t) r.i++;
    if (r.i >= r.from.length - 1) { if (t > r.from[r.from.length - 1].at + 900) this.live(); return r.from[r.from.length - 1]; } return r.from[r.i];
  }

  // ── lookups ──
  building(id: Id | null | undefined): Building | undefined { return id == null ? undefined : this.soc?.buildings.find(b => b.id === id); }
  name(id: Id | null | undefined) { return id == null ? 'no one' : this.people.get(id)?.name ?? this.soc?.tombs.find(t => t.id === id)?.name ?? 'someone gone'; }
  agentFrame(id: Id): FrameAgent | undefined { return this.view().frame?.agents.find(a => a.i === id); }
  householdName(id: Id | null) { const h = this.soc?.households.find(x => x.id === id); return h?.name ?? null; }
}
export const game = new Game();
export const useGame = () => { useSyncExternalStore(game.sub, game.version); return game; };
export type { FrameAgent, FrameAnimal, Person, Society, Frame };
