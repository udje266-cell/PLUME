import { type ChatShare } from '../../utils/chatContent';
import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Story } from '../../types';
import { generateCoverDataUri } from '../../utils/coverImage';
import { useTranslation } from 'react-i18next';

export interface BookPickerModalProps {
  showBookPicker: boolean;
  setShowBookPicker: React.Dispatch<React.SetStateAction<boolean>>;
  bookSearch: string;
  setBookSearch: React.Dispatch<React.SetStateAction<string>>;
  stories: Story[];
  setPendingShare: React.Dispatch<React.SetStateAction<ChatShare>>;
}

export default function BookPickerModal({ showBookPicker, setShowBookPicker, bookSearch, setBookSearch, stories, setPendingShare }: BookPickerModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      {showBookPicker && createPortal(<div className="fixed inset-0 z-[2147483100] bg-[#241A14]/55 flex items-center justify-center p-4" onClick={() => setShowBookPicker(false)}><section role="dialog" aria-modal="true" aria-label={t('books.title')} onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') setShowBookPicker(false); }} className="w-full max-w-md max-h-[80vh] flex flex-col rounded-[22px] bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] p-4 border border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none"><div className="flex items-center justify-between mb-3"><h2 className="font-serif font-bold text-lg">{t('books.title')}</h2><button type="button" aria-label={t('books.close')} onClick={() => setShowBookPicker(false)}><X className="w-5 h-5" /></button></div><input autoFocus type="search" aria-label={t('books.search')} value={bookSearch} onChange={event => setBookSearch(event.target.value)} placeholder={t('books.placeholder')} className="rounded-xl bg-[#F5F2FD] dark:bg-[#1E1814] px-3 py-2 text-sm mb-3" /><div className="overflow-y-auto space-y-1">{stories.filter(book => book.status === 'Publié' && `${book.title} ${book.authorName}`.toLocaleLowerCase().includes(bookSearch.toLocaleLowerCase())).map(book => <button type="button" key={book.id} onClick={() => { setPendingShare({ kind: 'book', storyId: book.id }); setShowBookPicker(false); }} className="w-full flex items-center gap-3 text-start p-2 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5"><img src={book.cover || generateCoverDataUri(book.title)} alt="" className="w-9 h-14 rounded object-cover" /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{book.title}</span><span className="text-xs text-[#8A7A68]">{book.authorName}</span></span></button>)}{!stories.some(book => book.status === 'Publié' && `${book.title} ${book.authorName}`.toLocaleLowerCase().includes(bookSearch.toLocaleLowerCase())) && <p className="text-sm text-[#8A7A68] py-6 text-center">{t('books.none')}</p>}</div></section></div>, document.body)}
    </>
  );
}
