import React from 'react';
import { Sun, Moon, Smartphone, Check } from 'lucide-react';
import type { ThemeMode } from './types';
import { SettingsNote } from './ui';

interface Props {
  mode: ThemeMode;
  onChange?: (mode: ThemeMode) => void;
}

const OPTIONS: { id: ThemeMode; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'light', label: 'Clair', desc: 'Fond crème, idéal le jour', icon: Sun },
  { id: 'dark', label: 'Sombre', desc: 'Repose les yeux le soir', icon: Moon },
  { id: 'system', label: 'Système', desc: 'Suit le réglage de ton appareil', icon: Smartphone },
];

export default function AppearanceSection({ mode, onChange }: Props) {
  return (
    <>
      <div role="radiogroup" aria-label="Thème de l’application" className="rounded-[18px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] divide-y divide-[#ECE7F3] dark:divide-[#3A2F27] overflow-hidden">
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          const selected = mode === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!onChange}
              onClick={() => onChange?.(o.id)}
              className="w-full min-h-[56px] px-4 flex items-center gap-3 text-left hover:bg-[#F5F2FD] dark:hover:bg-[#2A221C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C3AED]"
            >
              <span className="w-9 h-9 rounded-full bg-[#EBE4FB] dark:bg-[#2A221C] text-[#7C3AED] dark:text-[#B9A2F1] flex items-center justify-center"><Icon className="w-[18px] h-[18px]" /></span>
              <span className="flex-1">
                <span className="block text-[15px] font-semibold text-[#241A14] dark:text-[#F1E8DA]">{o.label}</span>
                <span className="block text-[12.5px] text-[#6B5A48] dark:text-[#B8A992]">{o.desc}</span>
              </span>
              {selected && <Check className="w-5 h-5 text-[#7C3AED] dark:text-[#B9A2F1]" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <SettingsNote>Le thème de la liseuse se règle à part, dans Paramètres › Lecture.</SettingsNote>
    </>
  );
}
