/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { GENRES, CATEGORIES, AMBIANCES, FORMATS } from '../data';
import Logo from './Logo';
import { showToast } from '../utils/native';
import {
  BookOpen,
  Layers,
  Sparkles,
  Clock,
  Crown,
  HelpCircle,
  LogOut,
  X,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

interface LateralMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onFilterSelect: (type: 'genre' | 'category' | 'ambiance' | 'format' | 'language' | 'ranking', value: string) => void;
  activeFilter: { type: string; value: string } | null;
  onLogout: () => void;
}

type CollapsibleSection = 'genre' | 'category' | 'ambiance' | 'format' | 'language';

export default function LateralMenu({
  isOpen,
  onClose,
  onFilterSelect,
  activeFilter,
  onLogout
}: LateralMenuProps) {
  const [openSections, setOpenSections] = useState<Record<CollapsibleSection, boolean>>({
    genre: true,
    category: false,
    ambiance: false,
    format: false,
    language: false
  });

  const toggleSection = (section: CollapsibleSection) => {
    setOpenSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };


  const sections = [
    {
      title: 'Genres',
      icon: <BookOpen className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />,
      items: GENRES,
      type: 'genre' as const
    },
    {
      title: 'Catégories',
      icon: <Layers className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />,
      items: CATEGORIES,
      type: 'category' as const
    },
    {
      title: 'Ambiances',
      icon: <Sparkles className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />,
      items: AMBIANCES,
      type: 'ambiance' as const
    },
    {
      title: 'Formats',
      icon: <Clock className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />,
      items: FORMATS,
      type: 'format' as const
    }
  ];

  return (
    <>
      {/* Background Overlay */}
      {isOpen && (
        <div
          className="absolute inset-0 bg-[#241A14]/50 z-40 transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`absolute inset-y-0 left-0 w-72 bg-[#FAF8FD] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] z-50 transform transition-transform duration-300 ease-in-out overflow-y-auto ${
          isOpen
            ? 'translate-x-0 border-r-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none'
            : '-translate-x-full border-0 shadow-none invisible'
        }`}
        aria-hidden={!isOpen}
      >
        {/* Header / Brand */}
        <div className="flex items-center justify-between px-5 py-5 border-b-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27]">
          <Logo size="md" showText={true} />
          <button
            onClick={onClose}
            aria-label="Fermer le menu"
            className="h-11 w-11 flex items-center justify-center rounded-full border-[1.5px] border-[#ECE7F3] bg-[#F5F2FD] text-[#241A14] hover:bg-[#EBE4FB] dark:border-[#3A2F27] dark:bg-[#1E1814] dark:text-[#F1E8DA] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Filters */}
        <div className="p-4 space-y-6">
          {/* Rankings Quick Filter */}
          <div>
            <div className="flex items-center gap-2 px-3 mb-2 font-serif text-[19px] font-bold tracking-[-0.02em]">
              <Crown className="w-4 h-4 text-[#9B78EA]" />
              <span>Classements</span>
            </div>
            <div className="space-y-1">
              {[
                { name: 'Top Lectures', val: 'reads' },
                { name: 'Top Favoris', val: 'favorites' },
                { name: 'Tendance de la semaine', val: 'trending' }
              ].map((r) => {
                const isSelected = activeFilter?.type === 'ranking' && activeFilter?.value === r.val;
                return (
                  <button
                    key={r.val}
                    id={`ranking-btn-${r.val}`}
                    onClick={() => {
                      onFilterSelect('ranking', r.val);
                      onClose();
                    }}
                    className={`w-full min-h-[44px] text-left px-4 py-2 rounded-full text-[15px] font-semibold transition-all border-[1.5px] ${
                      isSelected
                        ? 'bg-[#7C3AED] text-[#FAF8FD] border-[#ECE7F3]'
                        : 'border-transparent hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]'
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Regular filters */}
          {sections.map((section) => {
            const isOpenSection = openSections[section.type];

            return (
              <div key={section.title} className="space-y-2">
                <button
                  type="button"
                  onClick={() => toggleSection(section.type)}
                  className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[14px] font-serif text-[17px] font-bold tracking-[-0.02em] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition-colors"
                  aria-expanded={isOpenSection}
                >
                  <span className="flex items-center gap-2">
                    {section.icon}
                    <span>{section.title}</span>
                  </span>

                  {isOpenSection ? (
                    <ChevronDown className="w-4 h-4 text-[#6B5A48] dark:text-[#B8A992]" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#6B5A48] dark:text-[#B8A992]" />
                  )}
                </button>

                {isOpenSection && (
                  <div className="space-y-1 pl-1 animate-slide-down">
                    {section.items.map((item) => {
                      const isSelected = activeFilter?.type === section.type && activeFilter?.value === item;

                      return (
                        <button
                          key={item}
                          id={`filter-btn-${section.type}-${item.replace(/\s+/g, '-')}`}
                          onClick={() => {
                            onFilterSelect(section.type, item);
                            onClose();
                          }}
                          className={`w-full min-h-[40px] text-left px-4 py-1.5 rounded-full text-[14px] font-medium transition-all truncate border-[1.5px] ${
                            isSelected
                              ? 'bg-[#EBE4FB] text-[#241A14] border-[#ECE7F3] font-bold'
                              : 'border-transparent text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814]'
                          }`}
                          title={item}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer actions inside the drawer */}
        <div className="p-4 border-t-[1.5px] border-dashed border-[#D7C9F7] dark:border-[#3A2F27] mt-auto bg-[#F5F2FD] dark:bg-[#1E1814]">
          <div className="space-y-1">
            <button
              id="sidebar-help-btn"
              onClick={() => {
                // Avant : appliquait par erreur un filtre « ranking » parasite.
                showToast('Aide : bienvenue sur PLUME ! Pour toute question ou assistance, écrivez directement à l\'équipe depuis la Messagerie (compte vérifié de l\'administrateur) ou consultez les réglages › À propos.');
                onClose();
              }}
              className="flex items-center gap-3 w-full min-h-[44px] px-3 py-2 rounded-full text-[15px] font-semibold text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#14100D] transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-[#6B5A48]" />
              <span>Aide & Support</span>
            </button>
            <button
              id="sidebar-logout-btn"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="flex items-center gap-3 w-full min-h-[44px] px-3 py-2 rounded-full text-[15px] font-bold text-[#B3361A] dark:text-[#FF8A6E] hover:bg-[#FFE1D8] dark:hover:bg-[#3A1E16] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
