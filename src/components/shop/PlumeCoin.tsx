/** Piece « Plume » (monnaie de la boutique). */
export function PlumeCoin({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#7C3AED" />
      <path d="M21 7 C13 9 10 15 9.5 23 L11.5 23 C12 19 13 16 15 14 C14 17 14 19 14.5 21 C19 19 22 14 21 7Z" fill="#fff" />
      <path d="M9 25 L13 18" stroke="#FDE68A" strokeWidth="1.6" />
    </svg>
  );
}
