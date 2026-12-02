import type { Message } from '../types';

// Fusionne deux listes de messages (dedoublonnees par id, la version la plus
// recente d'un meme message l'emporte) triees du plus ancien au plus recent.
export function mergeMessageLists(a: Message[], b: Message[]): Message[] {
  const map = new Map<string, Message>();
  [...a, ...b].forEach((m) => {
    if (!m || !m.id) return;
    map.set(m.id, { ...(map.get(m.id) || {}), ...m } as Message);
  });
  const ts = (m: Message) => new Date(m.date || m.createdAt || 0).getTime();
  return Array.from(map.values()).sort((x, y) => ts(x) - ts(y) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}
