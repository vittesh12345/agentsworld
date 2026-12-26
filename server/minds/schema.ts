import { z } from 'zod';
import type { MindReply } from '../../engine/mind';

const TOPICS = ['leaders', 'faith', 'work', 'family', 'wealth', 'danger', 'sharing', 'strangers', 'violence', 'the_voice', 'person'] as const;
const GOALS = ['home', 'partner', 'children', 'lead', 'mastery', 'discover', 'wealth', 'faith', 'explore', 'community', 'friend', 'revenge', 'protect', 'leave', 'freedom'] as const;

/** One shape for every decision, whatever model makes it. The engine re-checks the content afterwards. */
export const Decision = z.object({
  private_reasoning: z.string().describe('What you think to yourself. No one else will ever hear this.'),
  options_considered: z.array(z.object({ option_id: z.string(), thought: z.string().describe('why you might or might not') })).describe('Two to four options you weighed'),
  chosen_option_id: z.string().describe('Exactly one id copied from the list of options'),
  intention: z.string().describe('What you mean to do, in a few words'),
  public_speech: z.string().nullable().describe('Words said aloud, or null for silence. Required when the option is speaking to someone.'),
  speech_is_sincere: z.boolean().describe('false if you are lying, flattering or hiding something'),
  immediate_plan: z.array(z.string()).describe('The next one to four steps you have in mind'),
  follow_up_option_ids: z.array(z.string()).describe('Up to two other option ids to do afterwards; empty if none'),
  belief_changes: z.array(z.object({ topic: z.enum(TOPICS), subject_name: z.string().nullable().describe('for topic "person", who'), belief: z.string(), stance: z.number().describe('-1 against to 1 in favour') })),
  goal_changes: z.array(z.object({ op: z.enum(['add', 'drop', 'done']), kind: z.enum(GOALS), text: z.string().describe('completes the sentence "I want to ..."') })),
  relationship_changes: z.array(z.object({ name: z.string(), affection: z.number(), trust: z.number(), respect: z.number(), resentment: z.number(), why: z.string() })).describe('Changes from -8 to 8'),
  memories_to_keep: z.array(z.object({ text: z.string(), importance: z.number().describe('1 to 8'), emotion: z.number().describe('-1 to 1') })),
  confidence: z.number().describe('0 to 1'),
  emotion: z.string().describe('one word'),
});
export type Decision = z.infer<typeof Decision>;

export function toReply(d: Decision): MindReply {
  const n = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : 0)); const clean = (s: string | null) => s?.replace(/[\u0000-\u001f]+/g, ' ').replace(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]+/g, '').replace(/ {2,}/g, ' ').trim() || null; /* small models sometimes slip into another script */
  return { reasoning: clean(d.private_reasoning) ?? '', considered: d.options_considered.slice(0, 5).map(o => ({ id: o.option_id, why: o.thought })), choice: d.chosen_option_id.trim(), intention: clean(d.intention) ?? '', speech: clean(d.public_speech)?.replace(/^["“”]+|["“”]+$/g, '').slice(0, 240) ?? null, sincere: d.speech_is_sincere, plan: d.immediate_plan.slice(0, 4).map(s => clean(s) ?? '').filter(Boolean), then: d.follow_up_option_ids.slice(0, 2),
    beliefs: d.belief_changes.map(b => ({ topic: b.topic, subject: b.subject_name, text: b.belief, stance: n(b.stance, -1, 1) })), goals: d.goal_changes, relations: d.relationship_changes.map(r => ({ ...r, affection: n(r.affection, -8, 8), trust: n(r.trust, -8, 8), respect: n(r.respect, -8, 8), resentment: n(r.resentment, -8, 8) })), memories: d.memories_to_keep.map(m => ({ text: m.text, importance: n(m.importance, 1, 8), emotion: n(m.emotion, -1, 1) })), confidence: n(d.confidence, 0, 1), emotion: (clean(d.emotion) ?? 'calm').split(/\s+/)[0].toLowerCase().replace(/[^a-z-]/g, '') || 'calm' };
}
/** Throws a readable message when the text is not a usable decision. */
export function parseDecision(text: string): MindReply {
  let j: unknown; try { j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new InvalidReply('The reply was not valid JSON.'); } const r = Decision.safeParse(j); if (!r.success) throw new InvalidReply(`Wrong shape: ${r.error.issues.slice(0, 3).map(i => `${i.path.join('.') || 'reply'}: ${i.message}`).join('; ')}`); return toReply(r.data);
}
export class InvalidReply extends Error {}

