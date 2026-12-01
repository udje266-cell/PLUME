import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  PRIVACY_POLICY, PRIVACY_POLICY_INTRO, PRIVACY_POLICY_EFFECTIVE_DATE, PRIVACY_POLICY_VERSION,
} from '../../content/privacyPolicy';

/** Politique de confidentialité avec sommaire cliquable. */
export default function PrivacyPolicySection() {
  const { t } = useTranslation('settings');
  const goTo = (id: string) => {
    const el = document.getElementById(`pp-${id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.focus({ preventScroll: true });
  };
  return (
    <article className="text-[#241A14] dark:text-[#F1E8DA]">
      <p className="text-[12.5px] text-[#9A8F86]">{t('privacyPolicy.meta', { version: PRIVACY_POLICY_VERSION, date: PRIVACY_POLICY_EFFECTIVE_DATE })}</p>
      <p className="mt-2 font-serif text-[16px] leading-relaxed">{PRIVACY_POLICY_INTRO}</p>
      {t('privacyPolicy.frenchOnly') && <p className="mt-2 text-[12.5px] italic text-[#9A8F86]">{t('privacyPolicy.frenchOnly')}</p>}

      <nav aria-label={t('privacyPolicy.toc')} className="mt-5 rounded-[18px] bg-[#F5F2FD] dark:bg-[#1E1814] p-4">
        <h3 className="font-serif text-[17px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] mb-2">{t('privacyPolicy.toc')}</h3>
        <ol className="space-y-0.5">
          {PRIVACY_POLICY.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => goTo(s.id)} className="w-full min-h-[44px] text-start text-[14px] text-[#241A14] dark:text-[#F1E8DA] hover:text-[#7C3AED] dark:hover:text-[#B9A2F1]">
                {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {PRIVACY_POLICY.map((s) => (
        <section key={s.id} id={`pp-${s.id}`} tabIndex={-1} className="mt-7 scroll-mt-4 outline-none" aria-labelledby={`pp-h-${s.id}`}>
          <h3 id={`pp-h-${s.id}`} className="font-serif text-[19px] font-semibold text-[#7C3AED] dark:text-[#B9A2F1] mb-2">{s.title}</h3>
          <div className="space-y-2.5 text-[14.5px] leading-relaxed">
            {s.blocks.map((b, i) => (
              <React.Fragment key={i}>
                {b.h && <h4 className="font-semibold text-[15px] pt-1">{b.h}</h4>}
                {b.p && <p>{b.p}</p>}
                {b.list && (
                  <ul className="list-disc ps-5 space-y-1.5 marker:text-[#B9A2F1]">
                    {b.list.map((item, j) => <li key={j}>{item}</li>)}
                  </ul>
                )}
              </React.Fragment>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}
