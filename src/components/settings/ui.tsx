import React from 'react';

/** Carte de réglages (surface douce, filets fins). */
export function SettingsCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[18px] bg-white dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] p-4 ${className}`}>
      {children}
    </div>
  );
}

export function SettingsNote({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] text-[#6B5A48] dark:text-[#B8A992] leading-relaxed">{children}</p>;
}
