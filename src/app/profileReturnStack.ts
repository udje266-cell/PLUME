/**
 * Pile de retour des profils consultés : « retour » (bouton Android, bouton
 * du profil) ramène au profil PRÉCÉDENT, ou à la fiche d'œuvre / la messagerie
 * d'où le profil a été ouvert, au lieu de tomber sur son propre profil.
 */
import type { Story, User } from '../types';
import type { AppTab } from './types';

export interface ProfileReturnEntry {
  /** Profil tiers affiché avant (null = aucun). */
  user: User | null;
  /** Fiche d'œuvre ouverte avant (null = aucune). */
  story: Story | null;
  /** Onglet à rouvrir (messagerie, ou onglet sous la fiche d'œuvre). */
  tab: AppTab | null;
}

export const MAX_PROFILE_RETURN_DEPTH = 20;

export function pushProfileReturn(stack: readonly ProfileReturnEntry[], entry: ProfileReturnEntry, nextUserId: string): ProfileReturnEntry[] {
  // Rouvrir le profil déjà affiché ne crée pas d'étape.
  if (entry.user?.id === nextUserId && !entry.story) return [...stack];
  return [...stack, entry].slice(-MAX_PROFILE_RETURN_DEPTH);
}

export function popProfileReturn(stack: readonly ProfileReturnEntry[]): { entry: ProfileReturnEntry | null; rest: ProfileReturnEntry[] } {
  if (!stack.length) return { entry: null, rest: [] };
  return { entry: stack[stack.length - 1], rest: stack.slice(0, -1) };
}
