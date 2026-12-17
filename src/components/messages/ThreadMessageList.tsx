import SharedChatContent from '../SharedChatContent';
import LegendName from '../LegendName';
import { CHAT_SHARE_PREFIX, parseChatShare } from '../../utils/chatContent';
import { messagePreview } from '../../utils/inbox';
import { formatDate } from '../../i18n/format';
import React from 'react';
import { MessageSquare, Plus, MoreVertical, Users, Trash2, Sticker } from 'lucide-react';
import { Message, User, GroupMessage, Story } from '../../types';
import { getCustomStickers, addCustomSticker, parseSticker, isStickerUrl, isVideoSticker } from '../../utils/stickers';
import { renderMessageText, maskSpoilers, type InlineOpts } from './messageText';
import PollCard, { parsePollContent } from './PollCard';
import { DateSeparator, MessageTicks, isSameDay } from './messageMeta';
import VoicePlayerMockup from './VoicePlayer';
import { useTranslation } from 'react-i18next';
import { swipeReplyHandlers } from './swipeReply';

export interface ThreadMessageListProps {
  activeGroupId: string;
  activeGroupMessages: GroupMessage[];
  deletedForMe: Set<string>;
  currentUser: User;
  startLongPress: (msg: Message) => void;
  cancelLongPress: () => void;
  setActionMsg: React.Dispatch<React.SetStateAction<Message>>;
  stories: Story[];
  openStory: (story: Story) => void;
  groupRenderOpts: InlineOpts;
  groupReadByAll: (msgDate: string) => boolean;
  reactGroupMsg: (id: string, emoji: string) => void;
  threadMessages: Message[];
  interlocutor: User;
  customStickers: string[];
  setCustomStickers: React.Dispatch<React.SetStateAction<string[]>>;
  onSyncStickers: (stickers: string[]) => void;
  reactionBusy: boolean;
  reactDirectMessage: (message: Message, emoji: string) => Promise<void>;
  /** Repondre a un message (glisser la bulle vers la droite). */
  startReply: (msg: Message) => void;
}

/** Message que je viens d'envoyer : il « s'envole » depuis la zone de saisie. */
const JUST_SENT_MS = 2500;
function justSent(msg: { date: string }, mine: boolean): boolean {
  return mine && Date.now() - Date.parse(msg.date) < JUST_SENT_MS;
}

