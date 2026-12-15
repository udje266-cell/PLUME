import { useEffect, useState } from 'react';
import LegendName from './LegendName';
import UserFrame from './UserFrame';
import { UserMessageCard } from './shop/MessageCardArt';
import { BookOpen, CheckCheck, ChevronRight, Compass, Feather, Loader2, MessageSquare, PencilLine, Pin, PinOff, Plus, Search, Users, X } from 'lucide-react';
import type { Conversation, ReadingGroup, User } from '../types';
import { authHeaders } from '../utils/auth';
import { formatInboxDate, inboxTimestamp, isIncomingRequest, lastVisibleMessage, messagePreview, normalizeInboxSearch, selectInboxConversations, unreadMessages, type InboxFilter } from '../utils/inbox';
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../i18n/format';
import { VerifiedBadge } from './VerifiedBadge';

type Props = {
  user: User; users: User[]; conversations: Conversation[]; groups: ReadingGroup[];
  activeTab: 'chats' | 'groups'; onChangeTab: (tab: 'chats' | 'groups') => void;
  activeConversationId: string; activeGroupId: string | null;
  hiddenMessages: ReadonlySet<string>; onlineIds: Set<string>; typingIds?: Set<string>;
  groupTyping?: Record<string, string>;
  onSelectConversation: (id: string) => void; onSelectGroup: (id: string) => void;
  onViewProfile?: (id: string) => void; onNewChat: () => void; onNewGroup: () => void; onDiscover: () => void;
  onPinSaved: (id: string, isPinned: boolean, pinnedAt: string | null) => void;
  mentionsMe: (groupId: string, unread: number) => boolean;
};

function Avatar({ name, src, className = 'h-12 w-12' }: { name: string; src?: string; className?: string }) {
  const { t } = useTranslation('messages');
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return <span role="img" aria-label={t('inbox.avatar', { name })} className={`relative shrink-0 flex items-center justify-center overflow-hidden rounded-full bg-[#7C3AED] text-[#FAF8FD] ring-[1.5px] ring-[#241A14] dark:ring-[#3A2F27] ${className}`}>
    <span aria-hidden="true" className="font-serif text-lg font-bold">{name.slice(0, 1).toUpperCase()}</span>
    {src && !failed && <img src={src} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} />}
  </span>;
}

function Badge({ count, label }: { count: number; label: string }) {
  return count > 0 ? <span aria-label={label} className="inline-flex min-w-5 h-5 px-1.5 shrink-0 items-center justify-center rounded-full bg-[#EBE4FB] text-[#241A14] text-[10px] font-extrabold border border-[#ECE7F3]">{count > 99 ? '99+' : count}</span> : null;
}

