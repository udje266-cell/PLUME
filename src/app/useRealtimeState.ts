import { useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { CallManager, type CallStatus, type CallPeer } from '../utils/webrtcCall';
import { GroupCallManager } from '../utils/groupCall';
import { type RealtimeNotificationToast } from './notificationMapping';

export function useRealtimeState() {
  // Real-time notification toasts received through Socket.io
  const socketRef = useRef<Socket | null>(null);
  // Reflète isAuthenticated pour l'intercepteur 401 (évite la fausse alerte
  // « session expirée » pendant l'initialisation / hors session active).
  const isAuthenticatedRef = useRef<boolean>(false);

  // ----- Appels audio (WebRTC) -----
  const callManagerRef = useRef<CallManager | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callPeer, setCallPeer] = useState<CallPeer | null>(null);
  const [callRemoteStream, setCallRemoteStream] = useState<MediaStream | null>(null);

  // ----- Appels de GROUPE (mesh) -----
  const groupCallManagerRef = useRef<GroupCallManager | null>(null);
  const [groupCallId, setGroupCallId] = useState<string | null>(null);
  const [groupCallParticipants, setGroupCallParticipants] = useState<string[]>([]);
  const [groupCallInvite, setGroupCallInvite] = useState<{ groupId: string; from: string } | null>(null);

  // Présence en ligne (style WhatsApp) : IDs des utilisateurs réellement connectés.
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  // « En train d'écrire » : IDs des utilisateurs qui m'écrivent en ce moment.
  const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
  const typingTimeoutsRef = useRef<Record<string, any>>({});
  // « En train d'écrire » dans un GROUPE : groupId → nom de l'auteur.
  const [groupTyping, setGroupTyping] = useState<Record<string, string>>({});
  const groupTypingTimeoutsRef = useRef<Record<string, any>>({});
  // « Enregistre un audio… » : indicateurs distincts du « écrit… ».
  const [recordingUserIds, setRecordingUserIds] = useState<Set<string>>(new Set());
  const recordingTimeoutsRef = useRef<Record<string, any>>({});
  const [groupRecording, setGroupRecording] = useState<Record<string, string>>({});
  const groupRecordingTimeoutsRef = useRef<Record<string, any>>({});
  // Accuses de lecture de GROUPE : groupId → (userId → horodatage du dernier lu).
  const [groupReads, setGroupReads] = useState<Record<string, Record<string, string>>>({});
  // Passe à true une fois le token restauré (natif) → évite d'ouvrir le socket
  // temps réel sans authentification au démarrage de l'app.
  const [tokenRestored, setTokenRestored] = useState(false);
  const [realtimeToasts, setRealtimeToasts] = useState<RealtimeNotificationToast[]>([]);

  return { socketRef, isAuthenticatedRef, callManagerRef, callStatus, setCallStatus, callPeer, setCallPeer, callRemoteStream, setCallRemoteStream, groupCallManagerRef, groupCallId, setGroupCallId, groupCallParticipants, setGroupCallParticipants, groupCallInvite, setGroupCallInvite, onlineUserIds, setOnlineUserIds, typingUserIds, setTypingUserIds, typingTimeoutsRef, groupTyping, setGroupTyping, groupTypingTimeoutsRef, recordingUserIds, setRecordingUserIds, recordingTimeoutsRef, groupRecording, setGroupRecording, groupRecordingTimeoutsRef, groupReads, setGroupReads, tokenRestored, setTokenRestored, realtimeToasts, setRealtimeToasts };
}