/** Defile jusqu'au message cite et le met brievement en surbrillance. */
function jumpToMessage(prefix: 'dmsg' | 'gmsg', id: string) {
  const el = document.getElementById(`${prefix}-${id}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.remove('plume-msg-flash');
  void el.offsetWidth;
  el.classList.add('plume-msg-flash');
  window.setTimeout(() => el.classList.remove('plume-msg-flash'), 1600);
}

export default function ThreadMessageList({ activeGroupId, activeGroupMessages, deletedForMe, currentUser, startLongPress, cancelLongPress, setActionMsg, stories, openStory, groupRenderOpts, groupReadByAll, reactGroupMsg, threadMessages, interlocutor, customStickers, setCustomStickers, onSyncStickers, reactionBusy, reactDirectMessage, startReply }: ThreadMessageListProps) {
  const { t } = useTranslation('messages');
  const swipe = (msg: Message) => swipeReplyHandlers({ onReply: () => startReply(msg), onLongPressStart: () => startLongPress(msg), onLongPressCancel: cancelLongPress });
  return (
    <>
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
                      <React.Fragment key={msg.clientKey || msg.id}>{dateSep}
                      <div className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in`}>
                        <div className="max-w-[80%] px-3 py-1.5 rounded-xl bg-[#EBE4FB]/60 dark:bg-[#3A2F27]/60 text-[#8A7A68] dark:text-[#8A7A68] italic text-xs flex items-center gap-1.5">
                          <Trash2 className="w-3 h-3" /> {t('deleted.this')}
                        </div>
                      </div>
                      </React.Fragment>
                    );
                  }

                  const repliedMsg = msg.replyToId ? activeGroupMessages.find((m) => m.id === msg.replyToId) : null;
                  // Meme rendu que les messages prives : photo bord a bord, sticker sans bulle, note vocale complete.
                  const plain = !msg.deletedForEveryone && !repliedMsg && !msg.pinned && !msg.isAnnouncement;
                  const gSticker = plain ? parseSticker(msg.content) : null;
                  const gShare = plain && msg.content.startsWith(CHAT_SHARE_PREFIX) ? parseChatShare(msg.content) : null;
                  const gPhoto = gShare?.kind === 'photo';
                  const gBare = (gPhoto && isSentByMe && !gShare?.caption) || !!gSticker;
                  const gTime = (overlay: boolean, inline = false) => (
                    <div className={`flex items-center justify-end space-x-1 text-[8.5px] font-mono ${overlay ? 'absolute bottom-1.5 end-2 text-white drop-shadow' : `${inline ? '' : 'mt-1 '}${isSentByMe ? 'text-[#D7C9F7]' : 'text-[#8A7A68]'}`}`}>
                      {msg.editedAt && <span className="italic opacity-80">{t('badges.edited')}</span>}
                      <span>{formatDate(msg.date, { hour: '2-digit', minute: '2-digit' })}</span>
                      {isSentByMe && <MessageTicks isDelivered isRead={groupReadByAll(msg.date)} />}
                    </div>
                  );

                  return (
                    <React.Fragment key={msg.clientKey || msg.id}>{dateSep}
                    <div
                      id={`gmsg-${msg.id}`}
                      className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'} animate-fade-in scroll-mt-24`}
                    >
                      <div
                        {...swipe(msg as any)}
                        onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg as any); }}
                        className={`plume-swipe-reply relative max-w-[85.5%] md:max-w-[75%] ${gBare ? '!p-0 !border-0 !bg-transparent overflow-visible' : gPhoto ? 'overflow-hidden !p-0 pb-2' : 'px-3.5 py-2'} ${
                        isSentByMe
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[1.5px] border-[#5626A8] dark:border-[#B9A2F1]/40 rounded-[20px] rounded-ee-md text-end'
                          : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[20px] rounded-es-md border border-[#ECE7F3] dark:border-[#3A2F27] text-start'
                      }`}>

                        {/* Group member identifier tag top */}
                        {!isSentByMe && (
                          <div className={`flex items-center space-x-1 mb-1 pb-0.5 ${gSticker ? '' : 'border-b border-dashed border-[#D7C9F7] dark:border-[#3A2F27]'} ${gPhoto ? 'px-2.5 pt-1.5' : ''}`}>
                            <img
                              src={msg.senderAvatar}
                              alt={msg.senderName}
                              className="w-3.5 h-3.5 rounded-full object-cover ring-1 ring-[#9B78EA]/20"
                            />
                            <LegendName userId={msg.senderId} name={msg.senderName} baseClassName="text-[11px] font-sans font-extrabold" className="text-[#7C3AED] dark:text-[#B9A2F1]" />
                          </div>
                        )}

                        {/* Citation du message auquel on répond. */}
                        {repliedMsg && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); jumpToMessage('gmsg', repliedMsg.id); }} aria-label={t('reply.goTo')} className={`block w-full mb-1 px-2 py-1 rounded-lg border-s-2 text-start cursor-pointer active:opacity-70 ${isSentByMe ? 'bg-[#FAF8FD]/15 border-[#EBE4FB]' : 'bg-[#F5F2FD] dark:bg-white/5 border-[#7C3AED] dark:border-[#B9A2F1]'}`}>
                            <p className={`text-[9px] font-bold truncate ${isSentByMe ? 'opacity-90' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`}>{repliedMsg.senderId === currentUser.id ? t('you') : repliedMsg.senderName}</p>
                            <p className="text-[10px] opacity-80 truncate">{repliedMsg.deletedForEveryone ? t('deleted.short') : parseSticker(repliedMsg.content) ? `🪶 ${t('preview.sticker')}` : (repliedMsg.content || '').startsWith('[🎙️ Note Vocale') ? `🎙️ ${t('preview.voice')}` : (repliedMsg.content || '').startsWith('[poll]') ? `📊 ${t('poll.badge')}` : maskSpoilers(repliedMsg.content)}</p>
                          </button>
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
                                ? <video src={parseSticker(msg.content)!} className="w-40 h-40 object-contain rounded-lg" muted loop autoPlay playsInline />
                                : <img src={parseSticker(msg.content)!} alt={t('preview.sticker')} className="w-40 h-40 object-contain" referrerPolicy="no-referrer" />)
                            : <span className="text-[64px] leading-none">{parseSticker(msg.content)}</span>
                        ) : isVoiceStr ? (
                          <VoicePlayerMockup
                            durationStr={msg.content.match(/Note Vocale - ([\d:]+)/)?.[1] || '0:05'}
                            isSentByMe={isSentByMe}
                            audioUrl={msg.content.match(/\|(https?:\/\/[^\]]+)\]/)?.[1]}
                            footer={gTime(false, true)}
                          />
                        ) : msg.content.startsWith(CHAT_SHARE_PREFIX) ? <SharedChatContent content={msg.content} stories={stories} onSelectStory={openStory} renderCaption={caption => renderMessageText(caption, true, groupRenderOpts)} photoOverlay={gPhoto ? gTime(true) : undefined} /> : parsePollContent(msg.content) ? (
                          (() => { const p = parsePollContent(msg.content)!; return <PollCard messageId={msg.id} question={p.q} options={p.o} />; })()
                        ) : (
                          <p className="text-sm leading-[1.35] break-words whitespace-pre-wrap text-start">
                            {renderMessageText(msg.content, true, groupRenderOpts)}
                          </p>
                        )}

                        {gSticker ? (
                          <div className={`flex ${isSentByMe ? 'justify-end' : 'justify-start'}`}>
                            <div className={`mt-1 rounded-full px-2.5 py-1 ${isSentByMe ? 'bg-[#7C3AED]' : 'bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27]'}`}>{gTime(false, true)}</div>
                          </div>
                        ) : !(gPhoto && !gShare?.caption) && !isVoiceStr && <div className={gPhoto ? 'px-2.5' : ''}>{gTime(false)}</div>}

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
                      <React.Fragment key={msg.clientKey || msg.id}>{dateSep}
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
                      <React.Fragment key={msg.clientKey || msg.id}>{dateSep}
                      <div id={`dmsg-${msg.id}`} data-message-id={msg.id} className={`flex flex-col ${isSentByMe ? 'items-end' : 'items-start'} ${justSent(msg, isSentByMe) ? 'plume-msg-sent' : 'animate-fade-in'}`}>
                        <div
                          className="plume-swipe-reply relative group"
                          {...swipe(msg)}
                          onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg); }}
                        >
                          <button type="button" aria-label={t('actions.label')} onClick={() => setActionMsg(msg)} className="absolute -top-2 -end-2 rounded-full p-1 bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] opacity-0 focus:opacity-100 group-hover:opacity-100"><MoreVertical className="w-3 h-3" /></button>
                          {isStickerUrl(sticker)
                            ? (isVideoSticker(sticker)
                                ? <video src={sticker} className="w-40 h-40 object-contain rounded-lg" muted loop autoPlay playsInline />
                                : <img src={sticker} alt={t('preview.sticker')} className="w-40 h-40 object-contain" referrerPolicy="no-referrer" />)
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
                        <div className={`flex items-center gap-1 mt-1 rounded-full px-2.5 py-1 text-[10px] font-mono ${isSentByMe ? 'bg-[#7C3AED] text-[#FAF8FD]' : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#6B5A48] dark:text-[#B8A992] border border-[#ECE7F3] dark:border-[#3A2F27]'}`}>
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
                  // Photo : bulle bord a bord, sans marge ni cadre (comme WhatsApp).
                  const photoShare = msg.content.startsWith(CHAT_SHARE_PREFIX) ? parseChatShare(msg.content) : null;
                  const isPhoto = photoShare?.kind === 'photo' && !repliedMsg;
                  const photoBare = isPhoto && !photoShare?.caption;
                  const timeRow = (overlay: boolean, inline = false) => (
                    <div className={`flex items-center justify-end space-x-1 text-[9px] font-mono ${overlay ? 'absolute bottom-1.5 end-2 text-white drop-shadow' : `${inline ? '' : 'mt-1 '}${isSentByMe ? 'text-[#D7C9F7]' : 'text-[#8A7A68]'}`}`}>
                      {msg.editedAt && <span className="italic opacity-80">{t('badges.edited')}</span>}
                      <span>{formatDate(msg.date, { hour: '2-digit', minute: '2-digit' })}</span>
                      {isSentByMe && <MessageTicks isDelivered={msg.isDelivered} isRead={msg.isRead} />}
                    </div>
                  );
                  return (
                    <React.Fragment key={msg.clientKey || msg.id}>{dateSep}
                    <div id={`dmsg-${msg.id}`} data-message-id={msg.id}
                      className={`group flex ${isSentByMe ? 'justify-end' : 'justify-start'} ${justSent(msg, isSentByMe) ? 'plume-msg-sent' : 'animate-fade-in'}`}
                    >
                      <div
                        {...swipe(msg)}
                        onContextMenu={(e) => { e.preventDefault(); setActionMsg(msg); }}
                        className={`plume-swipe-reply relative max-w-[80.5%] md:max-w-[70%] ${isPhoto ? `overflow-hidden ${photoBare ? '!p-0 !border-0 !bg-transparent' : '!p-0 pb-2'}` : 'px-3 py-2'} ${
                        isSentByMe
                          ? 'bg-[#7C3AED] text-[#FAF8FD] border-[1.5px] border-[#5626A8] dark:border-[#B9A2F1]/40 rounded-[20px] rounded-ee-md'
                          : 'bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[20px] rounded-es-md border border-[#ECE7F3] dark:border-[#3A2F27]'
                      }`}>

                        <button type="button" aria-label={t('actions.label')} onClick={() => setActionMsg(msg)} className="absolute -top-2 -end-2 rounded-full p-1 bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] border border-[#ECE7F3] opacity-0 focus:opacity-100 group-hover:opacity-100"><MoreVertical className="w-3 h-3" /></button>
                        {/* Citation du message auquel on répond. */}
                        {repliedMsg && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); jumpToMessage('dmsg', repliedMsg.id); }} aria-label={t('reply.goTo')} className={`block w-full mb-1 px-2 py-1 rounded-lg border-s-2 text-start cursor-pointer active:opacity-70 ${isSentByMe ? 'bg-[#FAF8FD]/15 border-[#EBE4FB]' : 'bg-[#F5F2FD] dark:bg-white/5 border-[#7C3AED] dark:border-[#B9A2F1]'}`}>
                            <p className={`text-[9px] font-bold truncate ${isSentByMe ? 'opacity-90' : 'text-[#7C3AED] dark:text-[#B9A2F1]'}`}>{repliedMsg.senderId === currentUser.id ? t('you') : (interlocutor?.username || t('author'))}</p>
                            <p className="text-[10px] opacity-80 truncate">{messagePreview(repliedMsg)}</p>
                          </button>
                        )}

                        {msg.content.startsWith(CHAT_SHARE_PREFIX) ? <SharedChatContent content={msg.content} stories={stories} onSelectStory={openStory} renderCaption={caption => renderMessageText(caption, true)} photoOverlay={isPhoto ? timeRow(true) : undefined} /> : isVoiceStr ? (
                          <VoicePlayerMockup
                            durationStr={msg.content.match(/Note Vocale - ([\d:]+)/)?.[1] || '0:05'}
                            isSentByMe={isSentByMe}
                            audioUrl={msg.content.match(/\|(https?:\/\/[^\]]+)\]/)?.[1]}
                            footer={timeRow(false, true)}
                          />
                        ) : (
                          <p className="text-sm leading-[1.35] break-words whitespace-pre-wrap pe-1 text-start">
                            {renderMessageText(msg.content, true)}
                          </p>
                        )}

                        {!photoBare && !isVoiceStr && <div className={isPhoto ? 'px-2.5' : ''}>{timeRow(false)}</div>}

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
    </>
  );
}
