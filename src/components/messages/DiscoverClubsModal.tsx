import { formatNumber } from '../../i18n/format';
import React from 'react';
import { createPortal } from 'react-dom';
import { Compass, Loader2, Search, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface DiscoverClubsModalProps {
  discoverOpen: boolean;
  setDiscoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  discoverSearch: string;
  setDiscoverSearch: React.Dispatch<React.SetStateAction<string>>;
  discoverBusy: boolean;
  discoverError: string;
  openDiscover: () => Promise<void>;
  publicGroups: { id: string; name: string; description: string; avatar?: string; memberCount: number; requireApproval: boolean; isMember: boolean; isPending?: boolean; }[];
  filteredPublicGroups: { id: string; name: string; description: string; avatar?: string; memberCount: number; requireApproval: boolean; isMember: boolean; isPending?: boolean; }[];
  joiningGroupId: string;
  joinPublicGroup: (gid: string) => Promise<void>;
}

export default function DiscoverClubsModal({ discoverOpen, setDiscoverOpen, discoverSearch, setDiscoverSearch, discoverBusy, discoverError, openDiscover, publicGroups, filteredPublicGroups, joiningGroupId, joinPublicGroup }: DiscoverClubsModalProps) {
  const { t } = useTranslation('messages');
  return (
    <>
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
    </>
  );
}
