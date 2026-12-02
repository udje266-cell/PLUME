import LiveReadingProgress from './LiveReadingProgress';
import MessagesInbox from './MessagesInbox';
import SharedChatContent from './SharedChatContent';
import ConversationMenu from './ConversationMenu';
import { CHAT_SHARE_PREFIX, CHAT_REACTIONS, CHAT_DOCUMENT_TYPES, CHAT_FILE_LIMIT, encodeChatShare, parseChatShare, isEditableChatText, type ChatShare } from '../utils/chatContent';
import { conversationsNeedingOlderPreview, messagePreview } from '../utils/inbox';
import { useTranslation, Trans } from 'react-i18next';
import i18n, { getCurrentLanguage } from '../i18n';
import { formatDate, formatNumber } from '../i18n/format';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  Send,
  MessageSquare,
  Plus,
  Compass,
  Loader2,
  Search,
  ArrowLeft,
  Info,
  CheckCheck,
  MoreVertical,
  Phone,
  Smile,
  Paperclip,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Mic,
  Square,
  Users,
  PlusCircle,
  Play,
  Pause,
  X,
  Volume2,
  Trash2,
  Check,
  Feather,
  Headphones,
  BookOpen,
  Sticker,
  Camera,
  Lock,
  Megaphone,
  EyeOff,
  BarChart3,
  Image as ImageIcon,
  FileText
} from 'lucide-react';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { Message, User, ReadingGroup, GroupMessage, Story, Conversation } from '../types';
import { authHeaders } from '../utils/auth';
import { uploadImageToCloudinary, uploadVideoToCloudinary, uploadVoiceToCloudinary, uploadChatDocument } from '../utils/uploadImage';
import { getCroppedImageFile } from '../utils/cropImage';
import { BASE_STICKERS, getCustomStickers, addCustomSticker, removeCustomSticker, encodeSticker, parseSticker, isStickerUrl, isVideoSticker, buildVideoStickerUrl } from '../utils/stickers';
import { VerifiedBadge } from './VerifiedBadge';
import GroupSettingsView from './GroupSettingsView';
import { generateCoverDataUri } from '../utils/coverImage';

// Rend un texte de message en transformant les URL en LIENS CLIQUABLES (ouverts
// dans le navigateur / une nouvelle vue). Le reste est rendu comme du texte
// React (échappé) — aucune injection HTML. La ponctuation finale collée à l'URL
// (« . », « ) »…) est laissée hors du lien.
// Options de rendu inline (mentions @ cliquables, œuvres # cliquables).
interface InlineOpts {
  myUsername?: string;
  onMention?: (username: string) => void;   // @pseudo -> ouvrir le profil
  onStory?: (title: string) => void;        // #«œuvre» -> ouvrir le récit
}

// Rend le texte « inline » : liens cliquables + mentions @pseudo (cliquables,
// surlignées ; la tienne l'est plus fortement) + œuvres #«Titre» (chip cliquable).
// Typographie francaise : espace insecable avant ! ? : ; (evite un « ! » seul
// en debut de ligne). Appliquee uniquement au texte brut, jamais aux liens.
// Uniquement en francais : les autres langues n'ont pas cette regle.
const frenchSpacing = (text: string): string => (getCurrentLanguage() === 'fr' ? text.replace(/[ \t]+([!?:;])/g, '\u00A0$1') : text);

function tokenizeInline(text: string, keyPrefix = '', opts: InlineOpts = {}): React.ReactNode[] {
  // 3 motifs : URL | @mention | #«Titre d'œuvre».
  const tokenRe = /(https?:\/\/[^\s<]+)|(@[\p{L}0-9_]{2,})|#«([^»]{1,120})»/gu;
  const me = (opts.myUsername || '').toLowerCase();
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > lastIndex) out.push(frenchSpacing(text.slice(lastIndex, m.index)));
    if (m[1]) {
      let url = m[1];
      let trail = '';
      const t = url.match(/[.,!?;:)\]]+$/);
      if (t) { trail = t[0]; url = url.slice(0, -trail.length); }
      out.push(
        <a key={`${keyPrefix}lnk-${key++}`} href={url} target="_blank" rel="noopener noreferrer" className="underline font-semibold break-all" onClick={(e) => e.stopPropagation()}>{url}</a>,
      );
      if (trail) out.push(trail);
    } else if (m[2]) {
      const handle = m[2].slice(1);
      const low = handle.toLowerCase();
      const isMe = !!me && (low === me || low === 'tous' || low === 'everyone' || low === 'all');
      const isAll = low === 'tous' || low === 'everyone' || low === 'all';
      const cls = `font-bold rounded px-0.5 ${isMe ? 'bg-[#D7C9F7] text-[#241A14] px-1' : 'bg-[#EBE4FB]/70 dark:bg-[#7C3AED]/30'} ${opts.onMention && !isAll ? 'cursor-pointer hover:underline' : ''}`;
      out.push(
        <span
          key={`${keyPrefix}men-${key++}`}
          className={cls}
          onClick={opts.onMention && !isAll ? (e) => { e.stopPropagation(); opts.onMention!(handle); } : undefined}
          role={opts.onMention && !isAll ? 'button' : undefined}
        >{m[2]}</span>,
      );
    } else if (m[3]) {
      const title = m[3];
      out.push(
        <span
          key={`${keyPrefix}sto-${key++}`}
          className={`inline-flex items-center gap-1 align-middle rounded-md px-1.5 py-0.5 text-[11px] font-bold bg-[#EBE4FB]/70 dark:bg-[#7C3AED]/30 text-inherit ${opts.onStory ? 'cursor-pointer hover:bg-[#D7C9F7]' : ''}`}
          onClick={opts.onStory ? (e) => { e.stopPropagation(); opts.onStory!(title); } : undefined}
          role={opts.onStory ? 'button' : undefined}
          title={title}
        >📖 {title}</span>,
      );
    }
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) out.push(frenchSpacing(text.slice(lastIndex)));
  return out;
}

// Spoiler « facon Discord » : le contenu entre ||…|| est masque derriere une
// pastille « Spoil · Afficher ». Chaque destinataire revele de SON cote.
function SpoilerChip({ content, opts }: { content: string; opts?: InlineOpts }) {
  const { t } = useTranslation('messages');
  const [revealed, setRevealed] = useState<string | null>(null);
  if (revealed === content) return <span className="rounded bg-[#EBE4FB]/30 px-1">{tokenizeInline(content, 'sp-', opts)}</span>;
  return <button type="button" onClick={event => { event.stopPropagation(); setRevealed(content); }} aria-label={t('spoiler.revealLabel')} className="block w-full min-w-40 rounded-[14px] border-[1.5px] border-dashed border-current p-3 text-start">
    <span className="flex items-center gap-2 text-xs font-extrabold"><EyeOff className="w-4 h-4" />{t('spoiler.title')}</span>
    <span aria-hidden="true" className="block h-2.5 w-4/5 rounded bg-current opacity-10 my-3" />
    <span className="block rounded-full bg-[#EBE4FB] border border-[#ECE7F3] text-[#241A14] font-extrabold text-center text-xs px-3 py-2">{t('spoiler.reveal')}</span>
  </button>;
}

// Un message de groupe est-il un SONDAGE ? Contenu « [poll] » + JSON {q, o}.
function parsePollContent(content: string): { q: string; o: string[] } | null {
  if (!content || !content.startsWith('[poll]')) return null;
  try {
    const j = JSON.parse(content.slice(6));
    if (j && typeof j.q === 'string' && Array.isArray(j.o) && j.o.length >= 2) return { q: j.q, o: j.o.map((x: any) => String(x)) };
  } catch { /* ignore */ }
  return null;
}

// Carte de sondage (dans un message de groupe) : question, options avec barres
// de résultat, vote par tap, total. Mise à jour en direct via un event fenêtre.
// Position de lecture memorisee quand on quitte le fil pour « Voir le livre » :
// au retour, le fil reprend exactement la ou on etait (et non tout en bas/haut).
const savedThreadScroll = new Map<string, number>();

/** Pourcentages entiers qui totalisent exactement 100 (methode du plus fort reste). */
function roundedPercents(tallies: number[], total: number): number[] {
  if (total <= 0) return tallies.map(() => 0);
  const raw = tallies.map(t => (t / total) * 100);
  const floors = raw.map(Math.floor);
  let rest = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  const result = [...floors];
  for (const { i } of order) { if (rest <= 0) break; result[i] += 1; rest -= 1; }
  return result;
}

