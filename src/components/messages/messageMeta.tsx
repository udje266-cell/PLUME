import { Feather } from 'lucide-react';
import i18n from '../../i18n';
import { formatDate } from '../../i18n/format';

/**
 * Accusés de lecture « façon plume » (style WhatsApp) :
 *   • 1 plume blanche  → message envoyé
 *   • 2 plumes blanches → message remis (reçu sur l'appareil)
 *   • 1 plume violette  → message lu
 * Avec une petite animation amusante à l'apparition de chaque état.
 */
// Étiquette de séparateur de date (style Telegram) : Aujourd'hui / Hier / date.
export function daySeparatorLabel(dateStr?: string): string {
  const d = new Date(dateStr || 0);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return i18n.t('messages:date.today');
  if (sameDay(d, yest)) return i18n.t('messages:date.yesterday');
  return formatDate(d, { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
export function isSameDay(a?: string, b?: string): boolean {
  const x = new Date(a || 0), y = new Date(b || 0);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

export function DateSeparator({ date }: { date?: string }) {
  return (
    <div className="flex justify-center my-2">
      <span className="text-[10px] font-bold px-3 py-1 rounded-full bg-black/10 dark:bg-white/10 text-[#6B5A48] dark:text-[#B8A992] backdrop-blur-sm">
        {daySeparatorLabel(date)}
      </span>
    </div>
  );
}

export function MessageTicks({ isDelivered, isRead, muted }: { isDelivered?: boolean; isRead?: boolean; muted?: boolean }) {  // `muted` = affiché sur un fond CLAIR (liste des discussions) : les plumes
  // blanches y seraient invisibles → on utilise une teinte grise/violette.
  const plain = muted ? 'text-[#8A7A68] dark:text-[#B8A992]' : 'text-white';
  const faint = muted ? 'text-[#8A7A68] dark:text-[#B8A992]' : 'text-white/70';
  if (isRead) {
    return (
      <Feather className="w-3.5 h-3.5 text-[#8656E6] dark:text-[#B9A2F1] fill-[#9B78EA]/30 shrink-0 inline animate-feather-pop" />
    );
  }
  if (isDelivered) {
    return (
      <span className="inline-flex items-center -space-x-1.5 animate-feather-pop">
        <Feather className={`w-3.5 h-3.5 ${plain} shrink-0`} />
        <Feather className={`w-3.5 h-3.5 ${plain} shrink-0`} />
      </span>
    );
  }
  return <Feather className={`w-3.5 h-3.5 ${faint} shrink-0 inline animate-feather-in`} />;
}

// Jeu d'émojis rapides (rendus avec la police native de l'appareil). Le clavier
// natif du téléphone reste utilisable en plus, directement dans le champ texte.
export const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','🥰','😘','😎','🤩','😅','😉','🙂','🙃','😇','🤗',
  '🤔','😴','😭','😢','😡','🥵','🥶','😱','🤯','🤫','😏','😬','🙄','😈','💀','👻',
  '👍','👎','👌','🙏','👏','🙌','💪','✌️','🤝','✍️','❤️','🧡','💛','💚','💙','💜',
  '🔥','✨','⭐','🌟','💫','🎉','🎊','📚','📖','✒️','🖋️','🌹','🌸','☕','🌙','🪶',
];
