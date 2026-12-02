import React, { useState } from 'react';
import type { ReadingGroup } from '../../../types';
import { useTranslation } from 'react-i18next';

interface UseClubCreationDeps {
  onCreateGroup: (payload: { name: string; description?: string; storyId?: string; memberIds?: string[]; }) => Promise<ReadingGroup | null>;
  setActiveGroupId: React.Dispatch<React.SetStateAction<string>>;
  setActiveTab: React.Dispatch<React.SetStateAction<"chats" | "groups">>;
  setIsNewGroupOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setMobileShowThread: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useClubCreation({ onCreateGroup, setActiveGroupId, setActiveTab, setIsNewGroupOpen, setMobileShowThread }: UseClubCreationDeps) {
  const { t } = useTranslation('messages');
  // New Group Form States
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupStoryId, setNewGroupStoryId] = useState('');
  const [groupSelectedMembers, setGroupSelectedMembers] = useState<string[]>([]);
  // Create new group handler (persisté côté serveur). Verrou anti double
  // soumission + en cas d'échec : message d'erreur ET champs conservés
  // (avant, un échec vidait silencieusement tout le formulaire).
  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || creatingGroup) return;

    setCreatingGroup(true);
    let group: ReadingGroup | null = null;
    try {
      group = await onCreateGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim(),
        storyId: newGroupStoryId || undefined,
        memberIds: groupSelectedMembers,
      });
    } catch (err: any) {
      console.error(err);
    } finally {
      setCreatingGroup(false);
    }

    if (group) {
      setActiveGroupId(group.id);
      setActiveTab('groups');
      setIsNewGroupOpen(false);
      setMobileShowThread(true);
      // reset fields — uniquement en cas de succès
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupStoryId('');
      setGroupSelectedMembers([]);
    } else {
      alert(t('newGroup.failed'));
    }
  };

  // Toggle member selection in Group Creator
  const toggleSelectGroupMember = (uid: string) => {
    setGroupSelectedMembers(prev => 
      prev.includes(uid) 
        ? prev.filter(x => x !== uid) 
        : [...prev, uid]
    );
  };
  return { newGroupName, setNewGroupName, creatingGroup, setCreatingGroup, newGroupDesc, setNewGroupDesc, newGroupStoryId, setNewGroupStoryId, groupSelectedMembers, setGroupSelectedMembers, handleCreateGroupSubmit, toggleSelectGroupMember };
}
