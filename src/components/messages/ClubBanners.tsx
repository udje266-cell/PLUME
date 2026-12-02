import LiveReadingProgress from '../LiveReadingProgress';
import { formatNumber } from '../../i18n/format';
import { ChevronDown, X, BookOpen } from 'lucide-react';
import { ReadingGroup, GroupMessage, Story } from '../../types';
import { parseSticker } from '../../utils/stickers';
import { generateCoverDataUri } from '../../utils/coverImage';
import { useTranslation } from 'react-i18next';

export interface ClubBannersProps {
  activeGroupId: string;
  activeGroupMessages: GroupMessage[];
  activeGroup: ReadingGroup;
  stories: Story[];
  toggleClubBanners: () => void;
  clubBannersCollapsed: boolean;
  openStory: (story: Story) => void;
  isGroupModPlus: boolean;
  pinGroupMsg: (m: any) => void;
}

export default function ClubBanners({ activeGroupId, activeGroupMessages, activeGroup, stories, toggleClubBanners, clubBannersCollapsed, openStory, isGroupModPlus, pinGroupMsg }: ClubBannersProps) {
  const { t } = useTranslation('messages');
  return (
    <>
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
    </>
  );
}
