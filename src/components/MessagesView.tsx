import MessagesInbox from './MessagesInbox';
import ConversationMenu from './ConversationMenu';
import { CHAT_DOCUMENT_TYPES, CHAT_FILE_LIMIT, encodeChatShare, type ChatShare } from '../utils/chatContent';
import { conversationsNeedingOlderPreview } from '../utils/inbox';
import { useTranslation } from 'react-i18next';
import { isPlumeSystemUser } from '../utils/systemAccount';
import { formatNumber } from '../i18n/format';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Feather, Lock } from 'lucide-react';
import { Message, User, ReadingGroup, GroupMessage, Story, Conversation } from '../types';
import { authHeaders } from '../utils/auth';
import { uploadImageToCloudinary, uploadChatDocument } from '../utils/uploadImage';
import { getCustomStickers, encodeSticker } from '../utils/stickers';
import GroupSettingsView from './GroupSettingsView';
import { type InlineOpts } from './messages/messageText';
import { savedThreadScroll } from './messages/threadScroll';
import VideoStickerModal from './messages/VideoStickerModal';
import StickerCropModal from './messages/StickerCropModal';
import ChatBackgroundModal from './messages/ChatBackgroundModal';
import MessageActionsSheet from './messages/MessageActionsSheet';
import CreateClubModal from './messages/CreateClubModal';
import NewChatModal from './messages/NewChatModal';
import BookPickerModal from './messages/BookPickerModal';
import InfoPane from './messages/InfoPane';
import ComposerForm from './messages/ComposerForm';
import ComposerSuggestions from './messages/ComposerSuggestions';
import ComposerContextBars from './messages/ComposerContextBars';
import StickerPanel from './messages/StickerPanel';
import EmojiPanel from './messages/EmojiPanel';
import MessageRequestBanner from './messages/MessageRequestBanner';
import AttachmentsBar from './messages/AttachmentsBar';
import ThreadActivityIndicator from './messages/ThreadActivityIndicator';
import ThreadMessageList from './messages/ThreadMessageList';
import ClubBanners from './messages/ClubBanners';
import ThreadHeader from './messages/ThreadHeader';
import DiscoverClubsModal from './messages/DiscoverClubsModal';
import PollComposerModal from './messages/PollComposerModal';
import { useStickerStudio } from './messages/hooks/useStickerStudio';
import { useVoiceRecorder } from './messages/hooks/useVoiceRecorder';
import { useThreadScroll } from './messages/hooks/useThreadScroll';
import { useChatBackground } from './messages/hooks/useChatBackground';
import { useGroupThread } from './messages/hooks/useGroupThread';
import { useThreadNavigation } from './messages/hooks/useThreadNavigation';
import { useComposerAutocomplete } from './messages/hooks/useComposerAutocomplete';
import { useDiscoverClubs } from './messages/hooks/useDiscoverClubs';
import { useMessagingLayout } from './messages/hooks/useMessagingLayout';
import { useMessageActions } from './messages/hooks/useMessageActions';
import { useClubBannersCollapsed } from './messages/hooks/useClubBannersCollapsed';
import { useClubCreation } from './messages/hooks/useClubCreation';
import { useGroupModeration } from './messages/hooks/useGroupModeration';

interface MessagesViewProps {
  currentUser: User;
  allUsers: User[];
  friendIds?: string[];
  conversations: Conversation[];
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  // Pagination de l'historique (messages plus anciens).
  convHasMore?: Record<string, boolean>;
  groupHasMore?: Record<string, boolean>;
  onLoadOlderConversation?: (conversationId: string) => Promise<void>;
  onLoadOlderGroup?: (groupId: string) => Promise<void>;
  onSendMessage: (conversationId: string, content: string, replyToId?: string | null) => Promise<boolean>;
  onStartCall: (peer: { id: string; username?: string; avatar?: string }) => void;
  onlineUserIds: Set<string>;
  typingUserIds?: Set<string>;
  recordingUserIds?: Set<string>;
  groupRecording?: Record<string, string>;
  onTyping?: (receiverId: string, isTyping: boolean) => void;
  onVoiceRecording?: (receiverId: string, isRecording: boolean) => void;
  onGroupVoiceRecording?: (groupId: string, memberIds: string[], isRecording: boolean) => void;
  onViewProfile?: (userId: string) => void;
  onSyncStickers?: (stickers: string[]) => void;
  onEditMessage?: (messageId: string, content: string) => void | Promise<boolean>;
  onDeleteMessageForEveryone?: (messageId: string) => void;
  onDeleteConversation: (conversationId: string) => Promise<boolean>;
  onBlockUser?: (id: string, block: boolean) => Promise<boolean>;
  onRespondToMessageRequest?: (conversationId: string, accept: boolean) => void;
  onStartConversation: (participantIds: string[]) => Promise<Conversation>;
  activeConversationId: string;
  setActiveConversationId: (id: string) => void;
  groups: ReadingGroup[];
  setGroups: React.Dispatch<React.SetStateAction<ReadingGroup[]>>;
  groupMessages: GroupMessage[];
  setGroupMessages: React.Dispatch<React.SetStateAction<GroupMessage[]>>;
  onCreateGroup: (payload: { name: string; description?: string; storyId?: string; memberIds?: string[] }) => Promise<ReadingGroup | null>;
  onSendGroupMessage: (groupId: string, content: string, replyToId?: string | null, isAnnouncement?: boolean) => Promise<boolean>;
  onEditGroupMessage?: (messageId: string, content: string) => void | Promise<boolean>;
  onDeleteGroupMessageForEveryone?: (messageId: string) => void;
  groupReads?: Record<string, Record<string, string>>;
  onMarkGroupRead?: (groupId: string) => void;
  onChatFullscreen?: (open: boolean) => void;
  onVisibleConversationChange?: (id: string | null) => void;
  onUpdateGroup?: (groupId: string, data: { name?: string; description?: string; avatar?: string }) => void;
  onAddGroupMembers?: (groupId: string, memberIds: string[]) => void;
  onRemoveGroupMember?: (groupId: string, userId: string) => void;
  groupTyping?: Record<string, string>;
  onGroupTyping?: (groupId: string, memberIds: string[], isTyping: boolean) => void;
  onStartGroupCall?: (groupId: string, memberIds: string[]) => void;
  stories: Story[];
  onSelectStory: (story: Story) => void;
}

