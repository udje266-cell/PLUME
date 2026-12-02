import React, { useState, useRef } from 'react';
import type { Message, User } from '../../../types';
import { parseSticker } from '../../../utils/stickers';
import { isEditableChatText } from '../../../utils/chatContent';

interface UseMessageActionsDeps {
  currentUser: User;
  messageInputRef: React.RefObject<HTMLTextAreaElement>;
  setMessageText: React.Dispatch<React.SetStateAction<string>>;
  setSpoilerMode: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useMessageActions({ currentUser, messageInputRef, setMessageText, setSpoilerMode }: UseMessageActionsDeps) {
  // Répondre / modifier / supprimer (messages privés, façon WhatsApp).
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [actionMsg, setActionMsg] = useState<Message | null>(null);
  const deletedMsgsKey = `plume_deleted_msgs_${currentUser.id}`;
  const [deletedForMe, setDeletedForMe] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(deletedMsgsKey) || '[]')); } catch { return new Set(); }
  });
  const deleteForMe = (id: string) => {
    setDeletedForMe((prev) => {
      const next = new Set(prev); next.add(id);
      try { localStorage.setItem(deletedMsgsKey, JSON.stringify([...next].slice(-500))); } catch { /* ignore */ }
      return next;
    });
    setActionMsg(null);
  };
  const longPressRef = useRef<any>(null);
  const startLongPress = (msg: Message) => { longPressRef.current = setTimeout(() => setActionMsg(msg), 480); };
  const cancelLongPress = () => { if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; } };
  // Un message peut être modifié s'il est à moi, en texte, et envoyé il y a < 5 min.
  const canEdit = (m: Message) => m.senderId === currentUser.id && !m.deletedForEveryone && !parseSticker(m.content) && isEditableChatText(m.content) && (Date.now() - new Date(m.date || m.createdAt || 0).getTime() < 5 * 60 * 1000);
  // « Supprimer pour tout le monde » : possible uniquement sur ses propres
  // messages et dans les 6 minutes suivant l'envoi.
  const canDeleteForEveryone = (m: Message) => m.senderId === currentUser.id && !m.deletedForEveryone && (Date.now() - new Date(m.date || m.createdAt || 0).getTime() < 6 * 60 * 1000);
  const startReply = (m: Message) => { setReplyTo(m); setEditingMsg(null); setActionMsg(null); messageInputRef.current?.focus(); };
  const startEdit = (m: Message) => {
    setEditingMsg(m); setReplyTo(null);
    // Édition d'un spoiler (club ou message privé) : on retire les ||…|| pour éditer le texte
    // nu, et on réactive le mode spoiler (il sera ré-encadré à l'envoi).
    const spoilerMatch = m.content.match(/^\|\|([\s\S]+)\|\|$/);
    if (spoilerMatch) { setMessageText(spoilerMatch[1]); setSpoilerMode(true); }
    else { setMessageText(m.content); setSpoilerMode(false); }
    setActionMsg(null);
    setTimeout(() => messageInputRef.current?.focus(), 0);
  };
  return { replyTo, setReplyTo, editingMsg, setEditingMsg, actionMsg, setActionMsg, deletedMsgsKey, deletedForMe, setDeletedForMe, deleteForMe, longPressRef, startLongPress, cancelLongPress, canEdit, canDeleteForEveryone, startReply, startEdit };
}
