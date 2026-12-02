import React, { useState, useEffect, useRef } from 'react';
import type { User } from '../../../types';
import { uploadImageToCloudinary } from '../../../utils/uploadImage';
import { useTranslation } from 'react-i18next';

interface UseChatBackgroundDeps {
  activeGroupId: string;
  activeConversationId: string;
  currentUser: User;
  threadKey: string;
}

export function useChatBackground({ activeGroupId, activeConversationId, currentUser, threadKey }: UseChatBackgroundDeps) {
  const { t } = useTranslation('messages');
  // Arrière-plan des discussions : 5 fonds prédéfinis (thème PLUME) + image perso.
  const CHAT_BG_PRESETS: { id: string; label: string; css: string }[] = [
    { id: 'plume', label: t('bg.violet'), css: 'linear-gradient(160deg,#F2EADC,#e9d5ff)' },
    { id: 'parchemin', label: t('bg.parchment'), css: 'linear-gradient(160deg,#faf6ee,#efe2c9)' },
    { id: 'nuit', label: t('bg.night'), css: 'radial-gradient(circle at 30% 20%,#3b2f63,#15131f 70%)' },
    { id: 'emeraude', label: t('bg.emerald'), css: 'linear-gradient(160deg,#ecfdf5,#bbf7d0)' },
    { id: 'aube', label: t('bg.dawn'), css: 'linear-gradient(160deg,#fff1f2,#fbcfe8)' },
  ];
  // Fond de discussion PERSONNALISE PAR CONVERSATION : chaque fil (prive ou
  // groupe) garde son propre theme, stocke sous une cle dediee.
  const [chatBg, setChatBg] = useState<string>('');
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const bgFileRef = useRef<HTMLInputElement>(null);
  const currentThreadBgKey = (): string => {
    const tk = activeGroupId ? `g:${activeGroupId}` : (activeConversationId ? `c:${activeConversationId}` : '');
    return tk ? `plume_chat_bg_${currentUser.id}_${tk}` : '';
  };
  const applyChatBg = (val: string) => {
    setChatBg(val);
    const key = currentThreadBgKey();
    if (key) {
      try { val ? localStorage.setItem(key, val) : localStorage.removeItem(key); } catch { /* ignore */ }
    }
    setShowBgPicker(false);
  };
  const handleBgUpload = async (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    setUploadingBg(true);
    try { applyChatBg(await uploadImageToCloudinary(file)); }
    catch (e: any) { alert(e?.message || t('bg.uploadFailed')); }
    finally { setUploadingBg(false); if (bgFileRef.current) bgFileRef.current.value = ''; }
  };
  const chatBgStyle: React.CSSProperties = !chatBg ? {}
    : chatBg.startsWith('http') ? { backgroundImage: `url(${chatBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : (() => { const p = CHAT_BG_PRESETS.find((x) => x.id === chatBg); return p ? { background: p.css } : {}; })();
  // Charger le fond propre a la conversation active (ou groupe) a chaque
  // changement de fil : un theme par discussion.
  useEffect(() => {
    const key = currentThreadBgKey();
    try { setChatBg(key ? (localStorage.getItem(key) || '') : ''); } catch { setChatBg(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey]);
  return { CHAT_BG_PRESETS, chatBg, setChatBg, showBgPicker, setShowBgPicker, uploadingBg, setUploadingBg, bgFileRef, currentThreadBgKey, applyChatBg, handleBgUpload, chatBgStyle };
}
