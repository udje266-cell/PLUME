import React, { useState } from 'react';
import { BookOpen, Layers, Sparkles, Clock, ChevronDown, Crown, Heart, TrendingUp } from 'lucide-react';
import { GENRES, CATEGORIES, AMBIANCES, FORMATS } from '../../data';

type FilterType = 'genre' | 'category' | 'ambiance' | 'format' | 'language' | 'ranking';

interface DiscoverSectionProps {
  activeFilter: { type: string; value: string } | null;
  onSelect: (type: FilterType, value: string) => void;
}

const RANKINGS = [
  { label: 'Top lectures', value: 'reads', Icon: Crown },
  { label: 'Top favoris', value: 'favorites', Icon: Heart },
  { label: 'Tendances', value: 'trending', Icon: TrendingUp },
];

const GROUPS = [
  { title: 'Genres', type: 'genre' as const, items: GENRES, Icon: BookOpen },
  { title: 'Catégories', type: 'category' as const, items: CATEGORIES, Icon: Layers },
  { title: 'Ambiances', type: 'ambiance' as const, items: AMBIANCES, Icon: Sparkles },
  { title: 'Formats', type: 'format' as const, items: FORMATS, Icon: Clock },
];

const chipBase = 'min-h-[36px] px-3 rounded-full text-[13px] font-medium transition-colors';
const chipIdle = 'bg-[#F5F2FD] text-[#241A14] hover:bg-[#EBE4FB] dark:bg-[#1E1814] dark:text-[#F1E8DA] dark:hover:bg-[#2A221C]';
const chipActive = 'bg-[#7C3AED] text-white dark:bg-[#B9A2F1] dark:text-[#14100D]';

export default function DiscoverSection({ activeFilter, onSelect }: DiscoverSectionProps) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const isActive = (type: string, value: string) => activeFilter?.type === type && activeFilter?.value === value;

  return (
    <div className="px-3">
      <div className="flex flex-wrap gap-2 px-1 pb-2">
        {RANKINGS.map(({ label, value, Icon }) => (
          <button
            key={value}
            id={`ranking-btn-${value}`}
            type="button"
            aria-pressed={isActive('ranking', value)}
            onClick={() => onSelect('ranking', value)}
            className={`${chipBase} inline-flex items-center gap-1.5 ${isActive('ranking', value) ? chipActive : chipIdle}`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {GROUPS.map(({ title, type, items, Icon }) => {
        const expanded = openGroup === type;
        const panelId = `drawer-group-${type}`;
        const selected = activeFilter?.type === type ? activeFilter.value : null;
        return (
          <div key={type}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpenGroup(expanded ? null : type)}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-[15px] text-[#241A14] dark:text-[#F1E8DA] hover:bg-[#F5F2FD] dark:hover:bg-[#1E1814] transition-colors"
            >
              <Icon className="w-[18px] h-[18px] text-[#6B5A48] dark:text-[#B8A992]" aria-hidden />
              <span className="flex-1 text-left">{title}</span>
              {selected && !expanded && (
                <span className="max-w-[90px] truncate text-[12px] text-[#7C3AED] dark:text-[#B9A2F1]">{selected}</span>
              )}
              <ChevronDown className={`w-4 h-4 text-[#9A8F86] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {expanded && (
              <div id={panelId} className="flex flex-wrap gap-1.5 px-3 pt-1 pb-3">
                {items.map((item) => (
                  <button
                    key={item}
                    id={`filter-btn-${type}-${item.replace(/\s+/g, '-')}`}
                    type="button"
                    aria-pressed={isActive(type, item)}
                    onClick={() => onSelect(type, item)}
                    className={`${chipBase} ${isActive(type, item) ? chipActive : chipIdle}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
