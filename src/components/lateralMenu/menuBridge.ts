/**
 * Pont entre la barre de navigation (qui connait l'etat de l'app) et le volet
 * lateral (rendu par App sans ces props). MainNavigation publie un instantane ;
 * le volet le lit et emet des evenements que MainNavigation relaie.
 */
import { useSyncExternalStore } from 'react';

export type MenuTab = 'home' | 'explore' | 'library' | 'write' | 'messages' | 'profile' | 'admin' | 'achievements' | 'challenges';

export interface MenuContextSnapshot {
  activeTab: MenuTab;
  user: {
    id: string;
    username: string;
    avatar: string;
    role: string;
    isVerified: boolean;
    followersCount: number;
    followingCount: number;
  } | null;
  darkMode: boolean;
  unreadMessages: number;
  unreadNotifications: number;
}

export const MENU_EVENTS = {
  navigate: 'plume:navigate',
  toggleTheme: 'plume:toggle-theme',
  openNotifications: 'plume:open-notifications',
  openSettings: 'plume:open-settings',
} as const;

let snapshot: MenuContextSnapshot = {
  activeTab: 'home',
  user: null,
  darkMode: false,
  unreadMessages: 0,
  unreadNotifications: 0,
};
const listeners = new Set<() => void>();

export function publishMenuContext(next: MenuContextSnapshot): void {
  snapshot = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useMenuContext(): MenuContextSnapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export function emitMenuEvent(name: string, detail?: unknown): void {
  window.dispatchEvent(new CustomEvent(name, detail === undefined ? undefined : { detail }));
}
