import React, { useState, useEffect, useRef } from 'react';
import { uploadVoiceToCloudinary } from '../../../utils/uploadImage';
import { useTranslation } from 'react-i18next';

interface UseVoiceRecorderDeps {
  composingThreadRef: React.RefObject<string>;
  composingThread: string;
  activeGroupId: string;
  activeConversationId: string;
  emitRecording: (isRec: boolean) => void;
  composerLocked: boolean;
  onSendGroupMessage: (groupId: string, content: string, replyToId?: string | null, isAnnouncement?: boolean) => Promise<boolean>;
  onSendMessage: (conversationId: string, content: string, replyToId?: string | null) => Promise<boolean>;
}

export function useVoiceRecorder({ composingThreadRef, composingThread, activeGroupId, activeConversationId, emitRecording, composerLocked, onSendGroupMessage, onSendMessage }: UseVoiceRecorderDeps) {
  const { t } = useTranslation('messages');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const recordingTimerRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  // Fil cible figé AU DÉBUT de l'enregistrement (une note commencée dans A part dans A).
  const voiceTargetRef = useRef<{ groupId: string | null; conversationId: string | null } | null>(null);
  // Voice Note recording dynamic timer
  useEffect(() => {
    if (isRecording) {
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [isRecording]);
  const startVoiceRecording = async () => {
    if (isRecording || uploadingVoice) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      alert(t('voice.notSupported'));
      return;
    }
    const threadAtStart = composingThreadRef.current;
    const voiceTarget = { groupId: activeGroupId || null, conversationId: activeConversationId || null };
    try {
      // Réducteur de bruit parasite intégré (suppression de bruit + écho + gain auto).
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } as MediaTrackConstraints,
      });
      // Fil changé (ou écran quitté) pendant la demande d'autorisation : on libère le micro.
      if (composingThreadRef.current !== threadAtStart || !voiceMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      audioStreamRef.current = stream;
      voiceTargetRef.current = voiceTarget;
      const chunks: Blob[] = [];
      audioChunksRef.current = chunks;
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm'
        : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mediaRecorderRef.current = rec;
      rec.start();
      setIsRecording(true);
      emitRecording(true);
    } catch {
      alert(t('voice.micDenied'));
    }
  };

  const stopStream = () => {
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
  };

  // Annule l'enregistrement (pas d'envoi).
  const handleDiscardVoiceNote = () => {
    const rec = mediaRecorderRef.current;
    if (rec) rec.onstop = null;
    try { rec?.stop(); } catch { /* ignore */ }
    mediaRecorderRef.current = null;
    voiceTargetRef.current = null;
    audioChunksRef.current = [];
    stopStream();
    setIsRecording(false);
    setRecordingSeconds(0);
    emitRecording(false);
  };

  // Finalise : stoppe, téléverse, et envoie l'URL (privé OU groupe).
  const handleSendVoiceNote = () => {
    emitRecording(false);
    const rec = mediaRecorderRef.current;
    if (!rec) { setIsRecording(false); stopStream(); return; }
    const voiceTarget = voiceTargetRef.current;
    const chunks = audioChunksRef.current;
    const stream = audioStreamRef.current;
    // On détache l'enregistreur : un changement de fil n'annule plus cet envoi.
    mediaRecorderRef.current = null;
    voiceTargetRef.current = null;
    const finalSecs = recordingSeconds || 1;
    const mins = Math.floor(finalSecs / 60);
    const secs = finalSecs % 60;
    const durationStr = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

    rec.onstop = async () => {
      stream?.getTracks().forEach((track) => track.stop());
      if (audioStreamRef.current === stream) audioStreamRef.current = null;
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (!blob.size || !voiceTarget) { setIsRecording(false); return; }
      // Composer verrouillé (blocage…) : on n'upload PAS le fichier — avant,
      // la note partait sur Cloudinary avant que le serveur rejette l'envoi.
      if (composerLocked) { setIsRecording(false); return; }
      setUploadingVoice(true);
      try {
        const url = await uploadVoiceToCloudinary(blob);
        // Format rétro-compatible : « [🎙️ Note Vocale - mm:ss|URL] ».
        const voiceTag = `[🎙️ Note Vocale - ${durationStr}|${url}]`;
        const ok = voiceTarget.groupId ? await onSendGroupMessage(voiceTarget.groupId, voiceTag)
          : voiceTarget.conversationId ? await onSendMessage(voiceTarget.conversationId, voiceTag) : true;
        if (!ok) alert(t('errors.sendFailed'));
      } catch (e: any) {
        alert(e?.message || t('voice.uploadFailed'));
      } finally {
        setUploadingVoice(false);
      }
    };
    try { rec.stop(); } catch { stream?.getTracks().forEach((track) => track.stop()); }
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  // Changement de fil ou démontage : on abandonne l'enregistrement en cours et
  // on libère TOUJOURS le micro.
  const discardVoiceRef = useRef(handleDiscardVoiceNote);
  discardVoiceRef.current = handleDiscardVoiceNote;
  const voiceMountedRef = useRef(true);
  useEffect(() => {
    if (mediaRecorderRef.current || audioStreamRef.current) discardVoiceRef.current();
  }, [composingThread]);
  useEffect(() => {
    voiceMountedRef.current = true;
    return () => {
      voiceMountedRef.current = false;
      const rec = mediaRecorderRef.current;
      if (rec) { rec.onstop = null; try { rec.stop(); } catch { /* ignore */ } }
      mediaRecorderRef.current = null;
      audioStreamRef.current?.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    };
  }, []);

  // Custom formatted dynamic timing helper for recorder
  const formatRecordTime = (secondsCount: number) => {
    const mins = Math.floor(secondsCount / 60);
    const secs = secondsCount % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };
  return { isRecording, setIsRecording, recordingSeconds, setRecordingSeconds, uploadingVoice, setUploadingVoice, recordingTimerRef, mediaRecorderRef, audioChunksRef, audioStreamRef, voiceTargetRef, startVoiceRecording, stopStream, handleDiscardVoiceNote, handleSendVoiceNote, discardVoiceRef, voiceMountedRef, formatRecordTime };
}