export default function MessagesInbox(props: Props) {
  const { user, users, conversations, groups, activeTab, onChangeTab, activeConversationId, activeGroupId, hiddenMessages, onlineIds, typingIds, groupTyping, onSelectConversation, onSelectGroup, onViewProfile, onNewChat, onNewGroup, onDiscover, onPinSaved, mentionsMe } = props;
  const { t } = useTranslation('messages');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [pinBusy, setPinBusy] = useState<Set<string>>(new Set());
  const [pinError, setPinError] = useState('');
  const all = selectInboxConversations(conversations, user.id, { activeId: activeConversationId });
  const filtered = selectInboxConversations(conversations, user.id, { query, filter, hidden: hiddenMessages, activeId: activeConversationId });
  const requests = all.filter(conversation => isIncomingRequest(conversation, user.id)).length;
  const unread = activeTab === 'chats' ? all.reduce((sum, conversation) => sum + unreadMessages(conversation), 0) : groups.reduce((sum, group) => sum + unreadMessages(group), 0);
  const pinned = filtered.filter(conversation => conversation.isPinned), regular = filtered.filter(conversation => !conversation.isPinned);
  const search = normalizeInboxSearch(query);
  const filteredGroups = groups.filter(group => (!search || normalizeInboxSearch(`${group.name} ${group.description}`).includes(search)) && (filter !== 'unread' || unreadMessages(group) > 0))
    .sort((a, b) => inboxTimestamp(b.lastMessageDate) - inboxTimestamp(a.lastMessageDate));
  const pinConversation = async (conversation: Conversation) => {
    if (pinBusy.has(conversation.id)) return;
    setPinBusy(previous => new Set(previous).add(conversation.id)); setPinError('');
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(conversation.id)}/pin`, { method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ pinned: !conversation.isPinned }) });
      if (!response.ok) throw new Error('Save failed');
      const saved = await response.json(); onPinSaved(conversation.id, saved.isPinned, saved.pinnedAt);
    } catch { setPinError(t('inbox.pinFailed')); }
    finally { setPinBusy(previous => { const next = new Set(previous); next.delete(conversation.id); return next; }); }
  };
  const renderConversation = (conversation: Conversation) => {
    const participant = conversation.participants.find(partner => partner.id !== user.id);
    const partner = participant?.username ? participant : users.find(other => other.id === participant?.id);
    const name = partner?.username || t('deletedAccount');
    const last = lastVisibleMessage(conversation, hiddenMessages);
    const incoming = isIncomingRequest(conversation, user.id);
    const active = conversation.id === activeConversationId && !activeGroupId;
    return <article key={conversation.id} data-conversation-id={conversation.id} className={`group relative isolate overflow-hidden flex items-center gap-2 sm:gap-3 px-3 py-3 transition-colors ${active ? 'is-active ' : ''}${active ? 'bg-[#EBE4FB] dark:bg-[#7C3AED]/25' : 'hover:bg-[#F5F2FD] dark:hover:bg-white/[0.04]'}`}>
      <UserMessageCard userId={partner?.id} />
      <button type="button" aria-label={t('menu.viewProfile', { name })} disabled={!partner} onClick={() => partner && onViewProfile?.(partner.id)} className="relative shrink-0 rounded-full">
        <UserFrame userId={partner?.id}><Avatar key={partner?.avatar || name} name={name} src={partner?.avatar} /></UserFrame>
        {partner && onlineIds.has(partner.id) && <span aria-label={t('online')} className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-[#FAF8FD] dark:border-[#1E1814] bg-emerald-600" />}
      </button>
      <button type="button" id={`chat-partner-select-${partner?.id || conversation.id}`} aria-label={t('inbox.open', { name })} onClick={() => onSelectConversation(conversation.id)} className="flex-1 min-w-0 text-start py-0.5">
        <span className="flex items-center gap-1.5"><LegendName userId={partner?.id} name={name} baseClassName="truncate font-serif font-bold text-[15px] tracking-[-0.02em]" className="text-[#241A14] dark:text-[#F1E8DA]" />{partner?.isVerified && <VerifiedBadge size="xs" />}</span>
        <span className="plume-mcard-text mt-1 flex items-center gap-1 text-xs text-[#6B5A48] dark:text-[#B8A992] min-w-0">
          {partner && typingIds?.has(partner.id) ? <><Feather className="w-3.5 h-3.5 text-[#7C3AED] animate-feather-write shrink-0" /><span className="text-[#7C3AED] dark:text-[#B9A2F1] italic">{t('inbox.typing')}</span></> : <>
            {last?.senderId === user.id && !last.deletedForEveryone && <CheckCheck className={`w-3.5 h-3.5 shrink-0 ${last.isRead ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#8A7A68]'}`} />}
            <span className="truncate">{last?.senderId === user.id && !last.deletedForEveryone ? t('inbox.youPrefix') : ''}{messagePreview(last)}</span>
          </>}
        </span>
        {conversation.requestStatus === 'PENDING' && <span className="mt-1 inline-block rounded-md bg-[#9B78EA] px-1.5 py-0.5 text-[10px] font-extrabold text-[#241A14]">{incoming ? t('inbox.requestReceived') : t('inbox.requestSent')}</span>}
      </button>
      <div className="plume-mcard-chip shrink-0 flex flex-col items-end gap-1.5">
        <time dateTime={last?.createdAt || last?.date} className="text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992] whitespace-nowrap">{formatInboxDate(last?.createdAt || last?.date)}</time>
        <div className="flex items-center gap-1.5">
          <Badge count={unreadMessages(conversation)} label={t('inbox.unreadCount', { count: formatNumber(unreadMessages(conversation)) })} />
          <button type="button" aria-label={conversation.isPinned ? t('inbox.unpin', { name }) : t('inbox.pin', { name })} aria-pressed={!!conversation.isPinned} disabled={pinBusy.has(conversation.id)} onClick={() => void pinConversation(conversation)} className={`p-1.5 rounded-full hover:bg-[#F5F2FD] dark:hover:bg-white/10 disabled:opacity-50 ${conversation.isPinned ? 'text-[#7C3AED] dark:text-[#B9A2F1]' : 'text-[#8A7A68]'}`}>
            {pinBusy.has(conversation.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : conversation.isPinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </article>;
  };
  const changeTab = (tab: 'chats' | 'groups') => { setQuery(''); setFilter('all'); setPinError(''); onChangeTab(tab); };
  return <section aria-label={t('inbox.label')} className="flex flex-col flex-1 min-h-0 bg-[#FAF8FD] dark:bg-[#14100D]">
    <header className="px-4 pt-4 pb-3 flex items-center gap-3">
      <div className="flex-1 min-w-0"><h1 className="font-serif font-bold text-[34px] md:text-4xl leading-none tracking-[-0.035em] text-[#241A14] dark:text-[#F1E8DA]">{t('inbox.title')}</h1><p className="plume-hand text-xl text-[#9B78EA] mt-1">{t('inbox.tagline')}</p></div>
      <button type="button" onClick={onNewChat} aria-label={t('inbox.start')} className="h-12 w-12 shrink-0 rounded-full bg-[#9B78EA] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] flex items-center justify-center text-[#241A14] hover:brightness-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"><PencilLine className="w-6 h-6" /></button>
    </header>
    <div className="mx-4 my-2 flex items-center gap-2 px-3 py-3 rounded-2xl border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] focus-within:ring-2 focus-within:ring-[#7C3AED]">
      <Search className="w-4 h-4 text-[#6B5A48] dark:text-[#B8A992] shrink-0" />
      <input id="whatsapp-search-input" type="search" aria-label={activeTab === 'chats' ? t('inbox.searchChats') : t('inbox.searchClubs')} placeholder={activeTab === 'chats' ? t('inbox.searchChatsPlaceholder') : t('inbox.searchClubsPlaceholder')} value={query} onChange={event => setQuery(event.target.value)} className="min-w-0 w-full text-sm outline-none bg-transparent text-[#241A14] dark:text-[#F1E8DA] placeholder:text-[#6B5A48] dark:placeholder:text-[#B8A992]" />
      {query && <button type="button" aria-label={t('inbox.clearSearch')} onClick={() => setQuery('')} className="text-[#6B5A48] dark:text-[#B8A992]"><X className="w-4 h-4" /></button>}
    </div>
    <div role="tablist" aria-label={t('inbox.tabs')} className="mx-4 mt-2 p-1 grid grid-cols-2 gap-1 rounded-full bg-[#F5F2FD] dark:bg-[#1E1814]">
      {(['chats', 'groups'] as const).map(tab => <button type="button" role="tab" key={tab} aria-selected={activeTab === tab} onClick={() => changeTab(tab)} className={`flex items-center justify-center gap-1.5 rounded-full px-1 min-h-[44px] text-xs font-bold transition ${activeTab === tab ? 'bg-[#7C3AED] text-[#FAF8FD] border border-[#ECE7F3] dark:border-[#B9A2F1]' : 'text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-white/5'}`}>
        {tab === 'chats' ? <MessageSquare className="h-4 w-4 shrink-0" /> : <Users className="h-4 w-4 shrink-0" />}<span>{tab === 'chats' ? t('inbox.tabChats') : t('inbox.tabClubs', { count: formatNumber(groups.length) })}</span>
      </button>)}
    </div>
    <div role="group" aria-label={t('inbox.filters')} className="flex flex-wrap gap-2 px-4 py-3">
      {(['all', 'unread', ...(activeTab === 'chats' ? ['requests'] : [])] as InboxFilter[]).map(value => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`flex items-center gap-1.5 py-1.5 px-3.5 min-h-[36px] rounded-full border-[1.5px] text-xs font-bold transition ${filter === value ? 'border-[#ECE7F3] bg-[#241A14] text-[#FAF8FD] dark:border-[#F1E8DA] dark:bg-[#F1E8DA] dark:text-[#14100D]' : 'border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] hover:border-[#ECE7F3]'}`}>
        {value === 'all' ? t('inbox.filterAll') : value === 'unread' ? t('inbox.filterUnread') : t('inbox.filterRequests')}{value !== 'all' && <Badge count={value === 'unread' ? unread : requests} label={value === 'unread' ? t('inbox.unreadCount', { count: formatNumber(unread) }) : t('inbox.requestsCount', { count: formatNumber(requests) })} />}
      </button>)}
    </div>
    {pinError && <p role="alert" className="mx-4 mb-2 text-xs font-semibold text-[#B3261E] dark:text-[#FF8A70]">{pinError}</p>}
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-4 pb-4 space-y-4" style={{ WebkitOverflowScrolling: 'touch' }}>
      {activeTab === 'chats' ? <>
        {!!pinned.length && <section aria-label={t('inbox.pinnedLabel')}><h2 className="flex items-center gap-2 text-[20px] font-serif font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] mb-2"><Pin className="w-4 h-4 text-[#9B78EA]" />{t('inbox.pinned')}</h2><div className="rounded-[20px] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none divide-y divide-dashed divide-[#D7C9F7] dark:divide-[#3A2F27] overflow-hidden">{pinned.map(renderConversation)}</div></section>}
        {!!regular.length && <section aria-label={t('inbox.listLabel')}><h2 className="flex items-center gap-2 text-[20px] font-serif font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1] mb-2"><MessageSquare className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{filter === 'requests' ? t('inbox.headingRequests') : filter === 'unread' ? t('inbox.headingUnread') : t('inbox.headingAll')}</h2><div className="rounded-[20px] border-[1.5px] border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] divide-y divide-dashed divide-[#D7C9F7] dark:divide-[#3A2F27] overflow-hidden">{regular.map(renderConversation)}</div></section>}
        {!filtered.length && <div role="status" className="rounded-[20px] border-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD]/60 dark:bg-[#1E1814] text-center px-4 py-7 text-sm text-[#6B5A48] dark:text-[#B8A992]"><MessageSquare className="h-7 w-7 mx-auto mb-2 text-[#8A7A68]" />{query ? t('inbox.emptySearch') : filter === 'unread' ? t('inbox.emptyUnread') : filter === 'requests' ? t('inbox.emptyRequests') : t('inbox.emptyAll')}{filter === 'all' && !query && <button type="button" onClick={onNewChat} className="block mx-auto mt-3 px-4 min-h-[44px] rounded-full bg-[#9B78EA] border border-[#ECE7F3] text-xs font-extrabold text-[#241A14]">{t('inbox.start')}</button>}</div>}
        {filter === 'all' && !query && !!groups.length && <section aria-label={t('inbox.yourClubs')} className="rounded-[22px] border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#F5F2FD] dark:bg-[#1E1814] p-3 space-y-3">
          <h2 className="flex items-center gap-2 text-[20px] font-serif font-bold tracking-[-0.02em] text-[#7C3AED] dark:text-[#B9A2F1]"><BookOpen className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />{groups.length === 1 ? t('inbox.yourClub') : t('inbox.yourClubs')}</h2>
          {groups.slice(0, 2).map(group => <button type="button" key={group.id} aria-label={t('inbox.openClub', { name: group.name })} onClick={() => onSelectGroup(group.id)} className="w-full flex items-center gap-3 text-start rounded-2xl p-2 hover:bg-[#FAF8FD] dark:hover:bg-white/5">
            <span className="flex -space-x-3 shrink-0">{group.members.slice(0, 3).map(id => { const member = users.find(other => other.id === id) || (id === user.id ? user : null); return <Avatar key={id} name={member?.username || t('member')} src={member?.avatar} className="w-8 h-8 border-2 border-[#F5F2FD] dark:border-[#1E1814]" />; })}</span>
            <span className="flex-1 min-w-0"><span className="block font-serif font-bold text-[15px] tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] truncate">{group.name}</span><span className="block text-xs text-[#6B5A48] dark:text-[#B8A992] mt-1 line-clamp-2">{group.description || t('inbox.clubFallback')}</span><span className="mt-2 inline-flex items-center gap-1 text-xs font-bold underline underline-offset-4 text-[#7C3AED] dark:text-[#B9A2F1]">{t('inbox.openClubShort')} <ChevronRight className="w-3 h-3 rtl:rotate-180" /></span></span>
            <Badge count={unreadMessages(group)} label={t('inbox.unreadClub', { count: formatNumber(unreadMessages(group)) })} />
          </button>)}
          {groups.length > 2 && <button type="button" onClick={() => changeTab('groups')} className="min-h-[44px] text-xs font-bold underline underline-offset-4 text-[#7C3AED] dark:text-[#B9A2F1]">{t('inbox.allClubs')} <ChevronRight className="w-3 h-3 inline rtl:rotate-180" /></button>}
        </section>}
      </> : <>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={onNewGroup} className="inline-flex items-center gap-1.5 rounded-full bg-[#9B78EA] border border-[#ECE7F3] shadow-[0_2px_12px_rgba(124,58,237,0.08)] px-4 min-h-[44px] text-xs font-extrabold text-[#241A14]"><Plus className="w-3.5 h-3.5" />{t('inbox.createClub')}</button><button type="button" onClick={onDiscover} className="inline-flex items-center gap-1.5 rounded-full border border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] px-4 min-h-[44px] text-xs font-bold text-[#241A14] dark:text-[#F1E8DA]"><Compass className="w-3.5 h-3.5" />{t('inbox.discover')}</button></div>
        <section aria-label={t('inbox.clubList')} className="space-y-2">
          {filteredGroups.map(group => <button type="button" key={group.id} aria-label={t('inbox.openClub', { name: group.name })} onClick={() => onSelectGroup(group.id)} className={`w-full flex items-center gap-3 p-3 rounded-[20px] border-[1.5px] text-start transition ${activeGroupId === group.id ? 'border-[#ECE7F3] bg-[#EBE4FB] dark:border-[#B9A2F1] dark:bg-[#7C3AED]/25 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none' : 'border-[#D7C9F7] dark:border-[#3A2F27] bg-[#FAF8FD] dark:bg-[#1E1814] hover:border-[#ECE7F3]'}`}>
            {group.avatar ? <Avatar name={group.name} src={group.avatar} /> : <span className="w-12 h-12 shrink-0 flex items-center justify-center rounded-full bg-[#EBE4FB] border border-[#ECE7F3] text-[#241A14]"><BookOpen className="w-6 h-6" /></span>}
            <span className="flex-1 min-w-0"><span className="block font-serif font-bold text-[15px] tracking-[-0.02em] text-[#241A14] dark:text-[#F1E8DA] truncate">{group.name}</span><span className="block truncate text-xs text-[#6B5A48] dark:text-[#B8A992] mt-1">{groupTyping?.[group.id] ? t('typing', { name: groupTyping[group.id] }) : group.lastMessage ? messagePreview({content:group.lastMessage}) : group.description || t('inbox.startChat')}</span><span className="text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992]">{t('memberCount', { count: formatNumber(group.members.length) })}</span></span>
            <span className="flex flex-col items-end gap-1.5 shrink-0"><time className="text-[11px] font-semibold text-[#6B5A48] dark:text-[#B8A992]">{formatInboxDate(group.lastMessageDate)}</time><span className="flex gap-1">{mentionsMe(group.id, unreadMessages(group)) && <span aria-label={t('inbox.mentioned')} className="text-xs font-extrabold text-[#7C3AED] dark:text-[#B9A2F1]">@</span>}<Badge count={unreadMessages(group)} label={t('inbox.unreadClub', { count: formatNumber(unreadMessages(group)) })} /></span></span>
          </button>)}
          {!filteredGroups.length && <p role="status" className="py-7 text-center text-sm text-[#6B5A48] dark:text-[#B8A992]">{query ? t('inbox.emptyClubSearch') : filter === 'unread' ? t('inbox.emptyClubUnread') : t('inbox.emptyClubs')}</p>}
        </section>
      </>}
      <div aria-hidden="true" className="pt-5 pb-2 text-center text-[#8A7A68] dark:text-[#B8A992] select-none"><div className="relative w-24 h-20 mx-auto"><BookOpen className="absolute w-20 h-14 bottom-0 start-0 stroke-1" /><img src="/app-icon.png" alt="" className="absolute end-0 top-0 w-12 h-12 rounded-full opacity-80 -rotate-12" /></div><p className="plume-hand text-lg mt-2 text-[#6B5A48] dark:text-[#B8A992]">{t('inbox.footer')}</p></div>
    </div>
  </section>;
}
