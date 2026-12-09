import type { AppTab } from './types';
import type { TFunction } from 'i18next';
import React, { useState, useEffect } from 'react';
import { parseRecitId, parseGroupCode, parseProfileId } from './deepLinks';
import { Story, type User, type ReadingGroup } from '../types';

export interface UseDeepLinksDeps {
  isAuthenticated: boolean;
  currentUser: User | null;
  stories: Story[];
  setActiveTab: React.Dispatch<React.SetStateAction<AppTab>>;
  handleSelectStoryForReading: (story: Story, opts?: { force?: boolean; }) => void;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  t: TFunction<"app", undefined>;
  normalizeFetchedStory: (story: Story) => Story;
  setGroups: React.Dispatch<React.SetStateAction<ReadingGroup[]>>;
  handleViewUserProfile?: (userId: string) => void;
}

export function useDeepLinks({ isAuthenticated, currentUser, stories, setActiveTab, handleSelectStoryForReading, authHeaders, t, normalizeFetchedStory, setGroups, handleViewUserProfile }: UseDeepLinksDeps) {
  // Lien profond de partage : `/r/<id>` (ou `?recit=`) ouvre directement le récit.
  // On attend que les récits soient chargés, puis on consomme une seule fois.
  // `deepLinkNonce` permet de re-declencher quand un lien arrive a chaud (App Link
  // ouvert alors que l'app tourne deja -> evenement Capacitor `appUrlOpen`).
  const [deepLinkNonce, setDeepLinkNonce] = useState(0);
  const deepLinkConsumedRef = React.useRef(false);
  useEffect(() => {
    if (deepLinkConsumedRef.current) return;
    if (!isAuthenticated || !currentUser || stories.length === 0) return;
    const recitId = parseRecitId(window.location.href);
    if (!recitId) return;
    deepLinkConsumedRef.current = true;
    const target = stories.find((s) => s.id === recitId);
    if (target) {
      setActiveTab('home');
      handleSelectStoryForReading(target);
    } else {
      // Récit absent des listes chargées : chargement unitaire, sinon message.
      fetch(`/api/stories/${encodeURIComponent(recitId)}`, { headers: authHeaders() })
        .then((res) => (res.ok ? res.json() : null))
        .then((story: Story | null) => {
          if (!story?.id) { alert(t('errors.storyNotFound')); return; }
          setActiveTab('home');
          handleSelectStoryForReading(normalizeFetchedStory(story));
        })
        .catch(() => alert(t('errors.storyNotFound')));
    }
    // Retire le paramètre de l'URL (évite de rouvrir au prochain rendu/refresh).
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('recit');
      if (/^\/r\//.test(url.pathname)) url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* history indisponible */
    }
  }, [isAuthenticated, currentUser, stories, deepLinkNonce]);

  // Lien profond de PROFIL : `/u/<id>` ouvre le profil du membre.
  const profileLinkConsumedRef = React.useRef(false);
  useEffect(() => {
    if (profileLinkConsumedRef.current) return;
    if (!isAuthenticated || !currentUser || !handleViewUserProfile) return;
    const profileId = parseProfileId(window.location.href);
    if (!profileId) return;
    profileLinkConsumedRef.current = true;
    handleViewUserProfile(profileId);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('profil');
      if (/^\/u\//.test(url.pathname)) url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    } catch { /* history indisponible */ }
  }, [isAuthenticated, currentUser, deepLinkNonce]);

  // Lien profond d'invitation a un GROUPE : `?joingroup=<code>` -> rejoint (ou
  // depose une demande si l'approbation manuelle est active).
  const joinGroupConsumedRef = React.useRef(false);
  useEffect(() => {
    if (joinGroupConsumedRef.current) return;
    if (!isAuthenticated || !currentUser) return;
    const code = parseGroupCode(window.location.href);
    if (!code) return;
    joinGroupConsumedRef.current = true;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('joingroup');
      if (/^\/g\//.test(url.pathname)) url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    } catch { /* ignore */ }
    (async () => {
      try {
        const res = await fetch('/api/groups/join', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { alert(data.error || t('groups.invalidInvite')); return; }
        if (data.status === 'pending') {
          alert(t('groups.joinRequested'));
        } else if (data.group) {
          setGroups((prev) => (prev.some((g) => g.id === data.group.id) ? prev.map((g) => g.id === data.group.id ? { ...g, ...data.group } : g) : [data.group, ...prev]));
          setActiveTab('messages');
        }
      } catch {
        alert(t('groups.joinFailed'));
      }
    })();
  }, [isAuthenticated, currentUser, deepLinkNonce]);

  // App Links Android / liens ouverts a CHAUD : Capacitor emet `appUrlOpen` quand
  // l'app est ouverte via un lien `https://.../r/<id>` ou `.../g/<code>`. On
  // reecrit l'URL interne puis on re-declenche les effets de deep-link ci-dessus.
  useEffect(() => {
    let remove: (() => void) | undefined;
    (async () => {
      try {
        const { App: CapApp } = await import('@capacitor/app');
        const sub = await CapApp.addListener('appUrlOpen', (data: { url: string }) => {
          if (!parseRecitId(data.url) && !parseGroupCode(data.url) && !parseProfileId(data.url)) return;
          try {
            const u = new URL(data.url);
            window.history.replaceState({}, '', (u.pathname || '/') + (u.search || ''));
          } catch { /* ignore */ }
          deepLinkConsumedRef.current = false;
          joinGroupConsumedRef.current = false;
          profileLinkConsumedRef.current = false;
          setDeepLinkNonce((n) => n + 1);
        });
        remove = () => { try { sub.remove(); } catch { /* ignore */ } };
      } catch { /* plugin indisponible (web) */ }
    })();
    return () => { try { remove?.(); } catch { /* ignore */ } };
  }, []);

  return {  };
}
