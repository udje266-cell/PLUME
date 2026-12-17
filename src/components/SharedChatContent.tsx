import { useState, type ReactNode } from 'react';
import ImageViewer from './messages/ImageViewer';
import { ArrowRight, BookOpen, Download, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Story } from '../types';
import { formatNumber } from '../i18n/format';
import { parseChatShare } from '../utils/chatContent';
import { generateCoverDataUri } from '../utils/coverImage';

export default function SharedChatContent({ content, stories, onSelectStory, renderCaption, photoOverlay }: {
  content: string; stories: Story[]; onSelectStory: (story: Story) => void; renderCaption: (text: string) => ReactNode;
  /** Photo bord a bord (style WhatsApp) : heure et coches posees sur l'image. */
  photoOverlay?: ReactNode;
}) {
  const { t } = useTranslation('messages');
  const [viewing, setViewing] = useState(false);
  const share = parseChatShare(content);
  if (!share) return <p className="text-sm italic">{t('share.unavailable')}</p>;
  const story = share.kind === 'book' ? stories.find(book => book.id === share.storyId && book.status === 'Publié') : null;
  return <div className={`min-w-0 ${photoOverlay !== undefined && share.kind === 'photo' ? 'space-y-0' : 'space-y-2'}`}>
    {share.kind === 'book' ? !story ? <div className="flex items-center gap-2 p-3 text-sm"><BookOpen className="w-5 h-5" />{t('share.bookUnavailable')}</div> : <section aria-label={t('share.bookLabel', { title: story.title })} className="rounded-[20px] -rotate-1 border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-white dark:bg-[#1E1814] p-3 text-[#241A14] dark:text-[#F1E8DA] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none">
      <div className="flex gap-3"><img src={story.cover || generateCoverDataUri(story.title)} alt={t('share.cover', { title: story.title })} className="w-20 sm:w-24 h-32 sm:h-36 rounded-[6px] object-cover shrink-0 rotate-1 border border-[#ECE7F3]/40 shadow-[0_2px_12px_rgba(124,58,237,0.08)]" onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = generateCoverDataUri(story.title); }} />
        <div className="min-w-0 flex-1"><h3 className="font-serif text-base font-bold tracking-[-0.02em] leading-snug break-words">{story.title}</h3><p className="mt-1 text-xs font-semibold text-[#6B5A48] dark:text-[#B8A992]">{story.authorName}</p><p className="mt-1.5 inline-block rotate-2 rounded-xl bg-[#EBE4FB] px-1.5 py-0.5 text-[11px] font-extrabold text-[#7C3AED]">{(Array.isArray(story.genres) && story.genres.length ? story.genres[0] : story.genre)}</p><p className="mt-2 text-xs text-[#6B5A48] dark:text-[#B8A992] line-clamp-3">{story.description}</p></div>
      </div><button type="button" onClick={() => onSelectStory(story)} className="mt-3 pt-2 min-h-[44px] border-t border-dashed border-[#D7C9F7] dark:border-[#3A2F27] w-full flex items-center justify-end gap-2 text-xs font-extrabold underline underline-offset-4 text-[#7C3AED] dark:text-[#B9A2F1]">{t('share.viewBook')}<ArrowRight className="w-4 h-4 rtl:rotate-180" /></button>
    </section> : share.kind === 'photo' ? <button type="button" onClick={() => setViewing(true)} aria-label={t('share.openPhoto', { name: share.name })} className="relative block w-full">
      <img src={share.url} alt={share.name} loading="lazy" className={photoOverlay !== undefined ? 'block w-full max-h-[420px] min-w-[180px] object-cover' : 'max-h-80 w-full max-w-sm rounded-[14px] object-contain'} />
      {photoOverlay !== undefined && !share.caption && <span className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/45 to-transparent" />}
      {!share.caption && photoOverlay}
    </button> : <a href={share.url} download={share.name} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-[14px] border-[1.5px] border-current/40 p-3 hover:bg-black/5" aria-label={t('share.download', { name: share.name })}>
      <FileText className="h-7 w-7 shrink-0" /><span className="min-w-0 flex-1"><span className="block text-xs font-semibold break-all">{share.name}</span><span className="text-[11px] opacity-70">{share.size < 1024 ? t('share.bytes', { size: formatNumber(share.size) }) : t('share.kilobytes', { size: formatNumber(Math.ceil(share.size / 1024)) })}</span></span><Download className="h-4 w-4 shrink-0" />
    </a>}
    {share.caption && <div className={`text-sm leading-relaxed break-words ${photoOverlay !== undefined ? 'px-2.5 pt-1' : ''}`}>{renderCaption(share.caption)}</div>}
    {viewing && share.kind === 'photo' && <ImageViewer src={share.url} alt={share.name} onClose={() => setViewing(false)} />}
  </div>;
}