// ── a compact version for small local models ─────────────────────────────────────────────
// Ollama emits object keys alphabetically, so keys are lettered to make the model think before it chooses.
const KEYS = { a_thought: 'private_reasoning', b_weighed: 'options_considered', c_choice: 'chosen_option_id', d_intention: 'intention', e_say: 'public_speech', f_honest: 'speech_is_sincere', g_plan: 'immediate_plan', h_then: 'follow_up_option_ids', i_beliefs: 'belief_changes', j_goals: 'goal_changes', k_people: 'relationship_changes', l_remember: 'memories_to_keep', n_mood: 'emotion' } as const;
/** The change lists are only asked for at moments when something may really have changed; they cost a small model many seconds. */
export function localSchema(ids: string[], names: string[], speak: boolean, full: boolean) {
  const str = (n: number) => ({ type: 'string', maxLength: n }), num = { type: 'number' }, arr = (items: object, maxItems: number, minItems = 0) => ({ type: 'array', items, maxItems, minItems });
  const obj = (p: Record<string, object>) => ({ type: 'object', properties: p, required: Object.keys(p) }), id = { type: 'string', enum: ids };
  return obj({
    a_thought: str(150), b_weighed: arr(id, 3, 2), c_choice: id, d_intention: str(50), e_say: speak ? { type: 'string', minLength: 3, maxLength: 110 } : str(80), f_honest: { type: 'boolean' }, g_plan: arr(str(40), 2, 1), h_then: arr(id, 1),
    ...(full ? {
      i_beliefs: arr(obj({ belief: str(70), stance: num, subject_name: names.length ? { type: 'string', enum: ['none', ...names] } : str(20), topic: { type: 'string', enum: [...TOPICS] } }), 1),
      j_goals: arr(obj({ kind: { type: 'string', enum: [...GOALS] }, op: { type: 'string', enum: ['add', 'drop'] }, text: str(50) }), 1),
      ...(names.length ? { k_people: arr(obj({ affection: num, name: { type: 'string', enum: names }, resentment: num, respect: num, trust: num, why: str(50) }), 1) } : {}),
      l_remember: arr(obj({ emotion: num, importance: num, text: str(90) }), 1),
    } : {}),
    n_mood: str(14),
  });
}
export function fromLocal(text: string): MindReply {
  let j: Record<string, unknown>; try { j = JSON.parse(text); } catch { throw new InvalidReply('The reply was cut off or was not valid JSON.'); } if (!j || typeof j !== 'object') throw new InvalidReply('The reply was not an object.'); const out: Record<string, unknown> = { belief_changes: [], goal_changes: [], relationship_changes: [], memories_to_keep: [], confidence: 0.6 }; for (const k in j) out[KEYS[k as keyof typeof KEYS] ?? k] = j[k]; if (Array.isArray(out.options_considered)) out.options_considered = [...new Set(out.options_considered)].map(o => typeof o === 'string' ? { option_id: o, thought: '' } : o); if (typeof out.public_speech === 'string' && /^(null|none|n\/a|\.*)$/i.test(out.public_speech.trim())) out.public_speech = null; for (const b of (out.belief_changes as { subject_name?: string | null }[] | undefined) ?? []) if (b.subject_name === 'none') b.subject_name = null; return parseDecision(JSON.stringify(out));
}