export default function MessagesView({
  currentUser,
  allUsers,
  friendIds,
  conversations,
  setConversations,
  convHasMore,
  groupHasMore,
  onLoadOlderConversation,
  onLoadOlderGroup,
  onSendMessage,
  onStartCall,
  onlineUserIds,
  typingUserIds,
  recordingUserIds,
  groupRecording,
  onTyping,
  onVoiceRecording,
  onGroupVoiceRecording,
  onViewProfile,
  onSyncStickers,
  onEditMessage,
  onDeleteMessageForEveryone,
  onDeleteConversation,
  onBlockUser,
  onRespondToMessageRequest,
  onStartConversation,
  activeConversationId,
  setActiveConversationId,
  groups,
  setGroups,
  groupMessages,
  setGroupMessages,
  onCreateGroup,
  onSendGroupMessage,
  onEditGroupMessage,
  onDeleteGroupMessageForEveryone,
  groupReads,
  onMarkGroupRead,
  onChatFullscreen,
  onVisibleConversationChange,
  onUpdateGroup,
  onAddGroupMembers,
  onRemoveGroupMember,
  groupTyping,
  onGroupTyping,
  onStartGroupCall,
  stories,
  onSelectStory
}: MessagesViewProps) {
  const { t } = useTranslation('messages');
  
  // Left panel navigation tabs
  const [activeTab, setActiveTab] = useState<'chats' | 'groups'>('chats');

  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [showBookPicker, setShowBookPicker] = useState(false);
  const [bookSearch, setBookSearch] = useState('');
  const [pendingShare, setPendingShare] = useState<ChatShare | null>(null);
  const [attachmentProgress, setAttachmentProgress] = useState<number | null>(null);
  const [threadError, setThreadError] = useState('');
  const [showConversationMenu, setShowConversationMenu] = useState(false);
  const [reactionBusy, setReactionBusy] = useState(false);
  const photoFileRef = useRef<HTMLInputElement>(null), documentFileRef = useRef<HTMLInputElement>(null);

  // Mode « spoiler » (clubs et messages privés) : le prochain message envoyé sera
  // masqué derrière une pastille « Spoil · Afficher » (façon Discord).
  const [spoilerMode, setSpoilerMode] = useState(false);
  // Brouillon de SONDAGE (groupes) : question + options.
  const [pollDraft, setPollDraft] = useState<{ q: string; options: string[] } | null>(null);
  const submitPoll = () => {
    if (!activeGroupId || !pollDraft) return;
    const q = pollDraft.q.trim();
    const o = pollDraft.options.map((x) => x.trim()).filter(Boolean);
    if (!q || o.length < 2) { alert(t('poll.needsOptions')); return; }
    const groupId = activeGroupId;
    void onSendGroupMessage(groupId, `[poll]${JSON.stringify({ q: q.slice(0, 200), o: o.slice(0, 6).map((x) => x.slice(0, 80)) })}`)
      .then((ok) => { if (ok) setPollDraft(null); else alert(t('errors.sendFailed')); })
      .catch(() => alert(t('errors.sendFailed')));
  };
  // Autocomplétion des mentions @ (groupes).
  const [mentionActive, setMentionActive] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState<User[]>([]);
  // Autocomplétion des ŒUVRES (#) — groupes uniquement.
  const [storyTagActive, setStoryTagActive] = useState(false);
  const [storySuggestions, setStorySuggestions] = useState<Story[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [customStickers, setCustomStickers] = useState<string[]>(() => getCustomStickers());

  const { uploadingSticker, setUploadingSticker, stickerFileRef, stickerCropSrc, setStickerCropSrc, stickerCrop, setStickerCrop, stickerZoom, setStickerZoom, stickerCroppedPixels, setStickerCroppedPixels, videoStickerFileRef, videoStickerFile, setVideoStickerFile, videoStickerSrc, setVideoStickerSrc, videoStickerPoster, setVideoStickerPoster, videoStickerDims, setVideoStickerDims, videoStickerCrop, setVideoStickerCrop, videoStickerZoom, setVideoStickerZoom, videoStickerCroppedPixels, setVideoStickerCroppedPixels, videoStickerDuration, setVideoStickerDuration, videoTrimStart, setVideoTrimStart, videoTrimEnd, setVideoTrimEnd, processingVideoSticker, setProcessingVideoSticker, trimPreviewRef, handleCreateSticker, confirmStickerCrop, MAX_STICKER_CLIP, handleCreateVideoSticker, cancelVideoSticker, confirmVideoSticker } = useStickerStudio({ onSyncStickers, setCustomStickers });
  const [mobileShowThread, setMobileShowThread] = useState(false);
  // Réglages de groupe (façon WhatsApp) — gérés par GroupSettingsView.
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  // Volet « infos » (profil du contact / membres du groupe) — DESKTOP xl only.
  const [infoPaneOpen, setInfoPaneOpen] = useState(false);

  // Envoi d'un sticker (emoji de base ou URL d'image personnalisée).
  // Même verrou que le champ texte : composer bloqué = pas d'envoi (le panneau
  // pouvait rester ouvert après un blocage / une perte du droit de poster).
  const sendSticker = (value: string) => {
    if (composerLocked) { setShowStickers(false); return; }
    const content = encodeSticker(value);
    const sending = activeGroupId
      ? onSendGroupMessage(activeGroupId, content)
      : activeConversationId ? onSendMessage(activeConversationId, content) : null;
    sending?.then((ok) => { if (!ok) setThreadError(t('errors.sendFailed')); }).catch(() => setThreadError(t('errors.sendFailed')));
    setShowStickers(false);
  };


  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { CLUB_BANNERS_KEY, clubBannersCollapsed, setClubBannersCollapsed, toggleClubBanners } = useClubBannersCollapsed();
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastMsgCountRef = useRef(0);
  const lastThreadKeyRef = useRef<string | null>(null);
  const pinningActiveRef = useRef(false);

  const { replyTo, setReplyTo, editingMsg, setEditingMsg, actionMsg, setActionMsg, deletedMsgsKey, deletedForMe, setDeletedForMe, deleteForMe, longPressRef, startLongPress, cancelLongPress, canEdit, canDeleteForEveryone, startReply, startEdit } = useMessageActions({ currentUser, messageInputRef, setMessageText, setSpoilerMode });
  // Ajuste la hauteur du champ message (retour à la ligne automatique, jusqu'à
  // ~5 lignes puis défilement) — comportement type WhatsApp.
  const autoSizeMessageInput = () => {
    const el = messageInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(46, Math.min(el.scrollHeight, 130)) + 'px';
  };
  useEffect(() => { autoSizeMessageInput(); }, [messageText]);

  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  // Apercu de la liste : si le dernier message charge a ete supprime « pour
  // moi », on charge la page precedente jusqu'a trouver un message visible.
  const previewRequestedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const id of conversationsNeedingOlderPreview(conversations, deletedForMe, convHasMore)) {
      const oldest = conversations.find(c => c.id === id)?.messages?.[0]?.id;
      const key = `${id}:${oldest}`;
      if (previewRequestedRef.current.has(key)) continue;
      previewRequestedRef.current.add(key);
      void onLoadOlderConversation?.(id);
    }
  }, [conversations, deletedForMe, convHasMore, onLoadOlderConversation]);
  const composingThread = activeGroupId ? `group:${activeGroupId}` : `dm:${activeConversationId}`;
  const composingThreadRef = useRef(composingThread); composingThreadRef.current = composingThread;
  useEffect(() => { setMessageText(''); setReplyTo(null); setEditingMsg(null); setPendingShare(null); setSpoilerMode(false); setThreadError(''); setShowAttachments(false); setAttachmentProgress(null); setShowConversationMenu(false); setShowBookPicker(false); setSendingMessage(false); }, [composingThread]);


  // Ouverture d'un GROUPE depuis l'exterieur (clic sur une notification de
  // message de groupe) : App emet `plume:open-group` ET pose une cle
  // sessionStorage. On consomme la cle au montage — l'evenement seul se
  // perdait si MessagesView n'etait pas encore monte au moment de l'emission.
  useEffect(() => {
    const openGroup = (gid: string) => {
      setActiveTab('groups');
      setActiveConversationId('');
      setActiveGroupId(gid);
      setMobileShowThread(true);
    };
    const onOpenGroup = (e: Event) => {
      const gid = (e as CustomEvent).detail?.groupId;
      if (!gid) return;
      try { sessionStorage.removeItem('plume_pending_group'); } catch { /* ignore */ }
      openGroup(gid);
    };
    window.addEventListener('plume:open-group', onOpenGroup);
    try {
      const pending = sessionStorage.getItem('plume_pending_group');
      if (pending) {
        sessionStorage.removeItem('plume_pending_group');
        openGroup(pending);
      }
    } catch { /* stockage indisponible */ }
    return () => window.removeEventListener('plume:open-group', onOpenGroup);
  }, []);

  const { isMobile, setIsMobile, mobileShowThread_signal, messagingCardRef } = useMessagingLayout({ mobileShowThread, onChatFullscreen });

  // Modals state
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isNewGroupOpen, setIsNewGroupOpen] = useState(false);
  const { discoverOpen, setDiscoverOpen, publicGroups, setPublicGroups, discoverBusy, setDiscoverBusy, joiningGroupId, setJoiningGroupId, discoverSearch, setDiscoverSearch, discoverError, setDiscoverError, openDiscover, filteredPublicGroups, joinPublicGroup } = useDiscoverClubs({ setActiveGroupId });

  const { newGroupName, setNewGroupName, creatingGroup, setCreatingGroup, newGroupDesc, setNewGroupDesc, newGroupStoryId, setNewGroupStoryId, groupSelectedMembers, setGroupSelectedMembers, handleCreateGroupSubmit, toggleSelectGroupMember } = useClubCreation({ onCreateGroup, setActiveGroupId, setActiveTab, setIsNewGroupOpen, setMobileShowThread });

  // Search filter for new connection modal
  const [authorSearch, setAuthorSearch] = useState('');

  // Note vocale : enregistrement RÉEL (MediaRecorder) → upload → envoi de l'URL.


  // Timers de la démo "auto-débat" : suivis pour pouvoir les annuler au
  // démontage (sinon setState sur composant démonté).
  const autoDebateTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    return () => {
      autoDebateTimersRef.current.forEach((id) => clearTimeout(id));
      autoDebateTimersRef.current = [];
    };
  }, []);

  const activeConv = conversations.find(c => c.id === activeConversationId);
  // L'interlocuteur provient UNIQUEMENT des participants de la conversation
  // active. On ne retombe PLUS sur un utilisateur au hasard (`allUsers[...]`) :
  // cela affichait « une conversation avec X au hasard » quand la conversation
  // ciblee n'etait pas (encore) chargee. Repli de type-safety : soi-meme.
  //
  // Si l'autre participant n'existe plus (compte supprime), on affiche un
  // « Compte supprimé » neutre au lieu de retomber sur SOI-MEME : c'etait la
  // cause du meme nom (le sien) repete sur plusieurs discussions.
  const resolvePartner = (conv?: Conversation | null): User => {
    const other = conv?.participants?.find(p => p.id !== currentUser.id);
    if (!other) {
      return {
        ...currentUser,
        id: `deleted_${conv?.id || 'none'}`,
        username: t('deletedAccount'),
        avatar: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#a1a1aa"/><circle cx="20" cy="15" r="7" fill="#fff"/><path d="M6 36c2-8 8-11 14-11s12 3 14 11" fill="#fff"/></svg>'),
        isVerified: false,
        bio: '',
      } as User;
    }
    if (other.username) return other;
    // Participant incomplet : on complete depuis l'annuaire.
    const known = allUsers.find(u => u.id === other.id);
    return known ? { ...known, ...other, username: known.username, avatar: other.avatar || known.avatar } : { ...other, username: t('user') };
  };
  const interlocutor = activeConv ? resolvePartner(activeConv) : currentUser;
  const partnerIsGhost = !!activeConv && interlocutor.id.startsWith('deleted_');
  const activeGroup = groups.find(g => g.id === activeGroupId);

  const { GROUP_EMOJIS, GROUP_RANK, myGroupRole, myGroupRank, isGroupModPlus, groupModApi, reactGroupMsg, pinGroupMsg, adminDeleteGroupMsg, isGroupAdminPlus } = useGroupModeration({ activeGroup, currentUser, setThreadError, setActionMsg });

  // Etat d'envoi : mode annonce (seuls les admins ecrivent) + blocage prive.
  const [announceNext, setAnnounceNext] = useState(false);
  const announceMode = !!activeGroupId && activeGroup?.messagePermission === 'admins';
  const canPostInGroup = !activeGroupId || !announceMode || isGroupAdminPlus;
  // Deux sens de blocage : moi -> lui (connu localement) et lui -> moi
  // (flag serveur `blockedByPartner`, mis a jour en direct via le socket
  // block_status). Le second verrouille avec un message NEUTRE.
  const iBlockedInterlocutor = !activeGroupId && !!interlocutor && (currentUser.blockedUsers || []).includes(interlocutor.id);
  const blockedByPartner = !activeGroupId && !!activeConv?.blockedByPartner;

  // Demande de message (facon TikTok). Deux points de vue :
  // - JE suis l'initiateur (requesterId === moi) et c'est PENDING : quota limite ;
  //   REJECTED : je ne peux plus ecrire.
  // - JE suis le destinataire d'une demande PENDING : banniere accepter/refuser.
  const reqStatus = !activeGroupId ? activeConv?.requestStatus : undefined;
  const iAmRequester = !activeGroupId && activeConv?.requesterId === currentUser.id;
  const requestPendingForMe = reqStatus === 'PENDING' && !activeGroupId && !!activeConv?.requesterId && !iAmRequester;
  const requestQuotaBlocked = iAmRequester && reqStatus === 'PENDING' && activeConv?.requestMessagesLeft === 0;
  const requestRejectedForMe = iAmRequester && reqStatus === 'REJECTED';

  // Messages de PLUME (compte systeme) : lecture seule.
  const systemConversation = !activeGroupId && isPlumeSystemUser(interlocutor?.id);

  const composerLocked = (!!activeGroupId && !canPostInGroup) || iBlockedInterlocutor || blockedByPartner
    || requestQuotaBlocked || requestRejectedForMe || systemConversation;
  const composerLockReason = systemConversation
    ? t('locked.system')
    : iBlockedInterlocutor
    ? t('locked.blocked')
    : blockedByPartner
      ? t('locked.cannotSend')
      : requestRejectedForMe
        ? t('locked.declined')
        : requestQuotaBlocked
          ? t('locked.quota')
          : t('locked.announce');

  // Indique « enregistre un audio… » à l'interlocuteur / au groupe.
  const emitRecording = (isRec: boolean) => {
    if (activeGroupId) onGroupVoiceRecording?.(activeGroupId, activeGroup?.members || [], isRec);
    else if (interlocutor) onVoiceRecording?.(interlocutor.id, isRec);
  };

  // « En train d'écrire » : on prévient l'interlocuteur quand on tape, et on
  // arrête après une courte pause. (Conversations privées uniquement.)
  const typingStopRef = useRef<any>(null);
  // Timers d'appui long et de fin de saisie annules au demontage.
  useEffect(() => () => { clearTimeout(typingStopRef.current); clearTimeout(longPressRef.current); }, []);
  const { detectMention, applyMention, detectStoryTag, applyStoryTag } = useComposerAutocomplete({ activeGroupId, activeGroup, messageInputRef, allUsers, currentUser, stories, messageText, setMessageText, setMentionActive, setMentionSuggestions, setStoryTagActive, setStorySuggestions });

  // @pseudo cliquable -> profil du membre. #«Titre» cliquable -> ouvrir le récit.
  const openMentionProfile = (username: string) => {
    const u = (allUsers || []).find((x) => x.username?.toLowerCase() === username.toLowerCase());
    if (u) onViewProfile?.(u.id);
  };
  const openStory = (story: Story) => {
    const container = scrollContainerRef.current;
    if (container) savedThreadScroll.set(threadKey, container.scrollTop);
    onSelectStory(story);
  };
  const openStoryByTitle = (title: string) => {
    const s = (stories || []).find((x) => x.title?.toLowerCase() === title.toLowerCase());
    if (s) openStory(s);
  };
  // Contexte de rendu passé au moteur (mentions/œuvres cliquables + ma mention).
  const groupRenderOpts: InlineOpts = { myUsername: currentUser.username, onMention: openMentionProfile, onStory: openStoryByTitle };

  // Badge « @ » façon WhatsApp : un groupe a-t-il un message NON LU qui me
  // mentionne ? On regarde les derniers messages non lus (des autres) du groupe.
  const meLowerForMention = (currentUser.username || '').toLowerCase();
  const groupMentionsMe = (groupId: string, unread: number): boolean => {
    if (!unread || unread <= 0 || !meLowerForMention) return false;
    const recent = (groupMessages || [])
      .filter((m) => m.groupId === groupId && m.senderId !== currentUser.id)
      .slice(-Math.min(unread, 20));
    return recent.some((m) => {
      const c = (m.content || '').toLowerCase();
      return c.includes(`@${meLowerForMention}`) || /@(tous|everyone|all)\b/.test(c);
    });
  };

  const handleTypingChange = (value: string) => {
    setMessageText(value);
    detectMention(value);
    detectStoryTag(value);
    if (activeGroupId) {
      const members = activeGroup?.members || [];
      onGroupTyping?.(activeGroupId, members, true);
      clearTimeout(typingStopRef.current);
      typingStopRef.current = setTimeout(() => onGroupTyping?.(activeGroupId, members, false), 1500);
      return;
    }
    if (!activeConversationId || !interlocutor || interlocutor.id === currentUser.id) return;
    onTyping?.(interlocutor.id, true);
    clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => onTyping?.(interlocutor.id, false), 1500);
  };
  const uploadAttachment = async (file: File | null, kind: 'photo' | 'file') => {
    if (!file || composerLocked || attachmentProgress !== null) return;
    const target = composingThreadRef.current;
    setShowAttachments(false); setThreadError('');
    try {
      if (!file.size || file.size > CHAT_FILE_LIMIT) throw new Error(t('attach.sizeLimit'));
      if (file.name.length > 180) throw new Error(t('attach.nameTooLong'));
      if (kind === 'photo' && !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'].includes(file.type)) throw new Error(t('attach.photoType'));
      if (kind === 'file' && !CHAT_DOCUMENT_TYPES.test(file.name)) throw new Error(t('attach.fileType'));
      setAttachmentProgress(0);
      const progress = (value: number) => { if (composingThreadRef.current === target) setAttachmentProgress(value); };
      const url = kind === 'photo' ? await uploadImageToCloudinary(file, progress) : await uploadChatDocument(file, progress);
      if (composingThreadRef.current === target) setPendingShare({ kind, url, name: file.name, size: file.size });
    } catch (error: any) { if (composingThreadRef.current === target) setThreadError(error?.message || t('attach.uploadFailed')); }
    finally { if (composingThreadRef.current === target) setAttachmentProgress(null); }
  };
  const reactDirectMessage = async (message: Message, emoji: string) => {
    if (reactionBusy || message.deletedForEveryone || message.id.startsWith('msg_temp_')) return;
    setReactionBusy(true); setThreadError('');
    try {
      const mine = message.reactions?.find(reaction => reaction.emoji === emoji)?.userIds?.includes(currentUser.id);
      const response = await fetch(`/api/messages/${message.id}/reactions`, { method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ emoji, active: !mine }) });
      if (!response.ok) throw new Error();
      const saved = await response.json();
      setConversations(previous => previous.map(conversation => conversation.id === saved.conversationId ? { ...conversation, messages: conversation.messages.map(existing => existing.id === saved.id ? { ...existing, ...saved } : existing) } : conversation));
      setActionMsg(null);
    } catch { setThreadError(t('errors.reactionFailed')); }
    finally { setReactionBusy(false); }
  };

  const partnerTyping = !activeGroupId && !!interlocutor && (typingUserIds?.has(interlocutor.id) ?? false);
  const partnerRecording = !activeGroupId && !!interlocutor && (recordingUserIds?.has(interlocutor.id) ?? false);
  const groupRecordingName = activeGroupId ? groupRecording?.[activeGroupId] : undefined;


  const visibleConversation = !activeGroupId && (!isMobile || mobileShowThread) ? activeConversationId : '';
  useEffect(() => {
    onVisibleConversationChange?.(visibleConversation || null);
    return () => onVisibleConversationChange?.(null);
  }, [visibleConversation, onVisibleConversationChange]);

  // Only acknowledge a visible DM, and only clear the badge after server success.
  useEffect(() => {
    if (!visibleConversation) return;
    let cancelled = false;
    const markRead = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/messages/read', { method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ conversationId: visibleConversation }) });
        if (!response.ok || cancelled) return;
        setConversations(previous => previous.map(conversation => conversation.id === visibleConversation ? {
          ...conversation, unreadCount: 0, messages: conversation.messages.map(message => message.senderId !== currentUser.id ? { ...message, isRead: true } : message)
        } : conversation));
      } catch { /* Retain unread badges while disconnected. */ }
    };
    void markRead();
    const onVisible = () => { if (document.visibilityState === 'visible') void markRead(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onVisible); };
  }, [visibleConversation, currentUser.id, setConversations]);

  const { isRecording, setIsRecording, recordingSeconds, setRecordingSeconds, uploadingVoice, setUploadingVoice, recordingTimerRef, mediaRecorderRef, audioChunksRef, audioStreamRef, voiceTargetRef, startVoiceRecording, stopStream, handleDiscardVoiceNote, handleSendVoiceNote, discardVoiceRef, voiceMountedRef, formatRecordTime } = useVoiceRecorder({ composingThreadRef, composingThread, activeGroupId, activeConversationId, emitRecording, composerLocked, onSendGroupMessage, onSendMessage });

  const handleStartCall = () => {
    // Appel audio réel (WebRTC) géré globalement par App via onStartCall.
    if (!interlocutor) return;
    if (interlocutor.id === currentUser.id) { alert(t('call.self')); return; }
    if (partnerIsGhost) { alert(t('call.deleted')); return; }
    onStartCall({ id: interlocutor.id, username: interlocutor.username, avatar: interlocutor.avatar });
  };

  const { threadMessages, activeGroupMessages, groupReadByAll } = useGroupThread({ groupMessages, activeGroupId, isMobile, mobileShowThread, onMarkGroupRead, activeGroup, groupReads, currentUser, activeConv });

  // Auto-scroll intelligent : on descend tout en bas quand on ouvre une
  // discussion ou qu'un NOUVEAU message arrive ET que l'utilisateur est deja
  // proche du bas. Sinon on le laisse lire l'historique sans le faire sauter.
  const activeThreadCount = activeGroupId ? activeGroupMessages.length : threadMessages.length;
  const threadKey = activeGroupId ? `g:${activeGroupId}` : `c:${activeConversationId ?? ''}`;

  const { CHAT_BG_PRESETS, chatBg, setChatBg, showBgPicker, setShowBgPicker, uploadingBg, setUploadingBg, bgFileRef, currentThreadBgKey, applyChatBg, handleBgUpload, chatBgStyle } = useChatBackground({ activeGroupId, activeConversationId, currentUser, threadKey });
  const { closeThread, threadOpenOnMobile, backInThreadRef, threadHistoryOpenRef } = useThreadNavigation({ activeConversationId, activeGroupId, setActiveGroupId, setActiveConversationId, mobileShowThread, setMobileShowThread, isMobile, showGroupSettings, setShowGroupSettings, showConversationMenu, setShowConversationMenu, actionMsg, setActionMsg, showAttachments, setShowAttachments, showEmojiPicker, setShowEmojiPicker, showStickers, setShowStickers, showBookPicker, setShowBookPicker, showBgPicker, setShowBgPicker });
  const { threadHasMore, loadingOlder, setLoadingOlder, olderAnchorRef, loadOlder } = useThreadScroll({ scrollContainerRef, lastThreadKeyRef, lastMsgCountRef, pinningActiveRef, threadKey, activeThreadCount, activeGroupId, activeConversationId, groupHasMore, convHasMore, onLoadOlderGroup, onLoadOlderConversation, activeGroupMessages, threadMessages, currentUser });

  // Submit send message
  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if ((!messageText.trim() && !pendingShare) || sendingMessage || composerLocked || attachmentProgress !== null) return;
    const target = composingThreadRef.current;
    const text = spoilerMode && messageText.trim() ? `||${messageText.trim()}||` : messageText.trim();
    if (pendingShare && text.length > 1000) { setThreadError(t('errors.captionTooLong', { max: formatNumber(1000) })); return; }
    const content = pendingShare ? encodeChatShare({ ...pendingShare, ...(text ? { caption: text } : {}) }) : text;
    if (content.length > 2000) { setThreadError(t('errors.messageTooLong')); return; }
    setSendingMessage(true); setThreadError('');
    // Le texte quitte la zone de saisie DES l'envoi (comme une messagerie) ;
    // il y revient seulement si l'envoi echoue.
    const draft = { messageText, pendingShare, replyTo, editingMsg, spoilerMode, announceNext };
    const restoreDraft = () => {
      setMessageText(draft.messageText); setPendingShare(draft.pendingShare); setReplyTo(draft.replyTo); setEditingMsg(draft.editingMsg); setSpoilerMode(draft.spoilerMode); setAnnounceNext(draft.announceNext);
    };
    setMessageText(''); setPendingShare(null); setReplyTo(null); setEditingMsg(null); setSpoilerMode(false); setAnnounceNext(false); setShowAttachments(false); setMentionActive(false); setStoryTagActive(false);
    try {
      let saved = true;
      if (editingMsg) {
        // Le serveur peut refuser (fenetre de 5 min expiree) : on garde le brouillon.
        const edited = activeGroupId ? await onEditGroupMessage?.(editingMsg.id, content) : await onEditMessage?.(editingMsg.id, content);
        saved = edited !== false;
      } else if (activeGroupId) saved = await onSendGroupMessage(activeGroupId, content, replyTo?.id || null, announceNext && isGroupAdminPlus);
      else saved = await onSendMessage(activeConversationId, content, replyTo?.id || null);
      if (composingThreadRef.current !== target) return;
      if (!saved) { setThreadError(t('errors.sendFailed')); restoreDraft(); return; }
      if (!activeGroupId && interlocutor) { clearTimeout(typingStopRef.current); onTyping?.(interlocutor.id, false); }
    } catch { if (composingThreadRef.current === target) { setThreadError(t('errors.sendFailed')); restoreDraft(); } }
    finally { if (composingThreadRef.current === target) setSendingMessage(false); }
  };




  // Start direct message selection
  const selectDirectAuthor = async (authorId: string) => {
    try {
      const conv = await onStartConversation([authorId]);
      setActiveGroupId(null);
      setActiveConversationId(conv.id);
      setIsNewChatOpen(false);
      setActiveTab('chats');
      setMobileShowThread(true);
    } catch (e: any) {
      console.error(e);
      alert(t('newChat.failed', { error: e.message || t('newChat.serverError') }));
    }
  };

  return (
    <div className="lg:max-w-none mx-auto px-0 sm:px-6 lg:px-10 xl:px-16 pt-0 pb-0 md:py-6 lg:py-8 animate-fade-in text-start relative">

      {/* WhatsApp Layout Uniform Container (no delimiting box) */}
      <div
        ref={messagingCardRef}
        className="bg-[#FAF8FD] dark:bg-[#14100D] md:border md:border-[#ECE7F3] md:dark:border-[#3A2F27] md:rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 [grid-template-rows:minmax(0,1fr)] h-[calc(100dvh-var(--plume-msg-top,56px)-var(--plume-nav-h,76px)-var(--plume-msg-extra,0px))] min-h-[360px] md:h-[700px] md:min-h-[580px] lg:h-[calc(100dvh-150px)] lg:max-h-[920px] md:shadow-[0_2px_10px_rgba(124,58,237,0.10)] relative z-10">

        {/* LEFT COMPARTMENT: CHAT LISTINGS */}
        {/* h-full + min-h-0 + overflow-hidden : la colonne reste a la hauteur de
            l'ecran et c'est la LISTE qui defile (sinon elle debordait, coupee
            par la grille, et l'ecran semblait bloque). */}
        <div className={`md:col-span-4 ${infoPaneOpen ? 'xl:col-span-3' : ''} bg-[#FAF8FD] dark:bg-[#14100D] flex flex-col h-full min-h-0 overflow-hidden border-e border-[#ECE7F3] dark:border-[#3A2F27] ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}>
          {/* MODALE : DÉCOUVRIR DES GROUPES PUBLICS. Rendue via un PORTAL sur
              document.body pour être TOUJOURS au-dessus de la barre de navigation
              du bas (et jamais piégée par un ancêtre transformé/scrollable). */}
          <PollComposerModal pollDraft={pollDraft} setPollDraft={setPollDraft} submitPoll={submitPoll} />

          <DiscoverClubsModal discoverOpen={discoverOpen} setDiscoverOpen={setDiscoverOpen} discoverSearch={discoverSearch} setDiscoverSearch={setDiscoverSearch} discoverBusy={discoverBusy} discoverError={discoverError} openDiscover={openDiscover} publicGroups={publicGroups} filteredPublicGroups={filteredPublicGroups} joiningGroupId={joiningGroupId} joinPublicGroup={joinPublicGroup} />

          <MessagesInbox user={currentUser} users={allUsers} conversations={conversations} groups={groups}
            activeTab={activeTab} onChangeTab={tab => { setActiveTab(tab); if (tab === 'chats') setActiveGroupId(null); }}
            activeConversationId={activeConversationId} activeGroupId={activeGroupId}
            hiddenMessages={deletedForMe} onlineIds={onlineUserIds} typingIds={typingUserIds} groupTyping={groupTyping}
            onViewProfile={onViewProfile} onNewChat={() => setIsNewChatOpen(true)} onNewGroup={() => setIsNewGroupOpen(true)} onDiscover={openDiscover}
            mentionsMe={groupMentionsMe}
            onSelectConversation={id => { setActiveGroupId(null); setActiveConversationId(id); setMobileShowThread(true); }}
            onSelectGroup={id => { setActiveConversationId(''); setActiveTab('groups'); setActiveGroupId(id); setMobileShowThread(true); }}
            onPinSaved={(id, isPinned, pinnedAt) => setConversations(previous => previous.map(conversation => conversation.id === id ? { ...conversation, isPinned, pinnedAt } : conversation))}
          />
        </div>

        {/* RIGHT COMPARTMENT: ACTIVE CHAT THREAD WINDOW
            Sur mobile, la discussion ouverte est rendue via un PORTAL vers
            document.body (fixed inset-0, z-index max) : garanti AU-DESSUS de la
            barre du bas, hors de tout contexte d'empilement piege. La zone de
            saisie est donc toujours visible. Sur grand ecran : reste dans la grille. */}
        {(() => {
          const fullscreen = isMobile && mobileShowThread;
          const __thread = (
        <div
          style={fullscreen ? { position: 'fixed', inset: 0, zIndex: 2147483000 } : undefined}
          className={`md:col-span-8 ${infoPaneOpen ? 'xl:col-span-6' : ''} flex flex-col justify-between bg-[#FAF8FD] dark:bg-[#14100D] h-full overflow-hidden relative ${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        }`}>
          
          {!chatBg && <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden text-[#241A14]/[0.04] dark:text-[#F1E8DA]/[0.04]">
            {[0,1,2,3,4,5].map(index => <Feather key={index} className="absolute w-24 h-24 stroke-1 -rotate-12" style={{ top: `${12 + index * 16}%`, left: index % 2 ? '76%' : '-3%' }} />)}
          </div>}

          {/* Aucune discussion selectionnee (desktop) : on n'affiche PAS un faux
              interlocuteur, mais une invite claire. */}
          {!activeConversationId && !activeGroupId && (
            <div className="hidden md:flex absolute inset-0 z-20 flex-col items-center justify-center text-center p-8 bg-[#FAF8FD] dark:bg-[#14100D] select-none">
              <div className="w-16 h-16 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center mb-4 text-[#241A14]">
                <Feather className="w-8 h-8" />
              </div>
              <h5 className="font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] text-xl">{t('empty.title')}</h5>
              <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] max-w-xs mt-1 leading-relaxed">{t('empty.desc')}</p>
            </div>
          )}

          <ThreadHeader closeThread={closeThread} activeGroupId={activeGroupId} setShowGroupSettings={setShowGroupSettings} activeGroup={activeGroup} groupTyping={groupTyping} interlocutor={interlocutor} partnerIsGhost={partnerIsGhost} onViewProfile={onViewProfile} onlineUserIds={onlineUserIds} setInfoPaneOpen={setInfoPaneOpen} infoPaneOpen={infoPaneOpen} onStartGroupCall={onStartGroupCall} handleStartCall={handleStartCall} setShowConversationMenu={setShowConversationMenu} />

          <ClubBanners activeGroupId={activeGroupId} activeGroupMessages={activeGroupMessages} activeGroup={activeGroup} stories={stories} toggleClubBanners={toggleClubBanners} clubBannersCollapsed={clubBannersCollapsed} openStory={openStory} isGroupModPlus={isGroupModPlus} pinGroupMsg={pinGroupMsg} />

          {/* ACTIVE CHAT WORKSPACE AREA */}
          <div ref={scrollContainerRef} className="flex-1 min-h-0 p-4 md:p-6 overflow-y-auto z-10 space-y-3.5 overscroll-contain" style={{ ...chatBgStyle, WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', willChange: 'scroll-position' }}>
            {threadHasMore && activeThreadCount > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={loadOlder}
                  disabled={loadingOlder}
                  className="px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-[#1E1814]/90 border border-[#ECE7F3] dark:border-[#3A2F27] text-[11px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] shadow-sm hover:bg-[#F5F2FD] dark:hover:bg-white/5 disabled:opacity-60 transition"
                >
                  {loadingOlder ? t('common:loading') : t('loadOlder')}
                </button>
              </div>
            )}
            <ThreadMessageList activeGroupId={activeGroupId} activeGroupMessages={activeGroupMessages} deletedForMe={deletedForMe} currentUser={currentUser} startLongPress={startLongPress} cancelLongPress={cancelLongPress} setActionMsg={setActionMsg} stories={stories} openStory={openStory} groupRenderOpts={groupRenderOpts} groupReadByAll={groupReadByAll} reactGroupMsg={reactGroupMsg} threadMessages={threadMessages} interlocutor={interlocutor} customStickers={customStickers} setCustomStickers={setCustomStickers} onSyncStickers={onSyncStickers} reactionBusy={reactionBusy} reactDirectMessage={reactDirectMessage} startReply={startReply} />
              <ThreadActivityIndicator partnerRecording={partnerRecording} groupRecordingName={groupRecordingName} activeGroupId={activeGroupId} interlocutor={interlocutor} partnerTyping={partnerTyping} groupTyping={groupTyping} />
              <div ref={messagesEndRef} />
            </div>

            {/* ACTIVE DISCUSSION PANEL CONTROLS FOOTER (au-dessus du home indicator). */}
            <div className="z-10 bg-[#FAF8FD] dark:bg-[#14100D] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-2.5 shrink-0 space-y-2" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>

              <AttachmentsBar threadError={threadError} photoFileRef={photoFileRef} uploadAttachment={uploadAttachment} documentFileRef={documentFileRef} attachmentProgress={attachmentProgress} pendingShare={pendingShare} stories={stories} sendingMessage={sendingMessage} setPendingShare={setPendingShare} showAttachments={showAttachments} composerLocked={composerLocked} activeGroupId={activeGroupId} activeGroup={activeGroup} setShowBookPicker={setShowBookPicker} setBookSearch={setBookSearch} setShowAttachments={setShowAttachments} spoilerMode={spoilerMode} setSpoilerMode={setSpoilerMode} setShowStickers={setShowStickers} setPollDraft={setPollDraft} />

              <MessageRequestBanner requestPendingForMe={requestPendingForMe} interlocutor={interlocutor} onRespondToMessageRequest={onRespondToMessageRequest} activeConv={activeConv} iAmRequester={iAmRequester} reqStatus={reqStatus} />

              <EmojiPanel showEmojiPicker={showEmojiPicker} composerLocked={composerLocked} messageInputRef={messageInputRef} messageText={messageText} setMessageText={setMessageText} />

              <StickerPanel showStickers={showStickers} composerLocked={composerLocked} stickerFileRef={stickerFileRef} handleCreateSticker={handleCreateSticker} videoStickerFileRef={videoStickerFileRef} handleCreateVideoSticker={handleCreateVideoSticker} uploadingSticker={uploadingSticker} processingVideoSticker={processingVideoSticker} customStickers={customStickers} sendSticker={sendSticker} setCustomStickers={setCustomStickers} onSyncStickers={onSyncStickers} />

              <ComposerContextBars replyTo={replyTo} editingMsg={editingMsg} setMessageText={setMessageText} setReplyTo={setReplyTo} setEditingMsg={setEditingMsg} activeGroupId={activeGroupId} isGroupAdminPlus={isGroupAdminPlus} setAnnounceNext={setAnnounceNext} announceNext={announceNext} spoilerMode={spoilerMode} setSpoilerMode={setSpoilerMode} />
              {/* Standard message input bar */}
              {composerLocked ? (
                <div className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#EBE4FB] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#8A7A68] text-[11px] font-bold text-center leading-snug">
                  <Lock className="w-4 h-4 shrink-0" /> <span>{composerLockReason}</span>
                </div>
              ) : (
              <>
              <ComposerSuggestions mentionActive={mentionActive} activeGroupId={activeGroupId} mentionSuggestions={mentionSuggestions} applyMention={applyMention} storyTagActive={storyTagActive} storySuggestions={storySuggestions} applyStoryTag={applyStoryTag} />
              <ComposerForm handleSend={handleSend} isRecording={isRecording} uploadingVoice={uploadingVoice} handleDiscardVoiceNote={handleDiscardVoiceNote} formatRecordTime={formatRecordTime} recordingSeconds={recordingSeconds} handleSendVoiceNote={handleSendVoiceNote} showAttachments={showAttachments} attachmentProgress={attachmentProgress} sendingMessage={sendingMessage} setShowAttachments={setShowAttachments} setShowEmojiPicker={setShowEmojiPicker} setShowStickers={setShowStickers} messageInputRef={messageInputRef} activeGroupId={activeGroupId} messageText={messageText} handleTypingChange={handleTypingChange} pendingShare={pendingShare} startVoiceRecording={startVoiceRecording} />
              </>
              )}

          </div>

        </div>
          );
          return fullscreen ? createPortal(__thread, document.body) : __thread;
        })()}

        <InfoPane infoPaneOpen={infoPaneOpen} activeGroupId={activeGroupId} activeConversationId={activeConversationId} setInfoPaneOpen={setInfoPaneOpen} activeGroup={activeGroup} setShowGroupSettings={setShowGroupSettings} currentUser={currentUser} allUsers={allUsers} onViewProfile={onViewProfile} onlineUserIds={onlineUserIds} interlocutor={interlocutor} partnerIsGhost={partnerIsGhost} />

      </div>

      {showConversationMenu && <ConversationMenu name={activeGroup?.name || interlocutor.username} userId={partnerIsGhost || activeGroupId ? undefined : interlocutor.id} blocked={(currentUser.blockedUsers || []).includes(interlocutor.id)} group={!!activeGroupId} onClose={() => setShowConversationMenu(false)} onBackground={() => setShowBgPicker(true)} onProfile={() => activeGroupId ? setShowGroupSettings(true) : onViewProfile?.(interlocutor.id)} onBlock={() => onBlockUser?.(interlocutor.id, !(currentUser.blockedUsers || []).includes(interlocutor.id)) || Promise.resolve(false)} onDelete={async () => { const saved = await onDeleteConversation(activeConversationId); if (saved) { setMobileShowThread(false); setActiveConversationId(''); } return saved; }} />}
      <BookPickerModal showBookPicker={showBookPicker} setShowBookPicker={setShowBookPicker} bookSearch={bookSearch} setBookSearch={setBookSearch} stories={stories} setPendingShare={setPendingShare} />

      <NewChatModal isNewChatOpen={isNewChatOpen} setIsNewChatOpen={setIsNewChatOpen} authorSearch={authorSearch} setAuthorSearch={setAuthorSearch} currentUser={currentUser} friendIds={friendIds} allUsers={allUsers} selectDirectAuthor={selectDirectAuthor} />

      <CreateClubModal isNewGroupOpen={isNewGroupOpen} setIsNewGroupOpen={setIsNewGroupOpen} handleCreateGroupSubmit={handleCreateGroupSubmit} newGroupName={newGroupName} setNewGroupName={setNewGroupName} newGroupDesc={newGroupDesc} setNewGroupDesc={setNewGroupDesc} newGroupStoryId={newGroupStoryId} setNewGroupStoryId={setNewGroupStoryId} stories={stories} currentUser={currentUser} friendIds={friendIds} allUsers={allUsers} groupSelectedMembers={groupSelectedMembers} toggleSelectGroupMember={toggleSelectGroupMember} creatingGroup={creatingGroup} />

      {/* MODALE : RÉGLAGES DU GROUPE (façon WhatsApp) */}
      {showGroupSettings && activeGroup && (
        <GroupSettingsView
          group={activeGroup}
          currentUser={currentUser}
          allUsers={allUsers}
          onClose={() => setShowGroupSettings(false)}
          onLeftOrDeleted={() => { setShowGroupSettings(false); setActiveGroupId(null); setMobileShowThread(false); }}
        />
      )}

      <MessageActionsSheet actionMsg={actionMsg} setActionMsg={setActionMsg} activeGroupId={activeGroupId} activeGroup={activeGroup} GROUP_EMOJIS={GROUP_EMOJIS} reactionBusy={reactionBusy} reactGroupMsg={reactGroupMsg} reactDirectMessage={reactDirectMessage} startReply={startReply} canEdit={canEdit} startEdit={startEdit} deleteForMe={deleteForMe} canDeleteForEveryone={canDeleteForEveryone} onDeleteGroupMessageForEveryone={onDeleteGroupMessageForEveryone} onDeleteMessageForEveryone={onDeleteMessageForEveryone} isGroupModPlus={isGroupModPlus} pinGroupMsg={pinGroupMsg} currentUser={currentUser} adminDeleteGroupMsg={adminDeleteGroupMsg} />

      <ChatBackgroundModal showBgPicker={showBgPicker} setShowBgPicker={setShowBgPicker} bgFileRef={bgFileRef} handleBgUpload={handleBgUpload} applyChatBg={applyChatBg} chatBg={chatBg} CHAT_BG_PRESETS={CHAT_BG_PRESETS} uploadingBg={uploadingBg} />

      <StickerCropModal stickerCropSrc={stickerCropSrc} stickerCrop={stickerCrop} stickerZoom={stickerZoom} setStickerCrop={setStickerCrop} setStickerZoom={setStickerZoom} setStickerCroppedPixels={setStickerCroppedPixels} setStickerCropSrc={setStickerCropSrc} confirmStickerCrop={confirmStickerCrop} uploadingSticker={uploadingSticker} stickerCroppedPixels={stickerCroppedPixels} />

      <VideoStickerModal videoStickerSrc={videoStickerSrc} MAX_STICKER_CLIP={MAX_STICKER_CLIP} videoStickerPoster={videoStickerPoster} videoStickerCrop={videoStickerCrop} videoStickerZoom={videoStickerZoom} setVideoStickerCrop={setVideoStickerCrop} setVideoStickerZoom={setVideoStickerZoom} setVideoStickerCroppedPixels={setVideoStickerCroppedPixels} trimPreviewRef={trimPreviewRef} videoStickerDuration={videoStickerDuration} videoTrimStart={videoTrimStart} videoTrimEnd={videoTrimEnd} setVideoTrimStart={setVideoTrimStart} setVideoTrimEnd={setVideoTrimEnd} cancelVideoSticker={cancelVideoSticker} processingVideoSticker={processingVideoSticker} confirmVideoSticker={confirmVideoSticker} videoStickerCroppedPixels={videoStickerCroppedPixels} />

    </div>
  );
}
