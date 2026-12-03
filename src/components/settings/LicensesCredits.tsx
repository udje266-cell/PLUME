// Parametres > A propos : « Licences et credits » (titres traduits, mentions en anglais).

import { useTranslation } from 'react-i18next';
import { SOFTWARE_CREDITS, VOICE_CREDITS, type Credit } from '../../content/licenses';
import { SettingsCard } from './ui';

function CreditItem({ credit }: { credit: Credit }) {
  return (
    <li className="text-[12px] leading-relaxed" lang="en">
      <span className="font-bold">{credit.name}</span> — {credit.author}.{' '}
      <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline text-[#7C3AED] dark:text-[#B9A2F1]">{credit.license}</a>
      {' · '}
      <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline text-[#7C3AED] dark:text-[#B9A2F1]">source</a>
      {credit.note && <span className="block text-[11px] text-[#8A7A6A]">{credit.note}</span>}
    </li>
  );
}

export default function LicensesCredits() {
  const { t } = useTranslation('settings');
  return (
    <SettingsCard>
      <section aria-labelledby="licenses-title" className="space-y-3" data-testid="licenses-credits">
        <h2 id="licenses-title" className="font-serif text-lg font-semibold text-[#7C3AED] dark:text-[#B9A2F1]">{t('about.licenses.title')}</h2>
        <h3 className="text-[11px] font-bold uppercase tracking-wider font-mono text-[#6B5A48]">{t('about.licenses.software')}</h3>
        <ul className="space-y-2">{SOFTWARE_CREDITS.map((c) => <CreditItem key={c.id} credit={c} />)}</ul>
        <h3 className="text-[11px] font-bold uppercase tracking-wider font-mono text-[#6B5A48]">{t('about.licenses.voices')}</h3>
        <ul className="space-y-2">{VOICE_CREDITS.map((c) => <CreditItem key={c.id} credit={c} />)}</ul>
        <a href="/licenses.html" target="_blank" rel="noopener noreferrer" className="inline-block text-[12px] font-semibold underline text-[#7C3AED] dark:text-[#B9A2F1]">{t('about.licenses.fullPage')}</a>
      </section>
    </SettingsCard>
  );
}
