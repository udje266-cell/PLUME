import React from 'react';
import { useTranslation } from 'react-i18next';
import { LICENSE_SHORT_NAMES, LICENSE_URLS, normalizeStoryLicense } from '../../utils/storyLicense';

interface LicenseNoticeProps {
  license: unknown;
  author: string;
  date?: string | null;
  className?: string;
}

/** « © 2026 Auteur · Tous droits réservés » ou licence CC avec lien officiel. */
export default function LicenseNotice({ license, author, date, className = '' }: LicenseNoticeProps) {
  const { t } = useTranslation('license');
  const l = normalizeStoryLicense(license);
  const parsed = date ? new Date(date) : new Date();
  const year = Number.isNaN(parsed.getTime()) ? new Date().getFullYear() : parsed.getFullYear();
  const url = LICENSE_URLS[l];
  return (
    <p className={`text-[11px] text-[#6B5A48] dark:text-[#B8A992] ${className}`} data-testid="license-notice">
      {url ? (
        <>
          {`© ${year} ${author} · `}
          <a href={url} target="_blank" rel="noopener noreferrer license" className="underline">{LICENSE_SHORT_NAMES[l]}</a>
        </>
      ) : t('notice.arr', { year, author })}
    </p>
  );
}
