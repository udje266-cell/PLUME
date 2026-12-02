import type { GroupMessage } from '../types';

type IncomingGroupMessage = GroupMessage & { clientId?: string };

/**
 * Ajoute un message de club recu (socket ou reponse du POST) sans doublon :
 * - deja present (meme id) -> inchange ;
 * - porte le clientId d'un message optimiste local -> le remplace a sa place ;
 * - sinon (autre appareil du meme compte, autre membre) -> ajoute en fin.
 */
export function mergeIncomingGroupMessage(previous: GroupMessage[], incoming: IncomingGroupMessage): GroupMessage[] {
  const { clientId, ...message } = incoming;
  const withoutTemp = clientId ? previous.filter(m => m.id !== clientId) : previous;
  if (withoutTemp.some(m => m.id === message.id)) return withoutTemp.length === previous.length ? previous : withoutTemp;
  const tempIndex = clientId ? previous.findIndex(m => m.id === clientId) : -1;
  if (tempIndex === -1) return [...previous, message as GroupMessage];
  return previous.map((m, index) => (index === tempIndex ? (message as GroupMessage) : m));
}
