import type { TFunction } from 'i18next';
import React, { useEffect } from 'react';
import { startRingtone, stopRingtone } from '../utils/ringtone';
import { type User, type ReadingGroup } from '../types';
import { type CallManager, type CallStatus, type CallPeer } from '../utils/webrtcCall';
import { type GroupCallManager } from '../utils/groupCall';

export interface UseCallControlsDeps {
  callManagerRef: React.RefObject<CallManager | null>;
  currentUser: User | null;
  t: TFunction<"app", undefined>;
  callStatus: CallStatus;
  setCallPeer: React.Dispatch<React.SetStateAction<CallPeer | null>>;
  groupCallManagerRef: React.RefObject<GroupCallManager | null>;
  groupCallInvite: { groupId: string; from: string } | null;
  groups: ReadingGroup[];
  setGroupCallInvite: React.Dispatch<React.SetStateAction<{ groupId: string; from: string } | null>>;
  setGroupCallId: React.Dispatch<React.SetStateAction<string | null>>;
  setGroupCallParticipants: React.Dispatch<React.SetStateAction<string[]>>;
}

export function useCallControls({ callManagerRef, currentUser, t, callStatus, setCallPeer, groupCallManagerRef, groupCallInvite, groups, setGroupCallInvite, setGroupCallId, setGroupCallParticipants }: UseCallControlsDeps) {
  // Démarre un appel audio sortant vers un utilisateur.
  const handleStartCall = React.useCallback((peer: { id: string; username?: string; avatar?: string }) => {
    if (!callManagerRef.current || !currentUser) { alert(t('errors.callUnavailable')); return; }
    if (callStatus !== 'idle') return;
    setCallPeer({ id: peer.id, name: peer.username, avatar: peer.avatar });
    callManagerRef.current.startCall(
      { id: peer.id, name: peer.username, avatar: peer.avatar },
      { id: currentUser.id, name: currentUser.username, avatar: currentUser.avatar },
    );
  }, [callStatus, currentUser]);

  // Appels de groupe : démarrer / rejoindre / quitter.
  const handleStartGroupCall = (groupId: string, memberIds: string[]) => {
    if (!groupCallManagerRef.current) { alert(t('errors.groupCallUnavailable')); return; }
    groupCallManagerRef.current.join(groupId, memberIds);
  };
  const acceptGroupCall = () => {
    if (!groupCallInvite || !groupCallManagerRef.current) return;
    const group = groups.find((g) => g.id === groupCallInvite.groupId);
    groupCallManagerRef.current.join(groupCallInvite.groupId, group?.members || []);
    setGroupCallInvite(null);
  };
  const leaveGroupCall = () => {
    groupCallManagerRef.current?.leave();
    setGroupCallId(null);
    setGroupCallParticipants([]);
  };

  // Sonnerie + vibration tant qu'un appel ENTRANT n'est pas pris/refusé (1:1 ou
  // groupe). S'arrête dès que l'appel est accepté, refusé ou terminé.
  useEffect(() => {
    const incoming = callStatus === 'incoming' || !!groupCallInvite;
    if (incoming) startRingtone();
    else stopRingtone();
    return () => stopRingtone();
  }, [callStatus, groupCallInvite]);

  return { handleStartCall, handleStartGroupCall, acceptGroupCall, leaveGroupCall };
}
