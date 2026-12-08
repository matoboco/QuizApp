import type { GameStatus } from './game';

/** The reactions a player can send to the big screen */
export const REACTION_EMOJIS = ['👍', '😂', '😮', '😍', '🔥', '👏'] as const;

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/** Minimum time between two reactions of one player */
export const REACTION_COOLDOWN_MS = 400;

export interface Reaction {
  emoji: ReactionEmoji;
  nickname: string;
}

export function isReactionEmoji(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && (REACTION_EMOJIS as readonly string[]).includes(value);
}

/** Reactions are off while a question is being answered, so they do not distract. */
export function reactionsAllowed(status: GameStatus): boolean {
  return status !== 'question';
}
