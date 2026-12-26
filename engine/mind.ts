import type { Option } from './options';
import type { BeliefTopic, GoalKind, Id, MindSource } from './types';

/**
 * The contract between the world and any mind. The engine hands a mind ONE agent's private view and a list of
 * physically possible options; the mind hands back a structured decision. Every kind of thinking uses the same shape.
 */
export type ThinkType = 'act' | 'reply' | 'close' | 'vote' | 'reflect';
export interface ThinkRequest {
  key: number; agent: Id; type: ThinkType;
  /** 0 = trivial, 10 = life-changing. The gateway uses it to choose a provider and a queue position. */
  weight: number; reason: string; options: Option[]; convo?: Id; at: number; urgent?: boolean; category: string;
}
export interface MindReply {
  reasoning: string;
  considered: { id: string; why: string; score?: number }[];
  choice: string;
  intention: string;
  speech: string | null;
  sincere: boolean;
  plan: string[];
  /** option ids to try afterwards; kept on the agent's agenda and re-checked when their time comes */
  then: string[];
  beliefs: { topic: BeliefTopic; subject: string | null; text: string; stance: number }[];
  goals: { op: 'add' | 'drop' | 'done'; kind: GoalKind; text: string }[];
  relations: { name: string; affection: number; trust: number; respect: number; resentment: number; why: string }[];
  memories: { text: string; importance: number; emotion: number }[];
  confidence: number;
  emotion: string;
}
export interface MindMeta { source: MindSource; model?: string; ms?: number; retried?: boolean; note?: string }

/** Semantic validation. Shape is already checked by the provider's schema; this checks it against *this* agent's reality. */
export function checkReply(req: ThinkRequest, r: MindReply): string | null {
  if (!r || typeof r !== 'object') return 'The reply was not an object.';
  if (!req.options.some(o => o.id === r.choice)) return `"${String(r.choice).slice(0, 60)}" is not one of the available option ids. Choose exactly one of: ${req.options.map(o => o.id).join(', ')}`;
  const o = req.options.find(x => x.id === r.choice)!; if ((o.topic || req.type === 'reply') && !r.speech?.trim()) return 'This choice is a conversation, so public_speech must contain the words spoken aloud.';
  return null;
}
