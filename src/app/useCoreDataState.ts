import React, { useState, useRef } from 'react';
import { User, Story, Comment, Conversation, ReadingGroup, GroupMessage } from '../types';
import { readBootCache } from '../utils/bootCache';

export function useCoreDataState() {
  // Database collection states populated strictly from Express backend APIs
  // Démarrage instantané : dernières listes connues (cache local), remplacées
  // silencieusement par la réponse du serveur (stale-while-revalidate).
  const [allUsers, setAllUsers] = useState<User[]>(() => readBootCache<User[]>('users') || []);
  // Ref lue par les gestionnaires socket (identite d'un appelant entrant).
  const allUsersRef = useRef<User[]>([]);
  allUsersRef.current = allUsers;
  const [stories, setStories] = useState<Story[]>(() => readBootCache<Story[]>('stories') || []);
  // Vrai dès qu'une liste de récits est connue (cache ou serveur) : sinon
  // l'accueil affiche des squelettes, jamais un faux « aucune histoire ».
  const [storiesKnown, setStoriesKnown] = useState<boolean>(() => readBootCache<Story[]>('stories') !== null);
  const storiesRef = useRef<Story[]>(stories);
  storiesRef.current = stories;
  const [comments, setComments] = useState<Comment[]>(() => readBootCache<Comment[]>('comments') || []);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string>('');
  // Messages plus anciens disponibles cote serveur, par conversation / groupe.
  const [convHasMore, setConvHasMore] = useState<Record<string, boolean>>({});
  const [groupHasMore, setGroupHasMore] = useState<Record<string, boolean>>({});
  const visibleConversationIdRef = React.useRef('');
  const handleVisibleConversationChange = React.useCallback((id: string | null) => { visibleConversationIdRef.current = id || ''; }, []);
  const [serverFriendIds, setServerFriendIds] = useState<string[]>([]);

  const [groups, setGroups] = useState<ReadingGroup[]>(() => {
    try {
      const saved = localStorage.getItem('plume_reading_groups');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    // Plus de groupes de démonstration : liste vide hors connexion.
    return [];
  });

  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>(() => {
    try {
      const saved = localStorage.getItem('plume_group_messages');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    // Plus de messages de démonstration : liste vide hors connexion.
    return [];
  });

  return { allUsers, setAllUsers, allUsersRef, stories, setStories, storiesKnown, setStoriesKnown, storiesRef, comments, setComments, conversations, setConversations, activeConversationId, setActiveConversationId, convHasMore, setConvHasMore, groupHasMore, setGroupHasMore, visibleConversationIdRef, handleVisibleConversationChange, serverFriendIds, setServerFriendIds, groups, setGroups, groupMessages, setGroupMessages };
}
