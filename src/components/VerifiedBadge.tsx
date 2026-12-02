import React from 'react';
import { useTranslation } from 'react-i18next';

interface VerifiedBadgeProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tooltipText?: string;
}

export function VerifiedBadge({ 
  className = '', 
  size = 'md', 
  tooltipText,
}: VerifiedBadgeProps) {
  const { t } = useTranslation('misc');
  // Twitter / X verified badge SVG styling
  // Standard blue is #1d9bf0 (Twitter primary blue)
  const sizeClasses = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-4.5 h-4.5',
    lg: 'w-5.5 h-5.5',
  };

  return (
    <div
      tabIndex={0}
      title={tooltipText ?? t('verified.tooltip')}
      className={`relative group inline-flex items-center justify-center cursor-help select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/50 rounded-full ${className}`}
    >
      <svg 
        viewBox="0 0 24 24" 
        className={`${sizeClasses[size]} text-[#7C3AED] dark:text-[#B9A2F1] fill-current shrink-0`}
        role="img"
        aria-label={t('verified.label')}
      >
        <g>
          <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.99-3.818-3.99-.48 0-.94.1-1.348.27C14.825 2.515 13.512 1.5 12 1.5s-2.825 1.015-3.422 2.28c-.407-.17-.867-.27-1.348-.27-2.108 0-3.818 1.78-3.818 3.99 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.58.875 2.95 2.148 3.6-.154.435-.238.905-.238 1.4 0 2.21 1.71 3.99 3.818 3.99.48 0 .94-.1 1.348-.27.597 1.265 1.91 2.28 3.422 2.28s2.825-1.015 3.422-2.28c.407.17.867.27 1.348.27 2.108 0 3.818-1.78 3.818-3.99 0-.495-.084-.965-.238-1.4 1.273-.65 2.148-2.02 2.148-3.6zm-12.5 4l-4.25-4.25 1.4-1.4 2.85 2.85 6.85-6.85 1.4 1.4-8.25 8.25z" />
        </g>
      </svg>
      
      {/* Tooltip to match Twitter/X professional verification card */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 hidden group-hover:block group-focus:block z-50 bg-[#14100D] text-[11px] text-[#EDE6DC] p-2.5 rounded-xl shadow-[0_4px_16px_rgba(124,58,237,0.12)] border border-[#7C3AED]/40 leading-normal text-center select-none animate-fade-in font-sans">
        <div className="font-bold text-white mb-1 flex items-center justify-center gap-1">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-[#B9A2F1] fill-current" aria-hidden="true">
            <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.99-3.818-3.99-.48 0-.94.1-1.348.27C14.825 2.515 13.512 1.5 12 1.5s-2.825 1.015-3.422 2.28c-.407-.17-.867-.27-1.348-.27-2.108 0-3.818 1.78-3.818 3.99 0 .495.084.965.238 1.4-1.273.65-2.148 2.02-2.148 3.6 0 1.58.875 2.95 2.148 3.6-.154.435-.238.905-.238 1.4 0 2.21 1.71 3.99 3.818 3.99.48 0 .94-.1 1.348-.27.597 1.265 1.91 2.28 3.422 2.28s2.825-1.015 3.422-2.28c.407.17.867.27 1.348.27 2.108 0 3.818-1.78 3.818-3.99 0-.495-.084-.965-.238-1.4 1.273-.65 2.148-2.02 2.148-3.6zm-12.5 4l-4.25-4.25 1.4-1.4 2.85 2.85 6.85-6.85 1.4 1.4-8.25 8.25z" />
          </svg>
          {t('verified.title')}
        </div>
        {tooltipText ?? t('verified.tooltip')}
        <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-[#14100D] rotate-45 border-r border-b border-[#7C3AED]/40 -mt-1" />
      </div>
    </div>
  );
}