function PollCard({ messageId, question, options }: { messageId: string; question: string; options: string[] }) {
  const { t } = useTranslation('messages');
  const [tallies, setTallies] = useState<number[]>(() => options.map(() => 0));
  const [myVote, setMyVote] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [pollError, setPollError] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/groups/messages/${messageId}/poll`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d) { setTallies(d.tallies || []); setMyVote(d.myVote ?? null); setTotal(d.total || 0); } })
      .catch(() => { if (!cancelled) setPollError(t('poll.resultsUnavailable')); });
    const onUpd = (e: any) => { if (e.detail?.messageId === messageId) { setTallies(e.detail.tallies || []); setTotal(e.detail.total || 0); } };
    window.addEventListener('plume:poll-updated', onUpd as any);
    return () => { cancelled = true; window.removeEventListener('plume:poll-updated', onUpd as any); };
  }, [messageId]);
  const vote = (i: number) => {
    setPollError('');
    fetch(`/api/groups/messages/${messageId}/vote`, { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ optionIndex: i }) })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d) => { if (d) { setTallies(d.tallies || []); setMyVote(d.myVote ?? null); setTotal(d.total || 0); } })
      .catch(() => setPollError(t('poll.voteFailed')));
  };
  const percents = roundedPercents(options.map((_, i) => tallies[i] || 0), total);
  return (
    <div className="min-w-[210px] max-w-[280px]">
      <div className="flex items-center gap-1.5 mb-1.5"><BarChart3 className="w-3.5 h-3.5" /><span className="inline-block rounded-md bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-1.5 py-0.5 text-[10px] font-extrabold">{t('poll.badge')}</span></div>
      <p className="font-serif text-sm font-bold tracking-[-0.02em] mb-2 leading-snug">{question}</p>
      <div className="space-y-1.5">
        {options.map((opt, i) => {
          const pct = percents[i] ?? 0;
          const mine = myVote === i;
          return (
            <button key={i} type="button" onClick={(e) => { e.stopPropagation(); vote(i); }}
              className={`w-full text-start relative rounded-full border-[1.5px] overflow-hidden transition min-h-[36px] ${mine ? 'border-current' : 'border-current/30 hover:border-current'}`}>
              <div className="absolute inset-y-0 start-0 bg-current opacity-20" style={{ width: `${pct}%` }} />
              <div className="relative flex items-center justify-between px-3 py-2 text-xs">
                <span className="font-bold flex items-center gap-1 truncate">{mine && <Check className="w-3 h-3 shrink-0" />}{opt}</span>
                <span className="font-bold opacity-80 shrink-0 ms-2">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
      {pollError && <p role="alert" className="mt-1.5 text-xs font-bold text-[#B3261E] dark:text-[#FF8A70] bg-white/90 dark:bg-[#14100D]/90 rounded-lg px-2 py-1">{pollError}</p>}
      <p className="plume-hand text-base opacity-80 mt-1.5">{t('poll.votes', { count: formatNumber(total) })}</p>
    </div>
  );
}

// Aperçus (liste, réponse) : on ne DOIT jamais y révéler un spoiler. On
// remplace ||…|| par une étiquette neutre.
function maskSpoilers(text: string): string {
  if (!text || text.indexOf('||') === -1) return text;
  return text.replace(/\|\|[\s\S]+?\|\|/g, `🚫 ${i18n.t('messages:spoiler.title')}`);
}

// Marqueur de spoiler : ||texte||. Autorisé dans les clubs ET dans les messages
// privés (décision produit) ; `allowSpoiler` reste désactivable pour un rendu
// brut. `opts` porte le contexte
// (mentions/œuvres cliquables, ta mention mise en avant).
function renderMessageText(text: string, allowSpoiler = false, opts: InlineOpts = {}): React.ReactNode {
  if (!text) return text;
  if (!allowSpoiler || text.indexOf('||') === -1) {
    const inline = tokenizeInline(text, '', opts);
    return inline.length ? inline : text;
  }
  const spoilerRe = /\|\|([\s\S]+?)\|\|/g;
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = spoilerRe.exec(text)) !== null) {
    if (m.index > lastIndex) out.push(...tokenizeInline(text.slice(lastIndex, m.index), `s${key}-`, opts));
    out.push(<SpoilerChip key={`spoil-${key++}`} content={m[1]} opts={opts} />);
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) out.push(...tokenizeInline(text.slice(lastIndex), `s${key}-`, opts));
  return out.length ? out : text;
}

/**
 * Accusés de lecture « façon plume » (style WhatsApp) :
 *   • 1 plume blanche  → message envoyé
 *   • 2 plumes blanches → message remis (reçu sur l'appareil)
 *   • 1 plume violette  → message lu
 * Avec une petite animation amusante à l'apparition de chaque état.
 */
// Étiquette de séparateur de date (style Telegram) : Aujourd'hui / Hier / date.
function daySeparatorLabel(dateStr?: string): string {
  const d = new Date(dateStr || 0);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return i18n.t('messages:date.today');
  if (sameDay(d, yest)) return i18n.t('messages:date.yesterday');
  return formatDate(d, { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
function isSameDay(a?: string, b?: string): boolean {
  const x = new Date(a || 0), y = new Date(b || 0);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

function DateSeparator({ date }: { date?: string }) {
  return (
    <div className="flex justify-center my-2">
      <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-black/10 dark:bg-white/10 text-[#6B5A48] dark:text-[#B8A992] backdrop-blur-sm">
        {daySeparatorLabel(date)}
      </span>
    </div>
  );
}

function MessageTicks({ isDelivered, isRead, muted }: { isDelivered?: boolean; isRead?: boolean; muted?: boolean }) {  // `muted` = affiché sur un fond CLAIR (liste des discussions) : les plumes
  // blanches y seraient invisibles → on utilise une teinte grise/violette.
  const plain = muted ? 'text-[#8A7A68] dark:text-[#B8A992]' : 'text-white';
  const faint = muted ? 'text-[#8A7A68] dark:text-[#B8A992]' : 'text-white/70';
  if (isRead) {
    return (
      <Feather className="w-3.5 h-3.5 text-[#8656E6] dark:text-[#B9A2F1] fill-[#9B78EA]/30 shrink-0 inline animate-feather-pop" />
    );
  }
  if (isDelivered) {
    return (
      <span className="inline-flex items-center -space-x-1.5 animate-feather-pop">
        <Feather className={`w-3.5 h-3.5 ${plain} shrink-0`} />
        <Feather className={`w-3.5 h-3.5 ${plain} shrink-0`} />
      </span>
    );
  }
  return <Feather className={`w-3.5 h-3.5 ${faint} shrink-0 inline animate-feather-in`} />;
}

// Jeu d'émojis rapides (rendus avec la police native de l'appareil). Le clavier
// natif du téléphone reste utilisable en plus, directement dans le champ texte.
const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','🥰','😘','😎','🤩','😅','😉','🙂','🙃','😇','🤗',
  '🤔','😴','😭','😢','😡','🥵','🥶','😱','🤯','🤫','😏','😬','🙄','😈','💀','👻',
  '👍','👎','👌','🙏','👏','🙌','💪','✌️','🤝','✍️','❤️','🧡','💛','💚','💙','💜',
  '🔥','✨','⭐','🌟','💫','🎉','🎊','📚','📖','✒️','🖋️','🌹','🌸','☕','🌙','🪶',
];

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

// Interactive soundwave visual playback player mockup
function VoicePlayerMockup({ durationStr, isSentByMe, audioUrl }: { durationStr: string; isSentByMe: boolean; audioUrl?: string }) {
  const { t } = useTranslation('messages');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Lecture RÉELLE quand une URL est disponible (notes vocales récentes).
  useEffect(() => {
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
    const onEnd = () => { setIsPlaying(false); setProgress(0); };
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnd);
    return () => { a.removeEventListener('timeupdate', onTime); a.removeEventListener('ended', onEnd); };
  }, [audioUrl]);

  const togglePlay = () => {
    // Pas d'URL audio (anciennes notes heritees) : on NE SIMULE PLUS une fausse
    // lecture. Le bouton est inactif et la note est clairement « indisponible ».
    if (!audioUrl) return;
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) { a.pause(); setIsPlaying(false); }
    else { a.play().then(() => setIsPlaying(true)).catch(() => {}); }
  };

  return (
    <div className="flex items-center space-x-3 py-1 px-1">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="none" />}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!audioUrl}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 shrink-0 ${!audioUrl ? 'opacity-40 cursor-not-allowed' : ''} ${
          isSentByMe
            ? 'bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3]'
            : 'bg-[#7C3AED] text-[#FAF8FD] border border-[#ECE7F3]'
        }`}
        title={!audioUrl ? t('voice.unavailable') : (isPlaying ? t('voice.pause') : t('voice.play'))}
      >
        {isPlaying ? (
          <span className="flex space-x-0.75 items-center justify-center">
            <span className="w-1 h-3.5 bg-current animate-pulse"></span>
            <span className="w-1 h-3.5 bg-current animate-pulse delay-75"></span>
          </span>
         ) : (
          <Play className="w-3 h-3 fill-current ms-0.5" />
        )}
      </button>

      {/* Waveform representation */}
      <div className="flex-1 min-w-0">
        <div className="flex items-end space-x-0.5 h-6 w-28 sm:w-36 md:w-44 mb-0.5">
          {[12, 18, 8, 22, 14, 25, 10, 16, 28, 12, 20, 8, 15, 24, 18, 10, 22, 14, 26, 8, 16, 12].map((height, idx) => {
            const hasPassed = (idx / 22) * 100 <= progress;
            return (
              <span 
                key={idx} 
                className="w-0.75 rounded-t-full transition-colors duration-200"
                style={{ 
                  height: `${height}px`,
                  backgroundColor: hasPassed 
                    ? (isSentByMe ? '#EBE4FB' : '#7C3AED') 
                    : (isSentByMe ? 'rgba(251,247,239,0.35)' : 'rgba(107,90,72,0.3)')
                }}
              ></span>
            );
          })}
        </div>
        <div className={`text-[11px] font-semibold select-none ${isSentByMe ? 'text-[#FAF8FD]/85' : 'text-[#6B5A48] dark:text-[#B8A992]'}`}>
          {!audioUrl ? t('voice.unavailableShort') : (isPlaying ? t('voice.playing') : t('voice.duration', { duration: durationStr }))}
        </div>
      </div>
    </div>
  );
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
  const [uploadingSticker, setUploadingSticker] = useState(false);
  const stickerFileRef = useRef<HTMLInputElement>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  // Rognage du sticker à créer (modale react-easy-crop, format carré).
  const [stickerCropSrc, setStickerCropSrc] = useState<string | null>(null);
  const [stickerCrop, setStickerCrop] = useState({ x: 0, y: 0 });
  const [stickerZoom, setStickerZoom] = useState(1);
  const [stickerCroppedPixels, setStickerCroppedPixels] = useState<Area | null>(null);
  // Sticker VIDÉO : rognage (carré, sur une image-poster) + découpe (début/fin).
  const videoStickerFileRef = useRef<HTMLInputElement>(null);
  const [videoStickerFile, setVideoStickerFile] = useState<File | null>(null);
  const [videoStickerSrc, setVideoStickerSrc] = useState<string | null>(null);
  const [videoStickerPoster, setVideoStickerPoster] = useState<string | null>(null);
  const [videoStickerDims, setVideoStickerDims] = useState<{ w: number; h: number } | null>(null);
  const [videoStickerCrop, setVideoStickerCrop] = useState({ x: 0, y: 0 });
  const [videoStickerZoom, setVideoStickerZoom] = useState(1);
  const [videoStickerCroppedPixels, setVideoStickerCroppedPixels] = useState<Area | null>(null);
  const [videoStickerDuration, setVideoStickerDuration] = useState(0);
  const [videoTrimStart, setVideoTrimStart] = useState(0);
  const [videoTrimEnd, setVideoTrimEnd] = useState(0);
  const [processingVideoSticker, setProcessingVideoSticker] = useState(false);
  const trimPreviewRef = useRef<HTMLVideoElement>(null);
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

  // Étape 1 : on charge l'image choisie et on ouvre la modale de rognage.
  const handleCreateSticker = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert(t('sticker.chooseImage')); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setStickerCropSrc(reader.result as string);
      setStickerCrop({ x: 0, y: 0 });
      setStickerZoom(1);
      setStickerCroppedPixels(null);
    };
    reader.readAsDataURL(file);
    if (stickerFileRef.current) stickerFileRef.current.value = '';
  };

  // Étape 2 : on rogne (carré), on téléverse, et on enregistre le sticker.
  const confirmStickerCrop = async () => {
    if (!stickerCropSrc || !stickerCroppedPixels) return;
    setUploadingSticker(true);
    try {
      const cropped = await getCroppedImageFile(stickerCropSrc, stickerCroppedPixels, 'sticker.png', 'image/png');
      const url = await uploadImageToCloudinary(cropped);
      addCustomSticker(url);
      setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers());
      setStickerCropSrc(null);
    } catch (e: any) {
      alert(e?.message || t('sticker.createFailed'));
    } finally {
      setUploadingSticker(false);
    }
  };

  // --- Sticker VIDÉO : étape 1 — charger la vidéo, lire sa durée et capturer
  // une image-poster (1re frame) pour le rognage carré. ---
  const MAX_STICKER_CLIP = 6; // durée max d'un sticker vidéo (s)
  const handleCreateVideoSticker = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) { alert(t('sticker.chooseVideo')); return; }
    if (file.size > 30 * 1024 * 1024) { alert(t('sticker.videoTooLarge')); return; }
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.src = url;
    v.onloadedmetadata = () => {
      const dur = isFinite(v.duration) ? v.duration : 0;
      setVideoStickerDims({ w: v.videoWidth, h: v.videoHeight });
      setVideoStickerDuration(dur);
      setVideoTrimStart(0);
      setVideoTrimEnd(Math.min(MAX_STICKER_CLIP, dur || MAX_STICKER_CLIP));
      // Capture la 1re frame comme poster pour le rognage.
      const grab = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) { ctx.drawImage(v, 0, 0); setVideoStickerPoster(canvas.toDataURL('image/jpeg', 0.85)); }
        } catch { /* CORS-safe : la vidéo est locale (objectURL) */ }
      };
      v.onseeked = grab;
      try { v.currentTime = Math.min(0.1, (dur || 1) / 2); } catch { grab(); }
    };
    setVideoStickerFile(file);
    setVideoStickerSrc(url);
    setVideoStickerCrop({ x: 0, y: 0 });
    setVideoStickerZoom(1);
    setVideoStickerCroppedPixels(null);
    setVideoStickerPoster(null);
    if (videoStickerFileRef.current) videoStickerFileRef.current.value = '';
  };

  const cancelVideoSticker = () => {
    if (videoStickerSrc) URL.revokeObjectURL(videoStickerSrc);
    setVideoStickerFile(null);
    setVideoStickerSrc(null);
    setVideoStickerPoster(null);
    setVideoStickerDims(null);
    setVideoStickerCroppedPixels(null);
  };

  // --- Sticker VIDÉO : étape 2 — téléverser puis dériver l'URL rognée+découpée. ---
  const confirmVideoSticker = async () => {
    if (!videoStickerFile || !videoStickerCroppedPixels || !videoStickerDims) return;
    setProcessingVideoSticker(true);
    try {
      const secureUrl = await uploadVideoToCloudinary(videoStickerFile);
      const url = buildVideoStickerUrl(secureUrl, {
        x: videoStickerCroppedPixels.x,
        y: videoStickerCroppedPixels.y,
        w: videoStickerCroppedPixels.width,
        h: videoStickerCroppedPixels.height,
        start: videoTrimStart,
        end: videoTrimEnd,
      });
      addCustomSticker(url);
      setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers());
      cancelVideoSticker();
    } catch (e: any) {
      alert(e?.message || t('sticker.videoCreateFailed'));
    } finally {
      setProcessingVideoSticker(false);
    }
  };

  // Aperçu de la découpe : boucle la vidéo entre début et fin choisis.
  useEffect(() => {
    const v = trimPreviewRef.current;
    if (!v || !videoStickerSrc) return;
    const onTime = () => {
      if (v.currentTime >= videoTrimEnd || v.currentTime < videoTrimStart) {
        v.currentTime = videoTrimStart;
        v.play().catch(() => {});
      }
    };
    v.addEventListener('timeupdate', onTime);
    try { v.currentTime = videoTrimStart; v.play().catch(() => {}); } catch { /* ignore */ }
    return () => v.removeEventListener('timeupdate', onTime);
  }, [videoStickerSrc, videoTrimStart, videoTrimEnd]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const CLUB_BANNERS_KEY = 'plume_club_banners_collapsed';
  const [clubBannersCollapsed, setClubBannersCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(CLUB_BANNERS_KEY);
      if (stored !== null) return stored === '1';
    } catch { /* stockage indisponible */ }
    return typeof window !== 'undefined' && window.innerHeight < 900;
  });
  const toggleClubBanners = () => setClubBannersCollapsed(prev => {
    const next = !prev;
    try { localStorage.setItem(CLUB_BANNERS_KEY, next ? '1' : '0'); } catch { /* stockage indisponible */ }
    return next;
  });
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastMsgCountRef = useRef(0);
  const lastThreadKeyRef = useRef<string | null>(null);
  const pinningActiveRef = useRef(false);

  // Répondre / modifier / supprimer (messages privés, façon WhatsApp).
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [actionMsg, setActionMsg] = useState<Message | null>(null);
  const deletedMsgsKey = `plume_deleted_msgs_${currentUser.id}`;
  const [deletedForMe, setDeletedForMe] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(deletedMsgsKey) || '[]')); } catch { return new Set(); }
  });
  const deleteForMe = (id: string) => {
    setDeletedForMe((prev) => {
      const next = new Set(prev); next.add(id);
      try { localStorage.setItem(deletedMsgsKey, JSON.stringify([...next].slice(-500))); } catch { /* ignore */ }
      return next;
    });
    setActionMsg(null);
  };
  const longPressRef = useRef<any>(null);
  const startLongPress = (msg: Message) => { longPressRef.current = setTimeout(() => setActionMsg(msg), 480); };
  const cancelLongPress = () => { if (longPressRef.current) { clearTimeout(longPressRef.current); longPressRef.current = null; } };
  // Un message peut être modifié s'il est à moi, en texte, et envoyé il y a < 5 min.
  const canEdit = (m: Message) => m.senderId === currentUser.id && !m.deletedForEveryone && !parseSticker(m.content) && isEditableChatText(m.content) && (Date.now() - new Date(m.date || m.createdAt || 0).getTime() < 5 * 60 * 1000);
  // « Supprimer pour tout le monde » : possible uniquement sur ses propres
  // messages et dans les 6 minutes suivant l'envoi.
  const canDeleteForEveryone = (m: Message) => m.senderId === currentUser.id && !m.deletedForEveryone && (Date.now() - new Date(m.date || m.createdAt || 0).getTime() < 6 * 60 * 1000);
  const startReply = (m: Message) => { setReplyTo(m); setEditingMsg(null); setActionMsg(null); messageInputRef.current?.focus(); };
  const startEdit = (m: Message) => {
    setEditingMsg(m); setReplyTo(null);
    // Édition d'un spoiler (club ou message privé) : on retire les ||…|| pour éditer le texte
    // nu, et on réactive le mode spoiler (il sera ré-encadré à l'envoi).
    const spoilerMatch = m.content.match(/^\|\|([\s\S]+)\|\|$/);
    if (spoilerMatch) { setMessageText(spoilerMatch[1]); setSpoilerMode(true); }
    else { setMessageText(m.content); setSpoilerMode(false); }
    setActionMsg(null);
    setTimeout(() => messageInputRef.current?.focus(), 0);
  };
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

  // Recherche dans la liste des discussions / groupes.
  // Mobile ? (uniquement sur changement de point de rupture → stable, ne se
  // declenche PAS a l'ouverture du clavier). Sert au plein ecran de la discussion.
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setIsMobile(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  // Discussion ouverte en PLEIN ECRAN sur mobile → on prévient App pour masquer
  // l'en-tete + la barre du bas de l'app (comportement WhatsApp). La zone de
  // saisie reste dans le portal, donc non affectee.
  const mobileShowThread_signal = isMobile && mobileShowThread;
  useEffect(() => {
    onChatFullscreen?.(mobileShowThread_signal);
    return () => onChatFullscreen?.(false);
  }, [mobileShowThread_signal, onChatFullscreen]);
  // Hauteur du panneau messagerie = 100dvh - en-tête de l'app - barre du bas.
  // Les deux offsets sont mesurés et exposés en variables CSS ; comme on part de
  // 100dvh, le clavier (WebView redimensionnée) réduit la hauteur → la zone de
  // saisie reste TOUJOURS visible, et l'en-tête reste collé au corps.
  const messagingCardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const setVars = () => {
      const root = document.documentElement;
      const top = messagingCardRef.current?.getBoundingClientRect().top;
      const navH = document.getElementById('plume-bottom-nav')?.offsetHeight;
      if (typeof top === 'number' && top >= 0 && top < 400) root.style.setProperty('--plume-msg-top', `${Math.round(top)}px`);
      if (navH) root.style.setProperty('--plume-nav-h', `${Math.round(navH)}px`);
      // Hauteur calculee uniquement depuis le haut de la carte et la barre du bas :
      // l'ancien correctif cumulatif rapetissait la carte a chaque mesure.
      root.style.setProperty('--plume-msg-extra', '0px');
    };
    setVars();
    const t1 = window.setTimeout(setVars, 200);
    const t2 = window.setTimeout(setVars, 600);
    window.addEventListener('resize', setVars);
    window.addEventListener('orientationchange', setVars);
    return () => {
      clearTimeout(t1); clearTimeout(t2);
      window.removeEventListener('resize', setVars);
      window.removeEventListener('orientationchange', setVars);
    };
  }, []);

  // Modals state
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isNewGroupOpen, setIsNewGroupOpen] = useState(false);
  // Découverte des groupes PUBLICS (visible & ouvert).
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [publicGroups, setPublicGroups] = useState<Array<{ id: string; name: string; description: string; avatar?: string; memberCount: number; requireApproval: boolean; isMember: boolean; isPending?: boolean }>>([]);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverError, setDiscoverError] = useState('');

  const openDiscover = async () => {
    setDiscoverOpen(true);
    setDiscoverBusy(true);
    setDiscoverSearch('');
    setDiscoverError('');
    // Le backend Render se met en veille apres 15 min : la 1re requete peut
    // tomber pendant le reveil (502/503) ou juste apres. On RESISTE au reveil a
    // froid en reessayant plusieurs fois avec une attente croissante, plutot que
    // d'afficher une erreur immediate qui laisse croire que le groupe a disparu.
    const delays = [0, 1500, 2500, 4000, 6000]; // ~14 s de tentatives
    let lastStatus = 0;
    try {
      for (let i = 0; i < delays.length; i++) {
        if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
        try {
          const res = await fetch('/api/groups/public', { headers: authHeaders() });
          lastStatus = res.status;
          // 401 = jeton invalide (inutile de reessayer) ; on sort avec erreur.
          if (res.status === 401) {
            setDiscoverError(t('discover.sessionExpired'));
            setPublicGroups([]);
            return;
          }
          if (res.ok) {
            const data = await res.json().catch(() => []);
            setPublicGroups(Array.isArray(data) ? data : []);
            setDiscoverError('');
            return;
          }
          // 5xx (reveil Render) -> on laisse la boucle reessayer.
        } catch {
          // Erreur reseau (serveur pas encore joignable) -> on reessaie.
        }
      }
      // Toutes les tentatives ont echoue.
      setDiscoverError(
        lastStatus >= 500 || lastStatus === 0
          ? t('discover.serverWaking')
          : t('discover.loadFailed', { code: lastStatus })
      );
      setPublicGroups([]);
    } finally { setDiscoverBusy(false); }
  };

  // Filtrage LOCAL des groupes publics par la barre de recherche : on ne montre
  // que ceux dont le nom (ou la description) correspond. Les groupes prives ne
  // sont jamais renvoyes par l'API, donc jamais listes ici.
  const filteredPublicGroups = (() => {
    const q = discoverSearch.trim().toLowerCase();
    if (!q) return publicGroups;
    return publicGroups.filter((g) =>
      g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q)
    );
  })();

  const joinPublicGroup = async (gid: string) => {
    setJoiningGroupId(gid);
    try {
      const res = await fetch('/api/groups/join', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ groupId: gid }),
      });
      const data = await res.json().catch(() => ({}));
      // Message serveur brut non affiche (non traduit) : libelle localise.
      if (!res.ok) { alert(t('discover.joinFailed')); return; }
      if (data.status === 'pending') {
        alert(t('discover.requestSent'));
        setPublicGroups((prev) => prev.map((g) => g.id === gid ? { ...g, isPending: true } : g));
      } else {
        // Le serveur emet `group_created` -> l'app ajoute le groupe a la liste.
        setPublicGroups((prev) => prev.map((g) => g.id === gid ? { ...g, isMember: true } : g));
        setDiscoverOpen(false);
        if (data.group?.id) { setActiveGroupId(data.group.id); }
      }
    } catch { alert(t('errors.network')); }
    finally { setJoiningGroupId(null); }
  };

  // New Group Form States
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupStoryId, setNewGroupStoryId] = useState('');
  const [groupSelectedMembers, setGroupSelectedMembers] = useState<string[]>([]);

  // Search filter for new connection modal
  const [authorSearch, setAuthorSearch] = useState('');

  // Note vocale : enregistrement RÉEL (MediaRecorder) → upload → envoi de l'URL.
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const recordingTimerRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  // Fil cible figé AU DÉBUT de l'enregistrement (une note commencée dans A part dans A).
  const voiceTargetRef = useRef<{ groupId: string | null; conversationId: string | null } | null>(null);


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

  // Role de l'utilisateur dans le groupe actif + helpers de moderation (epingle,
  // suppression admin, reactions). Appellent l'API ; le rafraichissement passe
  // par l'event socket group_message_updated gere dans App.
  const GROUP_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const GROUP_RANK: Record<string, number> = { owner: 3, admin: 2, moderator: 1, member: 0 };
  const myGroupRole: string = activeGroup
    ? (activeGroup.creatorId === currentUser.id ? 'owner' : (activeGroup.roster?.find((m) => m.userId === currentUser.id)?.role || 'member'))
    : 'member';
  const myGroupRank = GROUP_RANK[myGroupRole] ?? 0;
  const isGroupModPlus = myGroupRank >= GROUP_RANK.moderator;
  // Échec visible (droits, réseau, réveil du serveur) au lieu d'un échec silencieux.
  const groupModApi = async (path: string, method: string, body?: any): Promise<boolean> => {
    try {
      const res = await fetch(path, { method, headers: authHeaders(body ? { 'Content-Type': 'application/json' } : undefined), body: body ? JSON.stringify(body) : undefined });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setThreadError((data && typeof data.error === 'string' && data.error) || t('errors.actionFailed'));
        return false;
      }
      return true;
    } catch {
      setThreadError(t('errors.actionFailed'));
      return false;
    }
  };
  const reactGroupMsg = (id: string, emoji: string) => { groupModApi(`/api/groups/messages/${id}/react`, 'POST', { emoji }); setActionMsg(null); };
  const pinGroupMsg = (m: any) => { groupModApi(`/api/groups/messages/${m.id}/${m.pinned ? 'unpin' : 'pin'}`, 'POST'); setActionMsg(null); };
  const adminDeleteGroupMsg = (id: string) => { groupModApi(`/api/groups/messages/${id}/admin`, 'DELETE'); setActionMsg(null); };
  const isGroupAdminPlus = myGroupRank >= GROUP_RANK.admin;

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

  const composerLocked = (!!activeGroupId && !canPostInGroup) || iBlockedInterlocutor || blockedByPartner
    || requestQuotaBlocked || requestRejectedForMe;
  const composerLockReason = iBlockedInterlocutor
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

  // If conversation changes, open thread on mobile
  useEffect(() => {
    if (activeConversationId) {
      setMobileShowThread(true);
    }
  }, [activeConversationId]);

  // Fermeture UNIQUE du fil (bouton retour de l'en-tete, retour Android,
  // retour navigateur). Avant, le retour Android passait par App qui vidait
  // activeConversationId SANS fermer le fil local (mobileShowThread restait
  // vrai) : on retombait sur un fil vide « Ta conversation commence ici ».
  const closeThread = React.useCallback(() => {
    setMobileShowThread(false);
    setActiveGroupId(null);
    setActiveConversationId('');
  }, [setActiveConversationId]);

  // Fil ouvert mais plus rien a afficher (conversation supprimee / videe de
  // l'exterieur) : on revient a la liste plutot que d'afficher un fil fantome.
  useEffect(() => {
    if (mobileShowThread && !activeConversationId && !activeGroupId) setMobileShowThread(false);
  }, [mobileShowThread, activeConversationId, activeGroupId]);

  // Retour physique Android (App emet `plume-back`, annulable) : la
  // messagerie consomme le retour tant qu'un fil est ouvert sur mobile.
  const threadOpenOnMobile = isMobile && mobileShowThread;
  // Le retour ferme d'abord la surcouche ouverte dans le fil (reglages du club,
  // menu, actions d'un message, panneaux), puis le fil lui-meme.
  const backInThreadRef = useRef<() => void>(() => {});
  backInThreadRef.current = () => {
    if (showGroupSettings) { setShowGroupSettings(false); return; }
    if (showConversationMenu) { setShowConversationMenu(false); return; }
    if (actionMsg) { setActionMsg(null); return; }
    if (showAttachments || showEmojiPicker || showStickers || showBookPicker || showBgPicker) {
      setShowAttachments(false); setShowEmojiPicker(false); setShowStickers(false); setShowBookPicker(false); setShowBgPicker(false);
      return;
    }
    closeThread();
  };
  useEffect(() => {
    if (!threadOpenOnMobile) return;
    const onBack = (e: Event) => { e.preventDefault(); backInThreadRef.current(); };
    window.addEventListener('plume-back', onBack);
    return () => window.removeEventListener('plume-back', onBack);
  }, [threadOpenOnMobile, closeThread]);

  // Retour NAVIGATEUR (web/PWA) : une entree d'historique est poussee a
  // l'ouverture du fil ; « precedent » la retire et ramene a la liste.
  const threadHistoryOpenRef = useRef(false);
  useEffect(() => {
    if (!threadOpenOnMobile || Capacitor.isNativePlatform()) return;
    threadHistoryOpenRef.current = true;
    const hasMarker = () => !!(window.history.state as { plumeChat?: boolean } | null)?.plumeChat;
    if (!hasMarker()) window.history.pushState({ ...(window.history.state || {}), plumeChat: true }, '');
    const onPop = () => { if (!hasMarker()) closeThread(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      threadHistoryOpenRef.current = false;
      // Fermeture par l'app (bouton, retour Android, changement d'onglet) : on
      // retire l'entree poussee. Differe pour ignorer le double montage StrictMode.
      window.setTimeout(() => {
        if (!threadHistoryOpenRef.current && hasMarker()) window.history.back();
      }, 0);
    };
  }, [threadOpenOnMobile, closeThread]);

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

  const handleStartCall = () => {
    // Appel audio réel (WebRTC) géré globalement par App via onStartCall.
    if (!interlocutor) return;
    if (interlocutor.id === currentUser.id) { alert(t('call.self')); return; }
    if (partnerIsGhost) { alert(t('call.deleted')); return; }
    onStartCall({ id: interlocutor.id, username: interlocutor.username, avatar: interlocutor.avatar });
  };

  // Group messages for active thread (direct chat)
  const threadMessages = activeConv ? activeConv.messages : [];

  // Group messages filter (group chat)
  const activeGroupMessages = groupMessages.filter(
    m => m.groupId === activeGroupId
  ).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Ouverture d'un groupe → on le marque comme LU (accuses de reception groupe).
  useEffect(() => {
    if (!activeGroupId || (isMobile && !mobileShowThread)) return;
    const markRead = () => { if (document.visibilityState === 'visible') onMarkGroupRead?.(activeGroupId); };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    window.addEventListener('online', markRead);
    return () => { document.removeEventListener('visibilitychange', markRead); window.removeEventListener('online', markRead); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId, activeGroupMessages.length, isMobile, mobileShowThread]);

  // Un message de groupe est « lu par tous » si chaque AUTRE membre a un dernier
  // accuse de lecture posterieur a la date du message.
  const groupReadByAll = (msgDate: string): boolean => {
    if (!activeGroupId || !activeGroup) return false;
    const reads = groupReads?.[activeGroupId] || {};
    const others = (activeGroup.members || []).filter((id) => id !== currentUser.id);
    if (!others.length) return false;
    const sentAt = new Date(msgDate).getTime();
    return others.every((id) => { const at = reads[id]; return at && new Date(at).getTime() >= sentAt; });
  };

  // Auto-scroll intelligent : on descend tout en bas quand on ouvre une
  // discussion ou qu'un NOUVEAU message arrive ET que l'utilisateur est deja
  // proche du bas. Sinon on le laisse lire l'historique sans le faire sauter.
  const activeThreadCount = activeGroupId ? activeGroupMessages.length : threadMessages.length;
  const threadKey = activeGroupId ? `g:${activeGroupId}` : `c:${activeConversationId ?? ''}`;

  // Charger le fond propre a la conversation active (ou groupe) a chaque
  // changement de fil : un theme par discussion.
  useEffect(() => {
    const key = currentThreadBgKey();
    try { setChatBg(key ? (localStorage.getItem(key) || '') : ''); } catch { setChatBg(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey]);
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
    try {
      let saved = true;
      if (editingMsg) {
        // Le serveur peut refuser (fenetre de 5 min expiree) : on garde le brouillon.
        const edited = activeGroupId ? await onEditGroupMessage?.(editingMsg.id, content) : await onEditMessage?.(editingMsg.id, content);
        saved = edited !== false;
      } else if (activeGroupId) saved = await onSendGroupMessage(activeGroupId, content, replyTo?.id || null, announceNext && isGroupAdminPlus);
      else saved = await onSendMessage(activeConversationId, content, replyTo?.id || null);
      if (composingThreadRef.current !== target) return;
      if (!saved) { setThreadError(t('errors.sendFailed')); return; }
      setMessageText(''); setPendingShare(null); setReplyTo(null); setEditingMsg(null); setSpoilerMode(false); setAnnounceNext(false); setShowAttachments(false); setMentionActive(false); setStoryTagActive(false);
      if (!activeGroupId && interlocutor) { clearTimeout(typingStopRef.current); onTyping?.(interlocutor.id, false); }
    } catch { if (composingThreadRef.current === target) setThreadError(t('errors.sendFailed')); }
    finally { if (composingThreadRef.current === target) setSendingMessage(false); }
  };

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

  // Toggle member selection in Group Creator
  const toggleSelectGroupMember = (uid: string) => {
    setGroupSelectedMembers(prev => 
      prev.includes(uid) 
        ? prev.filter(x => x !== uid) 
        : [...prev, uid]
    );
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
          {/* MODALE DE CRÉATION DE SONDAGE (groupes). */}
          {pollDraft && createPortal(
            <div className="fixed inset-0 z-[2147483000] bg-[#241A14]/55 flex items-center justify-center p-4" onClick={() => setPollDraft(null)}>
              <div className="w-full max-w-sm bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-5" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 className="w-4 h-4 text-[#7C3AED]" />
                  <h3 className="font-bold text-sm text-[#241A14] dark:text-[#F1E8DA]">{t('poll.newTitle')}</h3>
                  <button onClick={() => setPollDraft(null)} className="ms-auto p-1 text-[#8A7A68] hover:text-[#241A14] dark:hover:text-white"><X className="w-4 h-4" /></button>
                </div>
                <input
                  value={pollDraft.q}
                  onChange={(e) => setPollDraft({ ...pollDraft, q: e.target.value })}
                  maxLength={200}
                  autoFocus
                  placeholder={t('poll.question')}
                  className="w-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#9B78EA] mb-3"
                />
                <div className="space-y-2">
                  {pollDraft.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={opt}
                        onChange={(e) => { const o = [...pollDraft.options]; o[i] = e.target.value; setPollDraft({ ...pollDraft, options: o }); }}
                        maxLength={80}
                        placeholder={t('poll.option', { index: i + 1 })}
                        className="flex-1 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-sm outline-none focus:border-[#9B78EA]"
                      />
                      {pollDraft.options.length > 2 && (
                        <button onClick={() => setPollDraft({ ...pollDraft, options: pollDraft.options.filter((_, j) => j !== i) })} className="text-[#8A7A68] hover:text-red-500 shrink-0"><X className="w-4 h-4" /></button>
                      )}
                    </div>
                  ))}
                </div>
                {pollDraft.options.length < 6 && (
                  <button onClick={() => setPollDraft({ ...pollDraft, options: [...pollDraft.options, ''] })} className="mt-2 text-[11px] font-bold text-[#7C3AED] hover:text-[#6A2FCF]">{t('poll.addOption')}</button>
                )}
                <button onClick={submitPoll} className="mt-4 w-full px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] text-white text-xs font-bold transition">{t('poll.create')}</button>
              </div>
            </div>,
            document.body,
          )}

          {discoverOpen && createPortal(
            <div className="fixed inset-0 z-[2147483000] bg-[#241A14]/55 flex items-center justify-center p-4" onClick={() => setDiscoverOpen(false)}>
              <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none max-h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
                  <h3 className="font-bold text-sm text-[#241A14] dark:text-[#F1E8DA] flex items-center gap-2"><Compass className="w-4 h-4 text-[#7C3AED]" /> {t('discover.title')}</h3>
                  <button onClick={() => setDiscoverOpen(false)} className="p-1 text-[#8A7A68] hover:text-[#241A14] dark:hover:text-white"><X className="w-4 h-4" /></button>
                </div>
                {/* Barre de recherche : ne liste que les groupes PUBLICS correspondants. */}
                <div className="px-4 pt-3 pb-1">
                  <div className="relative bg-[#EBE4FB]/80 dark:bg-[#1E1814] rounded-xl flex items-center px-3 py-2 border border-transparent focus-within:border-[#9B78EA]">
                    <Search className="w-4 h-4 text-[#9B78EA] dark:text-[#B8A992] shrink-0 me-2.5" />
                    <input
                      type="text"
                      value={discoverSearch}
                      onChange={(e) => setDiscoverSearch(e.target.value)}
                      placeholder={t('discover.search')}
                      className="w-full bg-transparent text-xs text-[#241A14] dark:text-[#F1E8DA] placeholder-[#8A7A68] border-none outline-none focus:ring-0 p-0"
                    />
                    {discoverSearch && (
                      <button onClick={() => setDiscoverSearch('')} className="ms-2 shrink-0 text-[#8A7A68] hover:text-[#6B5A48] dark:hover:text-[#F1E8DA]" title={t('discover.clear')} aria-label={t('discover.clear')}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {discoverBusy ? (
                    <div className="flex items-center justify-center py-12 text-[#8656E6]"><Loader2 className="w-6 h-6 animate-spin" /></div>
                  ) : discoverError ? (
                    <div className="text-center py-12 px-6 space-y-3">
                      <p className="text-xs text-red-500 leading-relaxed">{discoverError}</p>
                      <button onClick={openDiscover} className="px-4 py-2 rounded-lg text-[11px] font-bold bg-[#7C3AED] text-white hover:bg-[#6A2FCF]">{t('common:retry')}</button>
                    </div>
                  ) : publicGroups.length === 0 ? (
                    <p className="text-center text-xs text-[#8A7A68] py-12 px-6 leading-relaxed">{t('discover.none')}</p>
                  ) : filteredPublicGroups.length === 0 ? (
                    <p className="text-center text-xs text-[#8A7A68] py-12 px-6 leading-relaxed">{t('discover.noMatch', { query: discoverSearch.trim() })}</p>
                  ) : (
                    filteredPublicGroups.map((g) => (
                      <div key={g.id} className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#F5F2FD] dark:bg-black/30 border border-[#ECE7F3] dark:border-[#5626A8]/15">
                        <div className="w-10 h-10 rounded-full bg-[#EBE4FB] dark:bg-[#5626A8]/30 flex items-center justify-center overflow-hidden shrink-0">
                          {g.avatar ? <img src={g.avatar} alt={g.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" /> : <Users className="w-5 h-5 text-[#8656E6]" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">{g.name}</p>
                          <p className="text-[10px] text-[#8A7A68] truncate">{t('memberCount', { count: formatNumber(g.memberCount) })}{g.description ? ` · ${g.description}` : ''}</p>
                        </div>
                        <button
                          type="button"
                          disabled={g.isMember || g.isPending || joiningGroupId === g.id}
                          onClick={() => joinPublicGroup(g.id)}
                          className="shrink-0 px-3 py-1.5 rounded-lg text-[10px] font-bold transition disabled:opacity-50 bg-[#7C3AED] text-white hover:bg-[#6A2FCF] flex items-center gap-1"
                        >
                          {joiningGroupId === g.id ? <Loader2 className="w-3 h-3 animate-spin" /> : g.isMember ? t('discover.joined') : g.isPending ? t('discover.pending') : (g.requireApproval ? t('discover.request') : t('discover.join'))}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>,
            document.body,
          )}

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

          {/* Thread Header (passe SOUS la barre d'etat en plein ecran mobile). */}
          <div className="px-4 py-3 bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-between border-b-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] z-10 shrink-0" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
            <div className="flex items-center space-x-3 min-w-0">
              {/* Back mobile button */}
              <button 
                onClick={closeThread}
                className="h-11 w-11 -ms-2 flex items-center justify-center md:hidden hover:bg-[#F5F2FD] dark:hover:bg-white/10 rounded-full text-[#241A14] dark:text-[#F1E8DA] me-1"
                title={t('backToList')} aria-label={t('backToList')}
              >
                <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
              </button>

              {/* Header profile photo & title representation */}
              {activeGroupId ? (
                // Group Header Style (clic → réglages du groupe)
                <button type="button" onClick={() => setShowGroupSettings(true)} className="flex items-center gap-2 min-w-0 text-start">
                  <div className="w-10 h-10 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center text-[#241A14] font-bold shrink-0 overflow-hidden">
                    {activeGroup?.avatar
                      ? <img src={activeGroup.avatar} alt={activeGroup.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      : <BookOpen className="w-5 h-5" />}
                  </div>
                  <div className="text-start min-w-0">
                    <h4 className="text-base font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-none truncate max-w-[190px]">
                      {activeGroup?.name}
                    </h4>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] font-semibold mt-1 truncate max-w-[190px]">
                      {activeGroupId && groupTyping?.[activeGroupId] ? t('typing', { name: groupTyping[activeGroupId] }) : (activeGroup?.description || t('memberCount', { count: formatNumber(activeGroup?.members.length || 0) }))}
                    </p>
                  </div>
                </button>
              ) : (
                // Direct Solo Chat Header Style
                <>
                  <div className="relative shrink-0">
                    <img
                      src={interlocutor.avatar}
                      alt={interlocutor.username}
                      onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                      className="w-10 h-10 rounded-full object-cover border border-[#ECE7F3] dark:border-[#3A2F27] shrink-0 cursor-pointer hover:border-[#7C3AED]"
                      referrerPolicy="no-referrer"
                    />
                    {onlineUserIds.has(interlocutor.id) && (
                      <span className="absolute bottom-0 end-0 w-2.5 h-2.5 bg-emerald-600 border-2 border-[#FAF8FD] dark:border-[#14100D] rounded-full"></span>
                    )}
                  </div>

                  <div className="text-start min-w-0">
                    <h4
                      onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                      className="text-lg font-serif font-bold tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] leading-none flex items-center cursor-pointer hover:opacity-70 transition"
                    >
                      <span className="truncate max-w-[145px] sm:max-w-[200px]">{interlocutor.username}</span>
                      {interlocutor.isVerified && <VerifiedBadge size="xs" className="ms-1" />}
                    </h4>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] font-semibold mt-1">
                      {onlineUserIds.has(interlocutor.id) ? t('online') : t('offline')}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Quick action tools - NO VIDEO: ONLY AUDIO per user's requests! */}
            <div className="flex items-center space-x-1 text-[#8A7A68] shrink-0">
              {/* Volet infos — DESKTOP xl uniquement (masque en dessous). */}
              <button
                type="button"
                onClick={() => setInfoPaneOpen((v) => !v)}
                className={`hidden xl:inline-flex p-2 rounded-full transition ${infoPaneOpen ? 'bg-[#8656E6]/15 text-[#7C3AED] dark:text-[#B9A2F1]' : 'hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-[#7C3AED] dark:text-[#9B78EA]'}`}
                title={infoPaneOpen ? t('header.hideInfo') : (activeGroupId ? t('header.clubInfo') : t('header.contactInfo'))}
              >
                <Info className="w-4 h-4" />
              </button>
              <button
                type="button"
                className="p-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 rounded-full transition text-[#7C3AED] dark:text-[#9B78EA]"
                title={activeGroupId ? t('header.callClub') : t('header.call')}
                onClick={() => {
                  if (activeGroupId) onStartGroupCall?.(activeGroupId, activeGroup?.members || []);
                  else handleStartCall();
                }}
              >
                <Phone className="w-4 h-4 scale-105" />
              </button>
              <button type="button" aria-label={t('header.options')} onClick={() => setShowConversationMenu(true)} className="p-2 rounded-full text-[#7C3AED] dark:text-[#9B78EA] hover:bg-[#F5F2FD] dark:hover:bg-white/5"><MoreVertical className="w-5 h-5" /></button>
            </div>
          </div>

          {/* BANDEAUX DU CLUB (lecture en direct, ouvrage, message epingle) :
              regroupes derriere une seule barre repliable pour laisser la place
              aux messages sur petit ecran. Choix memorise par appareil. */}
          {activeGroupId && (() => {
            const pinnedCount = activeGroupMessages.filter((m: any) => m.pinned && !m.deletedForEveryone).length;
            const debatedStory = activeGroup?.storyId ? stories.find(st => st.id === activeGroup.storyId) : undefined;
            const summary = [debatedStory ? `📖 ${debatedStory.title}` : '', pinnedCount ? `📌 ${t('club.pinnedCount', { count: formatNumber(pinnedCount) })}` : ''].filter(Boolean).join(' · ') || t('club.live');
            return (
              <button type="button" onClick={toggleClubBanners} aria-expanded={!clubBannersCollapsed} aria-controls="club-banners" className="w-full shrink-0 flex items-center gap-2 px-3 min-h-[36px] text-start bg-[#F5F2FD] dark:bg-[#1E1814] border-b border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA]">
                <span className="text-[11px] font-extrabold shrink-0">{t('header.clubInfo')}</span>
                {clubBannersCollapsed && <span className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] truncate min-w-0 flex-1">{summary}</span>}
                <ChevronDown className={`w-4 h-4 ms-auto shrink-0 transition-transform ${clubBannersCollapsed ? '' : 'rotate-180'}`} />
              </button>
            );
          })()}
          {activeGroupId && !clubBannersCollapsed && <div id="club-banners" className="shrink-0 max-h-[40vh] overflow-y-auto">
          <LiveReadingProgress groupId={activeGroupId} />
          {activeGroupId && activeGroup?.storyId && (() => {
            const story = stories.find(s => s.id === activeGroup.storyId);
            if (!story) return null;
            return (
              <div className="px-4 py-2 bg-[#FAF8FD] dark:bg-[#14100D] border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0 animate-fade-in select-none">
                <div className="flex items-center space-x-3 min-w-0">
                  <img
                    src={story.cover || generateCoverDataUri(story.title)}
                    alt={story.title}
                    className="w-7 h-10 object-cover rounded shadow-[0_2px_10px_rgba(124,58,237,0.10)] border border-[#8656E6]/20 shrink-0"
                    referrerPolicy="no-referrer"
                    onError={(e) => { const img = e.currentTarget; img.onerror = null; img.src = generateCoverDataUri(story.title); }}
                  />
                  <div className="text-start min-w-0">
                    <p className="text-[9px] text-[#6B5A48] dark:text-[#B8A992] leading-tight font-bold">{t('club.debated')}</p>
                    <h5 className="text-xs font-serif font-bold text-[#241A14] dark:text-[#F1E8DA] truncate max-w-[170px] sm:max-w-[320px] md:max-w-[200px] lg:max-w-[350px]">
                      {story.title}
                    </h5>
                    <p className="text-[9px] text-[#7C3AED] dark:text-[#9B78EA] font-bold">{t('club.by', { author: story.authorName })}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openStory(story)}
                  className="px-3 py-1.5 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white rounded-lg text-[10px] font-bold transition-all duration-300 transform active:scale-95 flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('club.read')}</span>
                </button>
              </div>
            );
          })()}

          {/* BANDEAU « MESSAGE ÉPINGLÉ » (groupe) — facon WhatsApp : affiche le
              dernier message epingle, cliquable pour y sauter ; les moderateurs
              peuvent le desepingler. */}
          {activeGroupId && (() => {
            const pinnedMsgs = activeGroupMessages.filter((m: any) => m.pinned && !m.deletedForEveryone);
            if (pinnedMsgs.length === 0) return null;
            const top = pinnedMsgs[pinnedMsgs.length - 1] as any;
            const preview = parseSticker(top.content) ? `🪶 ${t('preview.sticker')}`
              : (top.content || '').startsWith('[🎙️ Note Vocale') ? `🎙️ ${t('preview.voice')}`
              : (top.content || '');
            const jumpTo = () => {
              const el = document.getElementById(`gmsg-${top.id}`);
              if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('ring-2', 'ring-[#8656E6]', 'rounded-2xl'); setTimeout(() => el.classList.remove('ring-2', 'ring-[#8656E6]', 'rounded-2xl'), 1600); }
            };
            return (
              <div className="px-3 py-2 bg-[#FAF8FD] dark:bg-[#14100D] border-b-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] flex items-center gap-2 shrink-0 animate-fade-in select-none">
                <button type="button" onClick={jumpTo} className="flex items-center gap-2 min-w-0 flex-1 text-start">
                  <span className="shrink-0 rounded-md bg-[#EBE4FB] border border-[#ECE7F3] px-1.5 py-0.5 text-sm shadow-[0_2px_12px_rgba(124,58,237,0.08)]">📌</span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-[#241A14] dark:text-[#EBE4FB] leading-none">{pinnedMsgs.length > 1 ? t('club.pinnedMessageCount', { count: formatNumber(pinnedMsgs.length) }) : t('club.pinnedMessage')}</p>
                    <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] truncate leading-snug mt-0.5">{preview}</p>
                  </div>
                </button>
                {isGroupModPlus && (
                  <button type="button" onClick={() => pinGroupMsg(top)} title={t('actions.unpin')} aria-label={t('actions.unpin')} className="shrink-0 h-9 w-9 flex items-center justify-center rounded-full text-[#6B5A48] hover:text-[#241A14] hover:bg-[#F5F2FD] dark:hover:bg-white/10 transition">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })()}
          </div>}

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
            {activeGroupId ? (
              // Group Thread messaging
              activeGroupMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 select-none">
                  <div className="w-16 h-16 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center mb-4 text-[#241A14]">
                    <Users className="w-8 h-8" />
                  </div>
                  <h5 className="font-bold text-[#241A14] dark:text-[#F1E8DA] text-sm">{t('club.emptyTitle')}</h5>
                  <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] max-w-xs mt-1 leading-relaxed">
                    {t('club.emptyDesc')}
                  </p>
                </div>
              ) : (
                activeGroupMessages.map((msg, mi) => {
                  if (deletedForMe.has(msg.id)) return null; // supprimé pour moi
                  const isSentByMe = msg.senderId === currentUser.id;
                  const isVoiceStr = (msg.content || '').startsWith('[🎙️ Note Vocale');
                  const showDate = mi === 0 || !isSameDay(activeGroupMessages[mi - 1]?.date, msg.date);
                  const dateSep = showDate ? <DateSeparator date={msg.date} /> : null;

                  // Message supprimé pour tout le monde.
                  if (msg.deletedForEveryone) {
                    return (
                      <React.Fragment key={msg.id}>{dateSep}
                      <div className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                        <div className="max-w-[80%] px-3 py-1.5 rounded-xl bg-[#EBE4FB]/60 dark:bg-[#3A2F27]/60 text-[#8A7A68] dark:text-[#8A7A68] italic text-xs flex items-center gap-1.5">
                          <Trash2 className="w-3 h-3" /> {t('deleted.this')}
                        </div>
                      </div>
                      </React.Fragment>
                    );
                  }

                  const repliedMsg = msg.replyToId ? activeGroupMessages.find((m) => m.id === msg.replyToId) : null;

                  return (
                    <React.Fragment key={msg.id}>{dateSep}
                    <div
                      id={`gmsg-${msg.id}`}
                      className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in scroll-mt-24`}
                    >
                      <div
                        onTouchStart={() => startLongPress(msg as any)}
                        onTouchEnd={cancelLongPress}
                        onTouchMove={cancelLongPress}
                        onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg as any); }}
                        className={`relative max-w-[85.5%] md:max-w-[75%] px-3.5 py-2 ${
                        isSentByMe
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[1.5px] border-[#5626A8] dark:border-[#B9A2F1]/40 rounded-[20px] rounded-ee-md text-end'
                          : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[20px] rounded-es-md border border-[#ECE7F3] dark:border-[#3A2F27] text-start'
                      }`}>

                        {/* Group member identifier tag top */}
                        {!isSentByMe && (
                          <div className="flex items-center space-x-1 mb-1 border-b border-dashed border-[#D7C9F7] dark:border-[#3A2F27] pb-0.5">
                            <img
                              src={msg.senderAvatar}
                              alt={msg.senderName}
                              className="w-3.5 h-3.5 rounded-full object-cover ring-1 ring-[#9B78EA]/20"
                            />
                            <span className="text-[11px] font-sans font-extrabold text-[#7C3AED] dark:text-[#B9A2F1]">
                              {msg.senderName}
                            </span>
                          </div>
                        )}

                        {/* Citation du message auquel on répond. */}
                        {repliedMsg && (
                          <div className={`mb-1 px-2 py-1 rounded-lg border-s-2 text-start ${isSentByMe ? 'bg-[#FAF8FD]/15 border-[#EBE4FB]' : 'bg-[#F5F2FD] dark:bg-white/5 border-[#7C3AED] dark:border-[#B9A2F1]'}`}>
                            <p className={`text-[9px] font-bold truncate ${isSentByMe ? 'opacity-90' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`}>{repliedMsg.senderId === currentUser.id ? t('you') : repliedMsg.senderName}</p>
                            <p className="text-[10px] opacity-80 truncate">{repliedMsg.deletedForEveryone ? t('deleted.short') : parseSticker(repliedMsg.content) ? `🪶 ${t('preview.sticker')}` : (repliedMsg.content || '').startsWith('[🎙️ Note Vocale') ? `🎙️ ${t('preview.voice')}` : (repliedMsg.content || '').startsWith('[poll]') ? `📊 ${t('poll.badge')}` : maskSpoilers(repliedMsg.content)}</p>
                          </div>
                        )}

                        {/* Indicateur epingle / annonce */}
                        {(msg.pinned || msg.isAnnouncement) && (
                          <div className={"flex items-center gap-1.5 mb-1.5 text-[10px] font-extrabold"}>
                            {msg.isAnnouncement && <span className="inline-block -rotate-3 rounded-md bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-1.5 py-0.5">📣 {t('badges.announcement')}</span>}
                            {msg.pinned && <span className="inline-block rotate-2 rounded-md bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3] px-1.5 py-0.5">📌 {t('badges.pinned')}</span>}
                          </div>
                        )}

                        {/* Content text / Voice / Sticker */}
                        {msg.deletedForEveryone ? (
                          <p className="text-xs italic opacity-70 break-words text-start">{msg.deletedByAdmin ? `🛡️ ${t('deleted.byAdmin')}` : t('deleted.short')}</p>
                        ) : parseSticker(msg.content) ? (
                          isStickerUrl(parseSticker(msg.content)!)
                            ? (isVideoSticker(parseSticker(msg.content)!)
                                ? <video src={parseSticker(msg.content)!} className="w-24 h-24 object-contain rounded-lg" muted loop autoPlay playsInline />
                                : <img src={parseSticker(msg.content)!} alt={t('preview.sticker')} className="w-24 h-24 object-contain" referrerPolicy="no-referrer" />)
                            : <span className="text-5xl leading-none">{parseSticker(msg.content)}</span>
                        ) : isVoiceStr ? (
                          <VoicePlayerMockup
                            durationStr={msg.content.match(/Note Vocale - ([\d:]+)/)?.[1] || '0:05'}
                            isSentByMe={isSentByMe}
                            audioUrl={msg.content.match(/\|(https?:\/\/[^\]]+)\]/)?.[1]}
                          />
                        ) : msg.content.startsWith(CHAT_SHARE_PREFIX) ? <SharedChatContent content={msg.content} stories={stories} onSelectStory={openStory} renderCaption={caption => renderMessageText(caption, true, groupRenderOpts)} /> : parsePollContent(msg.content) ? (
                          (() => { const p = parsePollContent(msg.content)!; return <PollCard messageId={msg.id} question={p.q} options={p.o} />; })()
                        ) : (
                          <p className="text-sm leading-relaxed break-words text-start">
                            {renderMessageText(msg.content, true, groupRenderOpts)}
                          </p>
                        )}

                        <div className={`flex items-center justify-end space-x-1 mt-1 text-[8.5px] font-mono ${
                          isSentByMe ? 'text-[#D7C9F7]' : 'text-[#8A7A68]'
                        }`}>
                          {msg.editedAt && <span className="italic opacity-80">{t('badges.edited')}</span>}
                          <span>
                            {formatDate(msg.date, { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isSentByMe && <MessageTicks isDelivered isRead={groupReadByAll(msg.date)} />}
                        </div>

                        {/* Reactions */}
                        {!msg.deletedForEveryone && Array.isArray(msg.reactions) && msg.reactions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5 justify-start">
                            {msg.reactions.map((r) => {
                              const mine = r.mine || (Array.isArray(r.userIds) && r.userIds.includes(currentUser.id));
                              return (
                                <button
                                  key={r.emoji}
                                  onClick={() => reactGroupMsg(msg.id, r.emoji)}
                                  className={`text-[11px] leading-none px-1.5 py-1 rounded-full font-bold transition ${mine ? 'bg-white/30 dark:bg-white/20 ring-1 ring-white/40' : isSentByMe ? 'bg-black/15' : 'bg-black/10 dark:bg-white/10'}`}
                                >
                                  {r.emoji} {r.count}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                    </React.Fragment>
                  );
                })
              )
            ) : (
              // Direct solo Message thread
              threadMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 select-none">
                  <div className="w-16 h-16 rounded-full bg-[#EBE4FB] border border-[#ECE7F3] flex items-center justify-center mb-4 text-[#241A14]">
                    <MessageSquare className="w-8 h-8" />
                  </div>
                  <h5 className="font-bold text-[#241A14] dark:text-[#F1E8DA] text-sm">{t('direct.emptyTitle')}</h5>
                  <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] max-w-xs mt-1 leading-relaxed">
                    {t('direct.emptyDesc', { name: interlocutor.username })}
                  </p>
                </div>
              ) : (
                threadMessages.map((msg, mi) => {
                  if (deletedForMe.has(msg.id)) return null; // supprimé pour moi
                  const isSentByMe = msg.senderId === currentUser.id;
                  const isVoiceStr = msg.content.startsWith('[🎙️ Note Vocale');
                  const sticker = parseSticker(msg.content);
                  const showDate = mi === 0 || !isSameDay(threadMessages[mi - 1]?.date, msg.date);
                  const dateSep = showDate ? <DateSeparator date={msg.date} /> : null;

                  // Message supprimé pour tout le monde.
                  if (msg.deletedForEveryone) {
                    return (
                      <React.Fragment key={msg.id}>{dateSep}
                      <div className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                        <div className="max-w-[80%] px-3 py-1.5 rounded-xl bg-[#EBE4FB]/60 dark:bg-[#3A2F27]/60 text-[#8A7A68] dark:text-[#8A7A68] italic text-xs flex items-center gap-1.5">
                          <Trash2 className="w-3 h-3" /> {t('deleted.this')}
                        </div>
                      </div>
                      </React.Fragment>
                    );
                  }

                  // Sticker : affichage SANS bulle (grand emoji ou image).
                  if (sticker) {
                    const savable = !isSentByMe && isStickerUrl(sticker) && !customStickers.includes(sticker);
                    return (
                      <React.Fragment key={msg.id}>{dateSep}
                      <div id={`dmsg-${msg.id}`} data-message-id={msg.id} className={`flex flex-col ${isSentByMe ? 'items-end' : 'items-start'} animate-fade-in`}>
                        <div
                          className="relative group"
                          onTouchStart={() => startLongPress(msg)}
                          onTouchEnd={cancelLongPress}
                          onTouchMove={cancelLongPress}
                          onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg); }}
                        >
                          <button type="button" aria-label={t('actions.label')} onClick={() => setActionMsg(msg)} className="absolute -top-2 -end-2 rounded-full p-1 bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] opacity-0 focus:opacity-100 group-hover:opacity-100"><MoreVertical className="w-3 h-3" /></button>
                          {isStickerUrl(sticker)
                            ? (isVideoSticker(sticker)
                                ? <video src={sticker} className="w-28 h-28 object-contain drop-shadow rounded-lg" muted loop autoPlay playsInline />
                                : <img src={sticker} alt={t('preview.sticker')} className="w-28 h-28 object-contain drop-shadow" referrerPolicy="no-referrer" />)
                            : <span className="text-[64px] leading-none">{sticker}</span>}
                          {/* Enregistrer le sticker d'un autre (comme sur WhatsApp). */}
                          {savable && (
                            <button
                              type="button"
                              onClick={() => { addCustomSticker(sticker); setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers()); }}
                              className="absolute -bottom-1 -end-1 bg-[#7C3AED] text-white rounded-full p-1 shadow-[0_2px_10px_rgba(124,58,237,0.10)] active:scale-90 transition"
                              title={t('sticker.save')} aria-label={t('sticker.save')}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 text-[9px] font-mono text-[#8A7A68]">
                          <span>{formatDate(msg.date, { hour: '2-digit', minute: '2-digit' })}</span>
                          {isSentByMe && <MessageTicks isDelivered={msg.isDelivered} isRead={msg.isRead} />}
                        </div>
                        {!!msg.reactions?.length && <div aria-label={t('reactions.label')} className="flex gap-1.5 mt-1">
                          {msg.reactions.map(reaction => <button type="button" key={reaction.emoji} disabled={reactionBusy} aria-label={t('reactions.item', { emoji: reaction.emoji, count: reaction.count })} aria-pressed={!!reaction.userIds?.includes(currentUser.id)} onClick={() => void reactDirectMessage(msg, reaction.emoji)} className="rounded-full border border-[#9B78EA]/30 bg-[#8656E6]/10 px-2 py-0.5 text-xs">{reaction.emoji} {reaction.count}</button>)}
                        </div>}
                      </div>
                      </React.Fragment>
                    );
                  }

                  const repliedMsg = msg.replyToId ? threadMessages.find((m) => m.id === msg.replyToId) || msg.replyTo : null;
                  return (
                    <React.Fragment key={msg.id}>{dateSep}
                    <div id={`dmsg-${msg.id}`} data-message-id={msg.id}
                      className={`group flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in`}
                    >
                      <div
                        onTouchStart={() => startLongPress(msg)}
                        onTouchEnd={cancelLongPress}
                        onTouchMove={cancelLongPress}
                        onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg); }}
                        className={`relative max-w-[80.5%] md:max-w-[70%] px-3 py-2 ${
                        isSentByMe
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[1.5px] border-[#5626A8] dark:border-[#B9A2F1]/40 rounded-[20px] rounded-ee-md'
                          : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[20px] rounded-es-md border border-[#ECE7F3] dark:border-[#3A2F27]'
                      }`}>

                        <button type="button" aria-label={t('actions.label')} onClick={() => setActionMsg(msg)} className="absolute -top-2 -end-2 rounded-full p-1 bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] opacity-0 focus:opacity-100 group-hover:opacity-100"><MoreVertical className="w-3 h-3" /></button>
                        {/* Citation du message auquel on répond. */}
                        {repliedMsg && (
                          <div className={`mb-1 px-2 py-1 rounded-lg border-s-2 text-start ${isSentByMe ? 'bg-[#FAF8FD]/15 border-[#EBE4FB]' : 'bg-[#F5F2FD] dark:bg-white/5 border-[#7C3AED] dark:border-[#B9A2F1]'}`}>
                            <p className={`text-[9px] font-bold truncate ${isSentByMe ? 'opacity-90' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`}>{repliedMsg.senderId === currentUser.id ? t('you') : (interlocutor?.username || t('author'))}</p>
                            <p className="text-[10px] opacity-80 truncate">{messagePreview(repliedMsg)}</p>
                          </div>
                        )}

                        {msg.content.startsWith(CHAT_SHARE_PREFIX) ? <SharedChatContent content={msg.content} stories={stories} onSelectStory={openStory} renderCaption={caption => renderMessageText(caption, true)} /> : isVoiceStr ? (
                          <VoicePlayerMockup
                            durationStr={msg.content.match(/Note Vocale - ([\d:]+)/)?.[1] || '0:05'}
                            isSentByMe={isSentByMe}
                            audioUrl={msg.content.match(/\|(https?:\/\/[^\]]+)\]/)?.[1]}
                          />
                        ) : (
                          <p className="text-sm leading-relaxed break-words pe-1 text-start">
                            {renderMessageText(msg.content, true)}
                          </p>
                        )}

                        <div className={`flex items-center justify-end space-x-1 mt-1 text-[9px] font-mono ${
                          isSentByMe ? 'text-[#D7C9F7]' : 'text-[#8A7A68]'
                        }`}>
                          {msg.editedAt && <span className="italic opacity-80">{t('badges.edited')}</span>}
                          <span>
                            {formatDate(msg.date, { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {isSentByMe && <MessageTicks isDelivered={msg.isDelivered} isRead={msg.isRead} />}
                        </div>

                        {!!msg.reactions?.length && <div aria-label={t('reactions.label')} className="flex flex-wrap gap-1.5 mt-1.5">
                          {msg.reactions.map(reaction => <button type="button" key={reaction.emoji} disabled={reactionBusy} aria-label={t('reactions.item', { emoji: reaction.emoji, count: reaction.count })} aria-pressed={!!reaction.userIds?.includes(currentUser.id)} onClick={() => void reactDirectMessage(msg, reaction.emoji)} className={`rounded-full border px-2 py-0.5 text-xs ${reaction.userIds?.includes(currentUser.id) ? 'border-[#7C3AED] bg-[#F5F2FD] text-[#241A14] dark:bg-[#7C3AED]/25 dark:text-[#F1E8DA]' : 'border-[#ECE7F3] bg-[#FAF8FD] text-[#241A14] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#F1E8DA]'}`}>{reaction.emoji} {reaction.count}</button>)}
                        </div>}
                      </div>
                    </div>
                    </React.Fragment>
                  );
                })
              )
            )}
              {/* Indicateur « enregistre un audio… » (prioritaire) — privé ET groupe */}
              {(partnerRecording || groupRecordingName) && (
                <div className="flex justify-start animate-fade-in mt-1">
                  <div className="bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] rounded-ss-md px-3 py-2 flex items-center gap-1.5 shadow-sm">
                    <Mic className="w-4 h-4 text-red-500 animate-pulse" />
                    <span className="text-[10px] text-[#241A14] dark:text-[#B8A992] italic">
                      {t('voice.partnerRecording', { name: activeGroupId ? groupRecordingName : interlocutor.username })}
                    </span>
                  </div>
                </div>
              )}
              {/* Indicateur « en train d'écrire » (plume qui écrit) — privé ET groupe */}
              {!partnerRecording && !groupRecordingName && (partnerTyping || (activeGroupId && groupTyping?.[activeGroupId])) && (
                <div className="flex justify-start animate-fade-in mt-1">
                  <div className="bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[20px] rounded-ss-md px-3 py-2 flex items-center gap-1.5 shadow-sm">
                    <Feather className="w-4 h-4 text-[#8656E6] dark:text-[#B9A2F1] animate-feather-write" />
                    <span className="text-[10px] text-[#241A14] dark:text-[#B8A992] italic">
                      {t('typing', { name: activeGroupId ? groupTyping?.[activeGroupId] : interlocutor.username })}
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ACTIVE DISCUSSION PANEL CONTROLS FOOTER (au-dessus du home indicator). */}
            <div className="z-10 bg-[#FAF8FD] dark:bg-[#14100D] border-t-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] p-2.5 shrink-0 space-y-2" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}>

              {threadError && <p role="alert" className="text-xs px-2 text-rose-500 dark:text-rose-300">{threadError}</p>}
              <input ref={photoFileRef} aria-label={t('attach.choosePhoto')} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" className="hidden" onChange={event => { void uploadAttachment(event.target.files?.[0] || null, 'photo'); event.target.value = ''; }} />
              <input ref={documentFileRef} aria-label={t('attach.chooseFile')} type="file" accept=".pdf,.epub,.txt,.docx,.odt,.rtf,.md,.csv" className="hidden" onChange={event => { void uploadAttachment(event.target.files?.[0] || null, 'file'); event.target.value = ''; }} />
              {attachmentProgress !== null && <p role="status" className="text-xs text-[#7C3AED] dark:text-[#B9A2F1]">{t('attach.progress', { percent: formatNumber(attachmentProgress / 100, { style: 'percent' }) })}</p>}
              {pendingShare && <div className="flex items-center gap-2 p-2 rounded-xl bg-[#8656E6]/10 text-xs"><BookOpen className="w-4 h-4 shrink-0 text-[#8656E6]" /><span className="flex-1 min-w-0 truncate">{pendingShare.kind === 'book' ? stories.find(book => book.id === pendingShare.storyId)?.title || t('attach.bookToShare') : pendingShare.name} · {t('attach.ready')}</span><button type="button" aria-label={t('attach.remove')} disabled={sendingMessage} onClick={() => setPendingShare(null)}><X className="w-4 h-4" /></button></div>}
              {showAttachments && !composerLocked && <div role="group" aria-label={t('attach.menu')} className="grid grid-cols-3 gap-2 rounded-2xl border border-[#ECE7F3] bg-[#FAF8FD] dark:border-[#3A2F27] dark:bg-[#1E1814] p-2">
                {(!activeGroupId || activeGroup?.allowMedia !== false) && <><button type="button" onClick={() => photoFileRef.current?.click()} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><ImageIcon className="w-5 h-5" />{t('attach.photos')}</button><button type="button" onClick={() => { setShowBookPicker(true); setBookSearch(''); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><BookOpen className="w-5 h-5" />{t('attach.books')}</button><button type="button" onClick={() => documentFileRef.current?.click()} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><FileText className="w-5 h-5" />{t('attach.files')}</button></>}
                <button type="button" aria-pressed={spoilerMode} onClick={() => { setSpoilerMode(value => !value); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><EyeOff className="w-5 h-5" />{t('spoiler.title')}</button>
                <button type="button" onClick={() => { setShowStickers(true); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><Sticker className="w-5 h-5" />{t('sticker.title')}</button>
                {activeGroupId && <button type="button" onClick={() => { setPollDraft({ q: '', options: ['', ''] }); setShowAttachments(false); }} className="p-2 flex flex-col items-center gap-1.5 text-xs text-[#7C3AED] dark:text-[#B9A2F1]"><BarChart3 className="w-5 h-5" />{t('poll.badge')}</button>}
              </div>}

              {/* Demande de message — DESTINATAIRE : accepter / refuser. */}
              {requestPendingForMe && (
                <div className="mb-1 p-3 rounded-2xl bg-[#F5F2FD] dark:bg-[#5626A8]/25 border border-[#8656E6]/25 animate-fade-in">
                  <p className="text-[11px] font-bold text-[#5626A8] dark:text-[#D7C9F7] leading-snug">
                    <Trans t={t} i18nKey="request.wants" values={{ name: interlocutor.username }} components={{ b: <span className="font-bold" /> }} />
                  </p>
                  <p className="text-[10px] text-[#7C3AED]/80 dark:text-[#B9A2F1]/70 mt-0.5 leading-snug">
                    {t('request.acceptHint')}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => onRespondToMessageRequest?.(activeConv!.id, true)}
                      className="flex-1 bg-[#7C3AED] hover:bg-[#6A2FCF] text-white text-[11px] font-bold py-2 rounded-xl transition"
                    >
                      {t('request.accept')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondToMessageRequest?.(activeConv!.id, false)}
                      className="flex-1 bg-[#EBE4FB] dark:bg-[#14100D] hover:bg-[#EBE4FB] dark:hover:bg-white/5 text-[#6B5A48] dark:text-[#B8A992] text-[11px] font-bold py-2 rounded-xl transition"
                    >
                      {t('request.decline')}
                    </button>
                  </div>
                </div>
              )}

              {/* Demande de message — INITIATEUR : quota restant (façon TikTok). */}
              {iAmRequester && reqStatus === 'PENDING' && typeof activeConv?.requestMessagesLeft === 'number' && activeConv.requestMessagesLeft > 0 && (
                <p className="mb-1 text-center text-[10px] font-bold text-[#7C3AED] dark:text-[#9B78EA]">
                  {t('request.quotaLeft', { count: formatNumber(activeConv.requestMessagesLeft) })}
                </p>
              )}

              {/* Sélecteur d'émojis (rendus avec la police native du téléphone) */}
              {showEmojiPicker && !composerLocked && (
                <div className="mb-2 p-2 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_10px_rgba(124,58,237,0.10)] grid grid-cols-8 gap-1 max-h-40 overflow-y-auto animate-fade-in">
                  {EMOJIS.map((emo) => (
                    <button
                      key={emo}
                      type="button"
                      onClick={() => {
                        // Insertion a la position du curseur (repli : fin du texte).
                        const el = messageInputRef.current;
                        const start = el?.selectionStart ?? messageText.length;
                        const end = el?.selectionEnd ?? start;
                        setMessageText((prev) => prev.slice(0, start) + emo + prev.slice(end));
                        requestAnimationFrame(() => { try { el?.setSelectionRange(start + emo.length, start + emo.length); } catch { /* ignore */ } });
                      }}
                      className="text-xl leading-none p-1 rounded-lg hover:bg-[#F5F2FD] dark:hover:bg-white/5 active:scale-90 transition"
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              )}

              {/* Sélecteur de stickers (base + personnalisés) — masqué quand le
                  composer est verrouillé (blocage, droit de poster retiré). */}
              {showStickers && !composerLocked && (
                <div className="mb-2 p-2.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_10px_rgba(124,58,237,0.10)] max-h-56 overflow-y-auto animate-fade-in space-y-2">
                  <input
                    ref={stickerFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleCreateSticker(e.target.files?.[0] || null)}
                  />
                  <input
                    ref={videoStickerFileRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => handleCreateVideoSticker(e.target.files?.[0] || null)}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold text-[#8A7A68]">{t('sticker.title')}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => stickerFileRef.current?.click()}
                        disabled={uploadingSticker}
                        className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#14100D] px-2 py-1 rounded-lg hover:bg-[#F5F2FD] disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" />{uploadingSticker ? t('sending') : t('sticker.image')}
                      </button>
                      <button
                        type="button"
                        onClick={() => videoStickerFileRef.current?.click()}
                        disabled={processingVideoSticker}
                        className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#14100D] px-2 py-1 rounded-lg hover:bg-[#F5F2FD] disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" />{t('sticker.video')}
                      </button>
                    </div>
                  </div>
                  {customStickers.length > 0 && (
                    <div className="grid grid-cols-5 gap-2">
                      {customStickers.map((url) => (
                        <div key={url} className="relative group">
                          <button type="button" onClick={() => sendSticker(url)} className="block w-full aspect-square rounded-xl overflow-hidden bg-[#EBE4FB] dark:bg-[#3A2F27] active:scale-95 transition">
                            {isVideoSticker(url)
                              ? <video src={url} className="w-full h-full object-cover" muted loop autoPlay playsInline />
                              : <img src={url} alt={t('preview.sticker')} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                          </button>
                          <button type="button" onClick={() => { removeCustomSticker(url); setCustomStickers(getCustomStickers()); onSyncStickers?.(getCustomStickers()); }} className="absolute -top-1 -end-1 bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition" title={t('common:delete')} aria-label={t('common:delete')}>
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-6 gap-1.5">
                    {BASE_STICKERS.map((s) => (
                      <button key={s} type="button" onClick={() => sendSticker(s)} className="text-3xl leading-none p-1 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 active:scale-90 transition">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Barre « réponse à » / « modification » au-dessus du champ. */}
              {(replyTo || editingMsg) && (
                <div className="flex items-center gap-2 mb-1.5 px-3 py-2 rounded-xl bg-[#8656E6]/10 border-s-2 border-[#8656E6]">
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-bold text-[#7C3AED] dark:text-[#9B78EA]">{editingMsg ? t('composer.editing') : t('composer.replyingTo')}</p>
                    <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] truncate">
                      {messagePreview((editingMsg || replyTo)!)}
                    </p>
                  </div>
                  <button type="button" onClick={() => { if (editingMsg) setMessageText(''); setReplyTo(null); setEditingMsg(null); }} className="text-[#8A7A68] hover:text-[#6B5A48] shrink-0" aria-label={t('common:cancel')}><X className="w-4 h-4" /></button>
                </div>
              )}

              {/* Sélecteur d'émojis (rendus avec la police native du téléphone) */}
              {/* Bandeau « mode annonce » : bascule pour les admins. */}
              {activeGroupId && isGroupAdminPlus && (
                <button
                  type="button"
                  onClick={() => setAnnounceNext((v) => !v)}
                  className={`mb-1.5 flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${announceNext ? 'bg-[#EBE4FB] text-[#241A14] border border-[#ECE7F3]' : 'bg-[#F5F2FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#B8A992]'}`}
                  title={t('composer.announceTitle')}
                >
                  <Megaphone className="w-3.5 h-3.5 shrink-0" />
                  {announceNext ? t('composer.announceOn') : t('composer.announceOff')}
                </button>
              )}

              {spoilerMode && <p className="text-xs text-[#6B5A48] dark:text-[#B8A992] rounded-full bg-[#F5F2FD] dark:bg-[#1E1814] px-3 py-1 flex items-center gap-2"><EyeOff className="w-4 h-4" />{t('composer.spoilerOn')}<button type="button" aria-label={t('composer.spoilerOff')} onClick={() => setSpoilerMode(false)}><X className="w-3.5 h-3.5" /></button></p>}

              {/* Standard message input bar */}
              {composerLocked ? (
                <div className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#EBE4FB] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#8A7A68] text-[11px] font-bold text-center leading-snug">
                  <Lock className="w-4 h-4 shrink-0" /> <span>{composerLockReason}</span>
                </div>
              ) : (
              <>
              {/* Autocomplétion des MENTIONS @ (groupes). */}
              {mentionActive && activeGroupId && mentionSuggestions.length > 0 && (
                <div className="mb-1.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden max-h-52 overflow-y-auto">
                  {mentionSuggestions.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => applyMention(u.username)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start"
                    >
                      <img src={u.avatar} alt={u.username} className="w-7 h-7 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                      <span className="text-xs font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Autocomplétion des ŒUVRES (#) — groupes uniquement. */}
              {storyTagActive && activeGroupId && storySuggestions.length > 0 && (
                <div className="mb-1.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden max-h-52 overflow-y-auto">
                  {storySuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => applyStoryTag(s)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start"
                    >
                      <img src={s.cover || generateCoverDataUri(s.title)} alt={s.title} className="w-6 h-8 rounded object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">📖 {s.title}</span>
                        <span className="block text-[10px] text-[#8A7A68] truncate">{s.authorName}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <form onSubmit={handleSend} className="flex items-end space-x-1.5">
                {isRecording || uploadingVoice ? (
                  /* Barre d'enregistrement vocal (privé ET groupe). */
                  <div className="flex-1 flex items-center gap-2 bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[16px] px-3 py-2 border-[1.5px] border-[#9B78EA]">
                    <button type="button" onClick={handleDiscardVoiceNote} disabled={uploadingVoice} title={t('common:cancel')} aria-label={t('common:cancel')} className="h-10 w-10 flex items-center justify-center rounded-full text-[#B3261E] dark:text-[#FF8A70] disabled:opacity-40 shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#9B78EA] animate-pulse shrink-0" />
                    <span className="flex-1 text-xs font-semibold text-[#241A14] dark:text-[#F1E8DA]">
                      {uploadingVoice ? t('voice.sending') : t('voice.recording', { time: formatRecordTime(recordingSeconds) })}
                    </span>
                    <button
                      type="button"
                      onClick={handleSendVoiceNote}
                      disabled={uploadingVoice}
                      title={t('voice.send')} aria-label={t('voice.send')}
                      className="bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] h-10 w-10 flex items-center justify-center rounded-full shrink-0 active:scale-95 transition"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button type="button" aria-label={t('attach.add')} aria-expanded={showAttachments} disabled={attachmentProgress !== null || sendingMessage} onClick={() => { setShowAttachments(value => !value); setShowEmojiPicker(false); setShowStickers(false); }} className="h-11 w-11 shrink-0 rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-center disabled:opacity-50"><Plus className="w-6 h-6" /></button>
                    <textarea
                      id="message-input-chat-box"
                      ref={messageInputRef}
                      rows={1}
                      maxLength={2000}
                      placeholder={activeGroupId ? t('composer.placeholderClub') : t('composer.placeholder')}
                      className="flex-1 w-full min-w-0 min-h-[46px] resize-none bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] text-[15px] rounded-[22px] px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] text-[#241A14] dark:text-[#F1E8DA] placeholder-[#6B5A48] dark:placeholder-[#B8A992] leading-relaxed scrollbar-none"
                      value={messageText}
                      disabled={sendingMessage}
                      aria-label={t('composer.label')}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onFocus={() => { setShowEmojiPicker(false); setShowStickers(false); }}
                      onKeyDown={(e) => {
                        // Entrée = envoyer ; Maj+Entrée = nouvelle ligne.
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend(e as any);
                        }
                      }}
                    />

                    <button type="button" aria-label={t('composer.emojis')} onClick={() => { setShowEmojiPicker(value => !value); setShowStickers(false); setShowAttachments(false); }} className="self-center h-11 w-11 flex items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#F5F2FD] dark:hover:bg-white/10 shrink-0"><Smile className="w-5 h-5" /></button>
                    {messageText.trim() || pendingShare || sendingMessage ? (
                      <button
                        id="send-message-chat-btn"
                        type="submit"
                        disabled={sendingMessage || attachmentProgress !== null}
                        aria-label={t('composer.send')}
                        className="disabled:opacity-50 bg-[#9B78EA] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] text-[#241A14] h-11 w-11 rounded-full transition shrink-0 flex items-center justify-center active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                        title={t('common:send')}
                      >
                        {sendingMessage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 shrink-0" />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="bg-[#7C3AED] border border-[#ECE7F3] text-[#FAF8FD] h-11 w-11 rounded-full transition shrink-0 flex items-center justify-center active:scale-95"
                        title={t('voice.record')} aria-label={t('voice.record')}
                      >
                        <Mic className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </>
                )}
              </form>
              </>
              )}

          </div>

        </div>
          );
          return fullscreen ? createPortal(__thread, document.body) : __thread;
        })()}

        {/* THIRD COMPARTMENT: INFO PANE (profil du contact / membres du groupe).
            DESKTOP xl UNIQUEMENT — jamais rendu/visible sous xl (zero impact
            mobile & tablette). */}
        {infoPaneOpen && (activeGroupId || activeConversationId) && (
          <aside className="hidden xl:flex xl:col-span-3 flex-col bg-[#FAF8FD] dark:bg-[#14100D] border-s border-[#ECE7F3] dark:border-[#3A2F27] overflow-y-auto">
            <div className="px-4 py-3 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-[#6B5A48] dark:text-[#8A7A68]">{t('info.title')}</span>
              <button onClick={() => setInfoPaneOpen(false)} className="p-1 text-[#8A7A68] hover:text-[#241A14] dark:hover:text-[#F1E8DA]" title={t('common:close')} aria-label={t('common:close')}><X className="w-4 h-4" /></button>
            </div>

            {activeGroupId ? (
              <div className="p-5 space-y-4 text-center">
                <div className="w-20 h-20 rounded-full bg-[#5626A8]/40 flex items-center justify-center text-[#9B78EA] mx-auto overflow-hidden">
                  {activeGroup?.avatar
                    ? <img src={activeGroup.avatar} alt={activeGroup.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    : <BookOpen className="w-8 h-8" />}
                </div>
                <div>
                  <h3 className="font-serif font-bold text-sm text-[#241A14] dark:text-[#F1E8DA]">{activeGroup?.name}</h3>
                  {activeGroup?.description && <p className="text-[11px] text-[#8A7A68] mt-1 leading-snug">{activeGroup.description}</p>}
                </div>
                <button
                  onClick={() => setShowGroupSettings(true)}
                  className="w-full min-h-[44px] rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD] text-[#241A14] dark:text-[#F1E8DA] text-xs font-bold transition"
                >
                  {t('info.clubSettings')}
                </button>
                <div className="text-start pt-2 border-t border-[#ECE7F3] dark:border-[#3A2F27]">
                  <h4 className="text-[10px] font-bold text-[#8A7A68] mb-2">{t('info.members', { count: formatNumber(activeGroup?.members.length || 0) })}</h4>
                  <div className="space-y-1.5">
                    {(activeGroup?.members || []).map((mid) => {
                      // Annuaire, sinon fiche membre du groupe (roster) : un membre
                      // absent de l'annuaire local ne disparait plus de la liste.
                      const r = activeGroup?.roster?.find((x) => x.userId === mid);
                      const m = mid === currentUser.id
                        ? currentUser
                        : (allUsers.find((u) => u.id === mid)
                          || (r ? ({ id: mid, username: r.username || t('member'), avatar: r.avatar, isVerified: !!r.isVerified } as User) : null));
                      if (!m) return null;
                      return (
                        <button key={mid} onClick={() => onViewProfile?.(m.id)} className="w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start transition">
                          <img src={m.avatar} alt={m.username} className="w-8 h-8 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">
                              {m.username}{m.isVerified && <VerifiedBadge size="xs" />}
                            </span>
                            {activeGroup?.creatorId === m.id && <span className="text-[9px] text-[#8656E6] font-bold">{t('info.creator')}</span>}
                          </span>
                          {onlineUserIds.has(m.id) && <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-4 text-center">
                <div className="relative w-24 h-24 mx-auto">
                  <img src={interlocutor.avatar} alt={interlocutor.username} className="w-24 h-24 rounded-full object-cover ring-4 ring-[#8656E6]/10" referrerPolicy="no-referrer" />
                  {onlineUserIds.has(interlocutor.id) && <span className="absolute bottom-1 end-1 w-4 h-4 bg-green-500 border-2 border-[#FAF8FD] dark:border-[#14100D] rounded-full" />}
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-[#241A14] dark:text-[#F1E8DA] flex items-center justify-center gap-1">
                    {interlocutor.username}{interlocutor.isVerified && <VerifiedBadge size="sm" />}
                  </h3>
                  <p className="text-[11px] text-[#8A7A68] mt-0.5">{onlineUserIds.has(interlocutor.id) ? t('online') : t('offline')}</p>
                </div>
                {interlocutor.bio && <p className="text-[11px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed italic">« {interlocutor.bio} »</p>}
                <button
                  onClick={() => { if (!partnerIsGhost) onViewProfile?.(interlocutor.id); }}
                  className="w-full min-h-[44px] rounded-full bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] hover:bg-[#F5F2FD] text-[#241A14] dark:text-[#F1E8DA] text-xs font-bold transition"
                >
                  {t('info.viewProfile')}
                </button>
              </div>
            )}
          </aside>
        )}

      </div>

      {showConversationMenu && <ConversationMenu name={activeGroup?.name || interlocutor.username} userId={partnerIsGhost || activeGroupId ? undefined : interlocutor.id} blocked={(currentUser.blockedUsers || []).includes(interlocutor.id)} group={!!activeGroupId} onClose={() => setShowConversationMenu(false)} onBackground={() => setShowBgPicker(true)} onProfile={() => activeGroupId ? setShowGroupSettings(true) : onViewProfile?.(interlocutor.id)} onBlock={() => onBlockUser?.(interlocutor.id, !(currentUser.blockedUsers || []).includes(interlocutor.id)) || Promise.resolve(false)} onDelete={async () => { const saved = await onDeleteConversation(activeConversationId); if (saved) { setMobileShowThread(false); setActiveConversationId(''); } return saved; }} />}
      {showBookPicker && createPortal(<div className="fixed inset-0 z-[2147483100] bg-[#241A14]/55 flex items-center justify-center p-4" onClick={() => setShowBookPicker(false)}><section role="dialog" aria-modal="true" aria-label={t('books.title')} onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') setShowBookPicker(false); }} className="w-full max-w-md max-h-[80vh] flex flex-col rounded-[22px] bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] p-4 border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"><div className="flex items-center justify-between mb-3"><h2 className="font-serif font-bold text-lg">{t('books.title')}</h2><button type="button" aria-label={t('books.close')} onClick={() => setShowBookPicker(false)}><X className="w-5 h-5" /></button></div><input autoFocus type="search" aria-label={t('books.search')} value={bookSearch} onChange={event => setBookSearch(event.target.value)} placeholder={t('books.placeholder')} className="rounded-xl bg-[#F5F2FD] dark:bg-[#1E1814] px-3 py-2 text-sm mb-3" /><div className="overflow-y-auto space-y-1">{stories.filter(book => book.status === 'Publié' && `${book.title} ${book.authorName}`.toLocaleLowerCase().includes(bookSearch.toLocaleLowerCase())).map(book => <button type="button" key={book.id} onClick={() => { setPendingShare({ kind: 'book', storyId: book.id }); setShowBookPicker(false); }} className="w-full flex items-center gap-3 text-start p-2 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5"><img src={book.cover || generateCoverDataUri(book.title)} alt="" className="w-9 h-14 rounded object-cover" /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{book.title}</span><span className="text-xs text-[#8A7A68]">{book.authorName}</span></span></button>)}{!stories.some(book => book.status === 'Publié' && `${book.title} ${book.authorName}`.toLocaleLowerCase().includes(bookSearch.toLocaleLowerCase())) && <p className="text-sm text-[#8A7A68] py-6 text-center">{t('books.none')}</p>}</div></section></div>, document.body)}

      {/* POPUP MODAL: WRITE A NEW DIRECT MESSAGE */}
      {isNewChatOpen && createPortal(
        <div
          className="fixed inset-0 bg-[#241A14]/55 dark:bg-black/70 z-[2147483000] flex items-center justify-center p-4"
          onClick={() => setIsNewChatOpen(false)}
        >
          <div
            role="dialog" aria-modal="true" aria-label={t('newChat.title')} onKeyDown={event => { if (event.key === 'Escape') setIsNewChatOpen(false); }}
            className="bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none animate-fade-in text-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-[#241A14] dark:text-[#F1E8DA] flex items-center space-x-1.5">
                <PlusCircle className="w-5 h-5 text-[#7C3AED]" />
                <span>{t('newChat.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewChatOpen(false)}
                aria-label={t('newChat.close')}
                className="p-1 hover:bg-[#EBE4FB] dark:hover:bg-white/5 rounded-full text-[#8A7A68] dark:text-[#B8A992] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <div className="relative bg-[#F5F2FD] dark:bg-[#14100D] rounded-xl flex items-center px-3 py-2">
                <Search className="w-4 h-4 text-[#8A7A68] shrink-0 me-2" />
                <input
                  type="text"
                  autoFocus aria-label={t('newChat.searchLabel')} placeholder={t('newChat.search')}
                  value={authorSearch}
                  onChange={(e) => setAuthorSearch(e.target.value)}
                  className="w-full bg-transparent text-xs text-[#241A14] dark:text-[#F1E8DA] placeholder-[#8A7A68] border-none outline-none focus:ring-0 p-0"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {(() => {
              // On ne propose que les AMIS pour démarrer une discussion — sauf un
              // administrateur, qui peut écrire à n'importe qui.
              // « Ami » = MÊME définition que le profil : abonnement MUTUEL ∪
              // relations d'amitié acceptées (sinon « Mes amis » affichait 0 alors
              // que l'utilisateur a des amis par abonnement mutuel).
              const isAdmin = currentUser.role === 'Administrateur';
              const followers = currentUser.followers || [];
              const following = currentUser.following || [];
              const mutualFollow = following.filter((id) => followers.includes(id));
              const friendSet = new Set<string>([...mutualFollow, ...(friendIds || [])]);
              const eligible = allUsers
                .filter(u => u.id !== currentUser.id)
                .filter(u => isAdmin || friendSet.has(u.id));
              const shown = eligible.filter(u => u.username.toLowerCase().includes(authorSearch.toLowerCase()));
              return (
              <>
              <p className="text-[10px] font-mono font-bold text-[#8A7A68] mb-2">{isAdmin ? t('newChat.users', { count: formatNumber(eligible.length) }) : t('newChat.friends', { count: formatNumber(eligible.length) })}</p>
              {eligible.length === 0 ? (
                <p className="text-[11px] text-[#8A7A68] text-center py-8 px-4 leading-relaxed">{t('newChat.noFriends')}</p>
              ) : shown.length === 0 ? (
                <p className="text-[11px] text-[#8A7A68] text-center py-8">{t('newChat.noResults')}</p>
              ) : shown
                .map((userObj) => (
                  <button
                    key={userObj.id}
                    onClick={() => selectDirectAuthor(userObj.id)}
                    className="w-full flex items-center space-x-3.5 p-3 rounded-2xl hover:bg-[#8656E6]/5 dark:hover:bg-[#5626A8]/15 border border-[#ECE7F3] hover:border-[#7C3AED]/20 text-start transition"
                  >
                    <img
                      src={userObj.avatar}
                      alt={userObj.username}
                      className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-[#7C3AED]/5"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#241A14] dark:text-[#F1E8DA]">{userObj.username}</span>
                      </div>
                      <p className="text-[10px] text-[#8A7A68] truncate mt-0.5">{userObj.bio || t('newChat.noBio')}</p>
                    </div>
                  </button>
                ))
              }
              </>
              );
              })()}
            </div>
          </div>
        </div>, document.body
      )}

      {/* POPUP MODAL: CREATE A READING GROUP */}
      {isNewGroupOpen && createPortal(
        <div
          className="fixed inset-0 bg-[#241A14]/55 dark:bg-black/70 z-[2147483000] flex items-center justify-center p-4"
          onClick={() => setIsNewGroupOpen(false)}
        >
          <div
            role="dialog" aria-modal="true" aria-label={t('newGroup.title')} onKeyDown={event => { if (event.key === 'Escape') setIsNewGroupOpen(false); }}
            className="bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-[22px] w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none animate-fade-in text-start"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#ECE7F3] dark:border-[#3A2F27] flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-[#241A14] dark:text-[#F1E8DA] flex items-center space-x-1.5 select-none">
                <Users className="w-5 h-5 text-[#7C3AED]" />
                <span>{t('newGroup.title')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsNewGroupOpen(false)}
                aria-label={t('newGroup.close')}
                className="p-1 hover:bg-[#EBE4FB] dark:hover:bg-white/5 rounded-full text-[#8A7A68] dark:text-[#B8A992] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.name')}</label>
                <input
                  type="text"
                  required
                  autoFocus aria-label={t('newGroup.name')} placeholder={t('newGroup.namePlaceholder')}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.description')}</label>
                <input
                  type="text"
                  placeholder={t('newGroup.descriptionPlaceholder')}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.story')}</label>
                <select
                  value={newGroupStoryId}
                  onChange={(e) => setNewGroupStoryId(e.target.value)}
                  className="w-full bg-[#F5F2FD] dark:bg-[#14100D] border border-[#ECE7F3] dark:border-[#3A2F27] text-xs text-[#241A14] dark:text-[#F1E8DA] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                >
                  <option value="">{t('newGroup.noStory')}</option>
                  {stories.filter((story, index, all) => story.status === 'Publié' && all.findIndex(other => other.id === story.id) === index).map((story) => (
                    <option key={story.id} value={story.id}>
                      {story.title} ({t('club.by', { author: story.authorName })})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 flex-1 flex flex-col">
                <label className="font-serif text-sm font-bold tracking-[-0.02em] text-[#6B5A48] dark:text-[#B8A992]">{t('newGroup.founders')}</label>
                {(() => {
                  // On ne peut inviter que ses AMIS (comme pour démarrer une
                  // discussion) — sauf un administrateur, qui peut inviter tout
                  // le monde. « Ami » = abonnement MUTUEL ∪ amitiés acceptées.
                  const isAdminGrp = currentUser.role === 'Administrateur';
                  const grpFollowers = currentUser.followers || [];
                  const grpFollowing = currentUser.following || [];
                  const grpMutual = grpFollowing.filter((id) => grpFollowers.includes(id));
                  const grpFriendSet = new Set<string>([...grpMutual, ...(friendIds || [])]);
                  const grpEligible = allUsers
                    .filter(u => u.id !== currentUser.id)
                    .filter(u => isAdminGrp || grpFriendSet.has(u.id));
                  return (
                <div className="bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl p-3 max-h-[170px] overflow-y-auto space-y-1.5">
                  {grpEligible.length === 0 ? (
                    <p className="text-[11px] text-[#8A7A68] text-center py-6 px-3 leading-relaxed">{t('newGroup.noFriends')}</p>
                  ) : grpEligible
                    .map((memberUser) => {
                      const isSelected = groupSelectedMembers.includes(memberUser.id);
                      return (
                        <div 
                          key={memberUser.id}
                          onClick={() => toggleSelectGroupMember(memberUser.id)}
                          className="flex items-center justify-between p-2 rounded-lg hover:bg-[#EBE4FB] dark:hover:bg-white/5 cursor-pointer text-xs"
                        >
                          <div className="flex items-center space-x-2">
                            <img
                              src={memberUser.avatar}
                              alt={memberUser.username}
                              className="w-6 h-6 rounded-full object-cover"
                            />
                            <span className="font-bold text-[#241A14] dark:text-[#F1E8DA]">{memberUser.username}</span>
                          </div>
                          <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                            isSelected 
                              ? 'bg-[#7C3AED] border-[#7C3AED] text-white' 
                              : 'border-[#D7C9F7] dark:border-[#3A2F27]'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 text-white fill-current shrink-0" />}
                          </div>
                        </div>
                      );
                    })
                  }
                </div>
                  );
                })()}
              </div>

              <button
                type="submit"
                disabled={!newGroupName.trim() || creatingGroup}
                className="w-full bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-40 text-white font-bold text-xs py-3 rounded-xl transition duration-150 shadow-[0_2px_10px_rgba(124,58,237,0.10)] shadow-[#8656E6]/10"
              >
                {creatingGroup ? t('newGroup.creating') : t('newGroup.create')}
              </button>
            </form>
          </div>
        </div>, document.body
      )}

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

      {/* MENU D'ACTIONS SUR UN MESSAGE (appui long) — répondre / modifier / supprimer. */}
      {actionMsg && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/50 flex items-end justify-center" onClick={() => setActionMsg(null)}>
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-t-[22px] border-[1.5px] border-b-0 border-[#ECE7F3] dark:border-[#3A2F27] p-2 animate-fade-in" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
            {/* Reactions rapides (groupe) */}
            {(!activeGroupId || activeGroup?.allowReactions !== false) && !actionMsg.deletedForEveryone && (
              <div className="flex items-center justify-around px-3 py-2 mb-1 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
                {(activeGroupId ? GROUP_EMOJIS : CHAT_REACTIONS).map((e) => (
                  <button key={e} disabled={reactionBusy} onClick={() => activeGroupId ? reactGroupMsg(actionMsg.id, e) : void reactDirectMessage(actionMsg, e)} className="text-2xl hover:scale-125 active:scale-95 transition" aria-label={t('reactions.react', { emoji: e })}>{e}</button>
                ))}
              </div>
            )}
            <button onClick={() => startReply(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
              <Send className="w-4 h-4 text-[#7C3AED] -scale-x-100" /><span className="text-sm font-bold">{t('actions.reply')}</span>
            </button>
            {canEdit(actionMsg) && (
              <button onClick={() => startEdit(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
                <Check className="w-4 h-4 text-[#7C3AED]" /><span className="text-sm font-bold">{t('actions.edit')}</span>
              </button>
            )}
            <button onClick={() => deleteForMe(actionMsg.id)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
              <Trash2 className="w-4 h-4 text-[#6B5A48]" /><span className="text-sm font-bold">{t('actions.deleteForMe')}</span>
            </button>
            {canDeleteForEveryone(actionMsg) && (
              <button onClick={() => { if (activeGroupId) onDeleteGroupMessageForEveryone?.(actionMsg.id); else onDeleteMessageForEveryone?.(actionMsg.id); setActionMsg(null); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-red-500/10 text-start">
                <Trash2 className="w-4 h-4 text-red-500" /><span className="text-sm font-bold text-red-500">{t('actions.deleteForEveryone')}</span>
              </button>
            )}
            {/* Moderation de groupe (moderateur / admin / proprietaire) */}
            {activeGroupId && isGroupModPlus && !actionMsg.deletedForEveryone && (
              <button onClick={() => pinGroupMsg(actionMsg)} className="w-full flex items-center gap-3 px-4 py-3 min-h-[44px] rounded-2xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
                <span className="w-4 text-center text-sm">📌</span><span className="text-sm font-bold">{(actionMsg as Message & { pinned?: boolean }).pinned ? t('actions.unpin') : t('actions.pin')}</span>
              </button>
            )}
            {activeGroupId && isGroupModPlus && !actionMsg.deletedForEveryone && actionMsg.senderId !== currentUser.id && (
              <button onClick={() => { if (confirm(t('actions.modDeleteConfirm'))) adminDeleteGroupMsg(actionMsg.id); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-red-500/10 text-start">
                <Trash2 className="w-4 h-4 text-red-500" /><span className="text-sm font-bold text-red-500">{t('actions.modDelete')}</span>
              </button>
            )}
            <button onClick={() => setActionMsg(null)} className="w-full px-4 py-3 mt-1 text-center text-sm font-bold text-[#8A7A68]">{t('common:cancel')}</button>
          </div>
        </div>,
        document.body,
      )}

      {/* MODALE : FOND DE LA DISCUSSION (5 fonds prédéfinis + image perso). */}
      {showBgPicker && createPortal(
        <div className="fixed inset-0 z-[2147483000] bg-black/60 flex items-end sm:items-center justify-center p-4" onClick={() => setShowBgPicker(false)}>
          <div className="w-full max-w-md bg-[#FAF8FD] dark:bg-[#1E1814] rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none p-4" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
            <h3 className="font-serif font-bold text-sm mb-3">{t('bg.title')}</h3>
            <input ref={bgFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleBgUpload(e.target.files?.[0] || null)} />
            <div className="grid grid-cols-3 gap-2.5">
              <button onClick={() => applyChatBg('')} className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-[10px] font-bold text-[#6B5A48] ${!chatBg ? 'border-[#7C3AED]' : 'border-transparent'} bg-[#EBE4FB] dark:bg-[#3A2F27]`}>{t('bg.none')}</button>
              {CHAT_BG_PRESETS.map((p) => (
                <button key={p.id} onClick={() => applyChatBg(p.id)} className={`aspect-square rounded-2xl border-2 ${chatBg === p.id ? 'border-[#7C3AED]' : 'border-transparent'} flex items-end p-1.5`} style={{ background: p.css }}>
                  <span className="text-[8px] font-bold text-[#241A14] bg-white/70 rounded px-1">{p.label}</span>
                </button>
              ))}
              <button onClick={() => bgFileRef.current?.click()} disabled={uploadingBg} className={`aspect-square rounded-2xl border-2 border-dashed border-[#9B78EA] flex flex-col items-center justify-center text-[9px] font-bold text-[#7C3AED] ${chatBg.startsWith('http') ? 'ring-2 ring-[#7C3AED]' : ''}`}>
                <ImageIcon className="w-4 h-4 mb-0.5" />{uploadingBg ? t('sending') : t('bg.myImage')}
              </button>
            </div>
            <button onClick={() => setShowBgPicker(false)} className="mt-4 w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold">{t('common:close')}</button>
          </div>
        </div>,
        document.body,
      )}

      {/* MODALE : ROGNAGE DU STICKER (format carré) — rendue via un portail sur
          document.body afin qu'aucun parent (transform/overflow d'une vue
          animée) ne puisse rogner la modale ni masquer ses boutons. */}
      {stickerCropSrc && createPortal(
        <div className="fixed inset-0 bg-black/80 z-[2147483000] flex flex-col p-4 animate-fade-in" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))', paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}>
          <div className="flex-1 min-h-0 relative max-w-md w-full mx-auto rounded-2xl overflow-hidden bg-[#14100D]">
            <Cropper
              image={stickerCropSrc}
              crop={stickerCrop}
              zoom={stickerZoom}
              aspect={1}
              cropShape="rect"
              showGrid={false}
              onCropChange={setStickerCrop}
              onZoomChange={setStickerZoom}
              onCropComplete={(_, pixels) => setStickerCroppedPixels(pixels)}
            />
          </div>
          <div className="max-w-md w-full mx-auto mt-3 space-y-3 shrink-0">
            <input
              type="range" min={1} max={3} step={0.01}
              value={stickerZoom}
              onChange={(e) => setStickerZoom(Number(e.target.value))}
              className="w-full accent-[#7C3AED]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStickerCropSrc(null)}
                className="flex-1 py-3 rounded-xl bg-[#3A2F27] text-white font-bold text-xs"
              >
                {t('common:cancel')}
              </button>
              <button
                type="button"
                onClick={confirmStickerCrop}
                disabled={uploadingSticker || !stickerCroppedPixels}
                className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] font-extrabold text-sm"
              >
                {uploadingSticker ? t('sticker.creating') : t('sticker.create')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE : STICKER VIDÉO — rognage carré (sur poster) + découpe début/fin. */}
      {videoStickerSrc && createPortal(
        <div className="fixed inset-0 bg-black/85 z-[2147483000] flex flex-col p-4 animate-fade-in" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))', paddingTop: 'calc(1rem + env(safe-area-inset-top))' }}>
          <div className="max-w-md w-full mx-auto flex-1 min-h-0 flex flex-col gap-3">
            <div className="flex items-center justify-between shrink-0">
              <span className="text-white font-bold text-xs">{t('sticker.videoTitle')}</span>
              <span className="text-[10px] text-[#8A7A68]">{t('sticker.videoHint', { max: MAX_STICKER_CLIP })}</span>
            </div>

            {/* Rognage carré sur l'image-poster (1re frame). */}
            <div className="flex-1 min-h-0 relative rounded-2xl overflow-hidden bg-[#14100D]">
              {videoStickerPoster ? (
                <Cropper
                  image={videoStickerPoster}
                  crop={videoStickerCrop}
                  zoom={videoStickerZoom}
                  aspect={1}
                  cropShape="rect"
                  showGrid={false}
                  onCropChange={setVideoStickerCrop}
                  onZoomChange={setVideoStickerZoom}
                  onCropComplete={(_, pixels) => setVideoStickerCroppedPixels(pixels)}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[#8A7A68] text-xs">{t('sticker.preparing')}</div>
              )}
            </div>

            {/* Aperçu animé de la découpe. */}
            <div className="shrink-0 flex items-center gap-3">
              <video
                ref={trimPreviewRef}
                src={videoStickerSrc}
                className="w-16 h-16 rounded-lg object-cover bg-black shrink-0"
                muted
                playsInline
              />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-[#8A7A68] w-10 shrink-0">{t('sticker.start')}</span>
                  <input
                    type="range" min={0} max={Math.max(0.1, videoStickerDuration)} step={0.1}
                    value={videoTrimStart}
                    onChange={(e) => {
                      const s = Math.min(Number(e.target.value), videoTrimEnd - 0.3);
                      setVideoTrimStart(Math.max(0, s));
                      if (videoTrimEnd - s > MAX_STICKER_CLIP) setVideoTrimEnd(s + MAX_STICKER_CLIP);
                    }}
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <span className="text-[9px] font-mono text-[#B8A992] w-8 text-end">{videoTrimStart.toFixed(1)}s</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-[#8A7A68] w-10 shrink-0">{t('sticker.end')}</span>
                  <input
                    type="range" min={0} max={Math.max(0.1, videoStickerDuration)} step={0.1}
                    value={videoTrimEnd}
                    onChange={(e) => {
                      let en = Math.max(Number(e.target.value), videoTrimStart + 0.3);
                      if (en - videoTrimStart > MAX_STICKER_CLIP) en = videoTrimStart + MAX_STICKER_CLIP;
                      setVideoTrimEnd(Math.min(videoStickerDuration || en, en));
                    }}
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <span className="text-[9px] font-mono text-[#B8A992] w-8 text-end">{videoTrimEnd.toFixed(1)}s</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex gap-2">
              <button
                type="button"
                onClick={cancelVideoSticker}
                disabled={processingVideoSticker}
                className="flex-1 py-3 rounded-xl bg-[#3A2F27] text-white font-bold text-xs disabled:opacity-50"
              >
                {t('common:cancel')}
              </button>
              <button
                type="button"
                onClick={confirmVideoSticker}
                disabled={processingVideoSticker || !videoStickerCroppedPixels}
                className="flex-1 min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] disabled:opacity-50 text-[#241A14] font-extrabold text-sm"
              >
                {processingVideoSticker ? t('sticker.creating') : t('sticker.create')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
