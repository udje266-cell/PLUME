import type { TFunction } from 'i18next';
import { Message, Conversation, type User } from '../types';
import { authHeaders } from './serverSync';
import { mergeMessageLists } from './messageLists';
import React from 'react';

export interface UseMessagingActionsDeps {
  currentUser: User | null;
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  t: TFunction<"app", undefined>;
  setActiveConversationId: React.Dispatch<React.SetStateAction<string>>;
}

export function useMessagingActions({ currentUser, setConversations, t, setActiveConversationId }: UseMessagingActionsDeps) {
  // Messages operations
  const handleSendMessage = async (conversationId: string, content: string, replyToId?: string | null) => {
    if (!currentUser) return false;

    const tempMsgId = `msg_temp_${Date.now()}`;
    const newMsg: Message = {
      id: tempMsgId,
      senderId: currentUser.id,
      conversationId,
      content,
      date: new Date().toISOString(),
      isRead: false,
      sender: currentUser,
      replyToId: replyToId || null
    };

    // Optimistically add message to the correct conversation
    setConversations(prev => prev.map(c => {
      if (c.id === conversationId) {
        return {
          ...c,
          updatedAt: new Date().toISOString(),
          messages: [...c.messages, newMsg]
        };
      }
      return c;
    }));

    // Send new chat message to Express service
    return fetch('/api/messages', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ conversationId, content, replyToId: replyToId || undefined })
    })
    .then(async (res) => {
      if (res.ok) {
        const savedMsg = await res.json();
        // Replace temporary message with final saved message. Si j'etais
        // l'initiateur d'une demande PENDING, je decremente mon quota affiche.
        setConversations(prev => prev.map(c => {
          if (c.id === conversationId) {
            const isPendingRequester = c.requestStatus === 'PENDING' && c.requesterId === currentUser.id;
            return {
              ...c,
              requestMessagesLeft: isPendingRequester && typeof c.requestMessagesLeft === 'number'
                ? Math.max(0, c.requestMessagesLeft - 1)
                : c.requestMessagesLeft,
              // Dedoublonne si le message definitif est deja arrive (rafraichissement).
              messages: mergeMessageLists(c.messages.filter(m => m.id !== tempMsgId), [{ ...savedMsg, date: savedMsg.createdAt, clientKey: tempMsgId }])
            };
          }
          return c;
        }));
        return true;
      } else {
        let errMsg = t('errors.messageSend');
        let errCode = '';
        try {
          const data = await res.json();
          errMsg = data.error || errMsg;
          errCode = data.code || '';
        } catch (jsonErr) {
          // response is not JSON
        }
        // Limite de demande de message atteinte : on fige le quota a 0 pour
        // verrouiller le composer (au lieu d'un simple message d'erreur).
        if (errCode === 'MESSAGE_REQUEST_LIMIT' || errCode === 'MESSAGE_REQUEST_REJECTED') {
          setConversations(prev => prev.map(c => c.id === conversationId ? { ...c, requestMessagesLeft: 0 } : c));
        }
        alert(errMsg);
        // Revert optimistic update
        setConversations(prev => prev.map(c => {
          if (c.id === conversationId) {
            return {
              ...c,
              messages: c.messages.filter(m => m.id !== tempMsgId)
            };
          }
          return c;
        }));
        return false;
      }
    })
    .catch(e => {
      console.error('[PLUME] Erreur envoi message backend :', e);
      alert(t('errors.messageSendNetwork'));
      // Revert optimistic update
      setConversations(prev => prev.map(c => {
        if (c.id === conversationId) {
          return {
            ...c,
            messages: c.messages.filter(m => m.id !== tempMsgId)
          };
        }
        return c;
      }));
      return false;
    });
  };

  // Applique une mise à jour de message (édition / suppression globale) localement.
  const applyMessageUpdate = (updated: Message) => {
    setConversations(prev => prev.map(c => c.id === (updated.conversationId || c.id)
      ? { ...c, messages: c.messages.map(m => m.id === updated.id ? { ...m, ...updated, date: (updated as any).createdAt || m.date } : m.replyTo?.id === updated.id ? { ...m, replyTo: { ...m.replyTo, ...updated } } : m) }
      : c));
  };

  // Modifier un message texte (≤ 5 min côté serveur).
  const handleEditMessage = (messageId: string, content: string) => {
    fetch(`/api/messages/${messageId}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ content }),
    })
      .then(async (res) => {
        if (res.ok) applyMessageUpdate(await res.json());
        else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.editFailed')); }
      })
      .catch(() => alert(t('errors.editFailedNetwork')));
  };

  // Supprimer un message pour tout le monde (mes messages uniquement).
  const handleDeleteMessageForEveryone = (messageId: string) => {
    fetch(`/api/messages/${messageId}`, { method: 'DELETE', headers: authHeaders() })
      .then(async (res) => {
        if (res.ok) applyMessageUpdate(await res.json());
        else { const d = await res.json().catch(() => ({})); alert(d.error || t('errors.deleteFailed')); }
      })
      .catch(() => alert(t('errors.deleteFailedNetwork')));
  };

  const handleDeleteConversation = async (conversationId: string) => {
    // Retrait optimiste de l'UI, puis suppression serveur (cascade des messages).
    const removeLocally = () => {
      setConversations(prev => prev.filter(c => c.id !== conversationId));
      setActiveConversationId(prev => (prev === conversationId ? '' : prev));
    };
    try {
      const res = await fetch(`/api/conversations/${conversationId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok || res.status === 404) {
        removeLocally();
        return true;
      } else {
        let msg = t('errors.conversationDelete');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
        return false;
      }
    } catch {
      alert(t('errors.conversationDeleteNetwork'));
      return false;
    }
  };

  // Repondre a une demande de message (facon TikTok) : accepter -> echanges
  // illimites ; refuser -> l'initiateur ne peut plus ecrire.
  const handleRespondToMessageRequest = async (conversationId: string, accept: boolean) => {
    const newStatus = accept ? 'ACCEPTED' : 'REJECTED';
    try {
      const res = await fetch(`/api/conversations/${conversationId}/request/${accept ? 'accept' : 'reject'}`, {
        method: 'POST', headers: authHeaders(),
      });
      if (res.ok) {
        setConversations(previous => previous.map(conversation => conversation.id === conversationId ? { ...conversation, requestStatus: newStatus as any } : conversation));
      } else {
        let msg = t('errors.requestFailed');
        try { const d = await res.json(); if (d.error) msg = d.error; } catch {}
        alert(msg);
      }
    } catch {
      alert(t('errors.requestFailedNetwork'));
    }
  };

  // Un seul appel de creation a la fois par destinataire (anti double-tap).
  const startConvInflightRef = React.useRef<Record<string, Promise<Conversation>>>({});
  const handleStartConversation = (participantIds: string[]): Promise<Conversation> => {
    const key = [...participantIds].sort().join('|');
    const inflight = startConvInflightRef.current[key];
    if (inflight) return inflight;
    const p = doStartConversation(participantIds).finally(() => { delete startConvInflightRef.current[key]; });
    startConvInflightRef.current[key] = p;
    return p;
  };
  const doStartConversation = async (participantIds: string[]): Promise<Conversation> => {
    const targetUserId = participantIds.find(id => id !== currentUser?.id);
    if (currentUser?.id?.startsWith("user_") || (targetUserId && targetUserId.startsWith("user_"))) {
      console.error("[PLUME ERROR] Un ID commence par 'user_' ou correspond à un compte de démonstration interdit.");
    }
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ participantIds })
      });
      if (res.ok) {
        const conversation = await res.json();
        const mappedConv = {
          ...conversation,
          messages: (conversation.messages || []).map((m: any) => ({
            ...m,
            date: m.createdAt
          }))
        };
        // Prepend it if not already present
        setConversations(prev => {
          if (prev.some(c => c.id === mappedConv.id)) return prev;
          return [mappedConv, ...prev];
        });
        return mappedConv;
      } else {
        const errorData = await res.json();
        throw new Error(errorData.error || t('errors.conversationCreate'));
      }
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  return { handleSendMessage, handleEditMessage, handleDeleteMessageForEveryone, handleDeleteConversation, handleRespondToMessageRequest, handleStartConversation };
}
