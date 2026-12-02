import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import type { GroupMessage, Message, User } from '../../../types';
import { savedThreadScroll } from '../threadScroll';

interface UseThreadScrollDeps {
  scrollContainerRef: React.RefObject<HTMLDivElement>;
  lastThreadKeyRef: React.RefObject<string>;
  lastMsgCountRef: React.RefObject<number>;
  pinningActiveRef: React.RefObject<boolean>;
  threadKey: string;
  activeThreadCount: number;
  activeGroupId: string;
  activeConversationId: string;
  groupHasMore: Record<string, boolean>;
  convHasMore: Record<string, boolean>;
  onLoadOlderGroup: (groupId: string) => Promise<void>;
  onLoadOlderConversation: (conversationId: string) => Promise<void>;
  activeGroupMessages: GroupMessage[];
  threadMessages: Message[];
  currentUser: User;
}

export function useThreadScroll({ scrollContainerRef, lastThreadKeyRef, lastMsgCountRef, pinningActiveRef, threadKey, activeThreadCount, activeGroupId, activeConversationId, groupHasMore, convHasMore, onLoadOlderGroup, onLoadOlderConversation, activeGroupMessages, threadMessages, currentUser }: UseThreadScrollDeps) {
  // OUVERTURE D'UNE DISCUSSION : on EPINGLE le bas (dernier message) tant que le
  // contenu n'est pas pose (messages charges en asynchrone, images, hauteur dvh
  // qui se stabilise…). On observe les ajouts de contenu (MutationObserver) ET
  // les changements de taille (ResizeObserver) et on recolle a chaque fois. Des
  // que l'utilisateur fait un geste (doigt/molette) ou remonte, on relache.
  // → A l'ouverture on tombe TOUJOURS sur le message le plus recent, jamais en haut.
  // useLayoutEffect : on positionne le bas AVANT le 1er affichage → aucun flash
  // ni mouvement vers le 1er message.
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    lastThreadKeyRef.current = threadKey;
    lastMsgCountRef.current = activeThreadCount;
    if (!container) return;
    const savedTop = savedThreadScroll.get(threadKey);
    if (savedTop !== undefined) {
      savedThreadScroll.delete(threadKey);
      pinningActiveRef.current = false;
      container.scrollTop = savedTop;
      const raf = requestAnimationFrame(() => { container.scrollTop = savedTop; });
      return () => cancelAnimationFrame(raf);
    }

    let pinned = true;
    pinningActiveRef.current = true;
    // Defilement INSTANTANE (jamais anime) pendant l'epinglage.
    const prevBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';
    const toBottom = () => { if (pinned) container.scrollTop = container.scrollHeight; };

    const release = () => {
      if (!pinned) return;
      pinned = false;
      pinningActiveRef.current = false;
      container.style.scrollBehavior = prevBehavior;
      ro.disconnect();
      mo.disconnect();
      clearTimeout(deadline);
      container.removeEventListener('wheel', onGesture);
      container.removeEventListener('touchmove', onGesture);
      container.removeEventListener('scroll', onScroll);
    };
    const onGesture = () => release();
    const onScroll = () => {
      // L'utilisateur a remonte volontairement → on arrete d'epingler.
      const dist = container.scrollHeight - container.scrollTop - container.clientHeight;
      if (dist > 120) release();
    };

    const ro = new ResizeObserver(() => toBottom());
    const mo = new MutationObserver(() => toBottom());
    ro.observe(container);
    mo.observe(container, { childList: true, subtree: true });
    container.addEventListener('wheel', onGesture, { passive: true });
    container.addEventListener('touchmove', onGesture, { passive: true });
    container.addEventListener('scroll', onScroll, { passive: true });

    toBottom();
    // Filet : on relache au bout de 1,5 s quoi qu'il arrive (le contenu est pose).
    const deadline = window.setTimeout(release, 1500);

    return release;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey]);

  // ANCIENS MESSAGES : bouton en haut du fil. On garde la position de lecture
  // (les messages s'ajoutent AU-DESSUS sans faire sauter l'ecran).
  const threadHasMore = activeGroupId ? !!groupHasMore?.[activeGroupId] : !!(activeConversationId && convHasMore?.[activeConversationId]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderAnchorRef = useRef<number | null>(null);
  const loadOlder = async () => {
    const container = scrollContainerRef.current;
    if (loadingOlder) return;
    if (container) olderAnchorRef.current = container.scrollHeight - container.scrollTop;
    setLoadingOlder(true);
    try {
      if (activeGroupId) await onLoadOlderGroup?.(activeGroupId);
      else if (activeConversationId) await onLoadOlderConversation?.(activeConversationId);
    } finally {
      setLoadingOlder(false);
    }
  };
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (container && olderAnchorRef.current !== null) {
      container.scrollTop = container.scrollHeight - olderAnchorRef.current;
    }
    olderAnchorRef.current = null;
  }, [activeThreadCount]);
  useEffect(() => { olderAnchorRef.current = null; }, [threadKey]);

  // NOUVEAU message pendant qu'on lit : on ne descend que si l'utilisateur etait
  // deja en bas (sinon on le laisse tranquille). Ignore pendant l'epinglage initial.
  useEffect(() => {
    const container = scrollContainerRef.current;
    const grew = activeThreadCount > lastMsgCountRef.current;
    lastMsgCountRef.current = activeThreadCount;
    if (!container || pinningActiveRef.current || !grew) return;
    const thread: Array<{ senderId?: string }> = activeGroupId ? activeGroupMessages : threadMessages;
    const ownMessage = thread[thread.length - 1]?.senderId === currentUser.id;
    const dist = container.scrollHeight - container.scrollTop - container.clientHeight;
    // Son PROPRE message : on descend toujours dessus, meme si on avait remonte le fil.
    if (ownMessage || dist < 160) {
      container.scrollTop = container.scrollHeight;
      requestAnimationFrame(() => { container.scrollTop = container.scrollHeight; });
    }
  }, [activeThreadCount]);
  return { threadHasMore, loadingOlder, setLoadingOlder, olderAnchorRef, loadOlder };
}
