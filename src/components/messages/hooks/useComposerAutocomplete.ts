import React from 'react';
import type { User, ReadingGroup, Story } from '../../../types';

interface UseComposerAutocompleteDeps {
  activeGroupId: string;
  activeGroup: ReadingGroup;
  messageInputRef: React.RefObject<HTMLTextAreaElement>;
  allUsers: User[];
  currentUser: User;
  stories: Story[];
  messageText: string;
  setMessageText: React.Dispatch<React.SetStateAction<string>>;
  setMentionActive: React.Dispatch<React.SetStateAction<boolean>>;
  setMentionSuggestions: React.Dispatch<React.SetStateAction<User[]>>;
  setStoryTagActive: React.Dispatch<React.SetStateAction<boolean>>;
  setStorySuggestions: React.Dispatch<React.SetStateAction<Story[]>>;
}

export function useComposerAutocomplete({ activeGroupId, activeGroup, messageInputRef, allUsers, currentUser, stories, messageText, setMessageText, setMentionActive, setMentionSuggestions, setStoryTagActive, setStorySuggestions }: UseComposerAutocompleteDeps) {
  // Autocomplétion des MENTIONS @ (groupes) : on détecte un jeton « @partiel »
  // juste avant le curseur et on propose les membres correspondants.
  const detectMention = (value: string) => {
    if (!activeGroupId) { setMentionActive(false); return; }
    const el = messageInputRef.current;
    const pos = el ? (el.selectionStart ?? value.length) : value.length;
    const before = value.slice(0, pos);
    const m = before.match(/(?:^|\s)@([\p{L}0-9_]*)$/u);
    if (!m) { setMentionActive(false); return; }
    const q = m[1].toLowerCase();
    const memberIds = activeGroup?.members || [];
    const sugg = (allUsers || [])
      .filter((u) => memberIds.includes(u.id) && u.id !== currentUser.id && u.username.toLowerCase().includes(q))
      .slice(0, 6);
    setMentionSuggestions(sugg);
    setMentionActive(sugg.length > 0);
  };

  const applyMention = (username: string) => {
    const el = messageInputRef.current;
    const value = messageText;
    const pos = el ? (el.selectionStart ?? value.length) : value.length;
    const before = value.slice(0, pos).replace(/(?:^|\s)@([\p{L}0-9_]*)$/u, (full) => {
      const lead = /^\s/.test(full) ? full[0] : '';
      return `${lead}@${username} `;
    });
    const after = value.slice(pos);
    const newVal = before + after;
    setMessageText(newVal);
    setMentionActive(false);
    setTimeout(() => { el?.focus(); const np = before.length; el?.setSelectionRange(np, np); }, 0);
  };

  // Autocomplétion des ŒUVRES (#) dans les groupes : on détecte « #requête »
  // avant le curseur et on propose les récits publiés dont le titre correspond.
  const detectStoryTag = (value: string) => {
    if (!activeGroupId) { setStoryTagActive(false); return; }
    const el = messageInputRef.current;
    const pos = el ? (el.selectionStart ?? value.length) : value.length;
    const before = value.slice(0, pos);
    // #requête : lettres/chiffres/espaces après un # (pas déjà refermé par «»).
    const m = before.match(/(?:^|\s)#([\p{L}0-9][\p{L}0-9 '’-]{0,60})$/u);
    if (!m) { setStoryTagActive(false); return; }
    const q = m[1].trim().toLowerCase();
    if (q.length < 1) { setStoryTagActive(false); return; }
    const sugg = (stories || [])
      .filter((s) => (s.status === 'Publié') && s.title && s.title.toLowerCase().includes(q))
      .slice(0, 6);
    setStorySuggestions(sugg);
    setStoryTagActive(sugg.length > 0);
  };

  const applyStoryTag = (story: Story) => {
    const el = messageInputRef.current;
    const value = messageText;
    const pos = el ? (el.selectionStart ?? value.length) : value.length;
    // Titre encadré de «…» : jeton non ambigu, lisible, rendu en chip cliquable.
    const before = value.slice(0, pos).replace(/(?:^|\s)#([\p{L}0-9][\p{L}0-9 '’-]{0,60})$/u, (full) => {
      const lead = /^\s/.test(full) ? full[0] : '';
      return `${lead}#«${story.title}» `;
    });
    const after = value.slice(pos);
    const newVal = before + after;
    setMessageText(newVal);
    setStoryTagActive(false);
    setTimeout(() => { el?.focus(); const np = before.length; el?.setSelectionRange(np, np); }, 0);
  };
  return { detectMention, applyMention, detectStoryTag, applyStoryTag };
}
