import React from 'react';
import { SettingsCard, SettingsNote } from './ui';

export default function TermsSection() {
  return (
    <>
      <SettingsCard>
        <p className="font-serif text-[15px] leading-relaxed text-[#241A14] dark:text-[#F1E8DA]">
          Bienvenue sur Plume. En utilisant notre service de distribution d'histoires littéraires, vous acceptez de ne pas distribuer de plagiat, de respecter le droit d'auteur des créateurs et d'agir avec correction et courtoisie dans les fils de critique. Toute œuvre enfreignant nos règles éditoriales sera modérée sans préavis.
        </p>
      </SettingsCard>
      <SettingsNote>
        Version complète : <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] dark:text-[#B9A2F1] underline">conditions d’utilisation</a>.
      </SettingsNote>
    </>
  );
}
