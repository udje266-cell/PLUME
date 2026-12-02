import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EyeOff } from 'lucide-react';
import i18n, { getCurrentLanguage } from '../../i18n';

// Rend un texte de message en transformant les URL en LIENS CLIQUABLES (ouverts
// dans le navigateur / une nouvelle vue). Le reste est rendu comme du texte
// React (échappé) — aucune injection HTML. La ponctuation finale collée à l'URL
// (« . », « ) »…) est laissée hors du lien.
// Options de rendu inline (mentions @ cliquables, œuvres # cliquables).
export interface InlineOpts {
  myUsername?: string;
  onMention?: (username: string) => void;   // @pseudo -> ouvrir le profil
  onStory?: (title: string) => void;        // #«œuvre» -> ouvrir le récit
}

// Rend le texte « inline » : liens cliquables + mentions @pseudo (cliquables,
// surlignées ; la tienne l'est plus fortement) + œuvres #«Titre» (chip cliquable).
// Typographie francaise : espace insecable avant ! ? : ; (evite un « ! » seul
// en debut de ligne). Appliquee uniquement au texte brut, jamais aux liens.
// Uniquement en francais : les autres langues n'ont pas cette regle.
export const frenchSpacing = (text: string): string => (getCurrentLanguage() === 'fr' ? text.replace(/[ \t]+([!?:;])/g, '\u00A0$1') : text);

export function tokenizeInline(text: string, keyPrefix = '', opts: InlineOpts = {}): React.ReactNode[] {
  // 3 motifs : URL | @mention | #«Titre d'œuvre».
  const tokenRe = /(https?:\/\/[^\s<]+)|(@[\p{L}0-9_]{2,})|#«([^»]{1,120})»/gu;
  const me = (opts.myUsername || '').toLowerCase();
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > lastIndex) out.push(frenchSpacing(text.slice(lastIndex, m.index)));
    if (m[1]) {
      let url = m[1];
      let trail = '';
      const t = url.match(/[.,!?;:)\]]+$/);
      if (t) { trail = t[0]; url = url.slice(0, -trail.length); }
      out.push(
        <a key={`${keyPrefix}lnk-${key++}`} href={url} target="_blank" rel="noopener noreferrer" className="underline font-semibold break-all" onClick={(e) => e.stopPropagation()}>{url}</a>,
      );
      if (trail) out.push(trail);
    } else if (m[2]) {
      const handle = m[2].slice(1);
      const low = handle.toLowerCase();
      const isMe = !!me && (low === me || low === 'tous' || low === 'everyone' || low === 'all');
      const isAll = low === 'tous' || low === 'everyone' || low === 'all';
      const cls = `font-bold rounded px-0.5 ${isMe ? 'bg-[#D7C9F7] text-[#241A14] px-1' : 'bg-[#EBE4FB]/70 dark:bg-[#7C3AED]/30'} ${opts.onMention && !isAll ? 'cursor-pointer hover:underline' : ''}`;
      out.push(
        <span
          key={`${keyPrefix}men-${key++}`}
          className={cls}
          onClick={opts.onMention && !isAll ? (e) => { e.stopPropagation(); opts.onMention!(handle); } : undefined}
          role={opts.onMention && !isAll ? 'button' : undefined}
        >{m[2]}</span>,
      );
    } else if (m[3]) {
      const title = m[3];
      out.push(
        <span
          key={`${keyPrefix}sto-${key++}`}
          className={`inline-flex items-center gap-1 align-middle rounded-md px-1.5 py-0.5 text-[11px] font-bold bg-[#EBE4FB]/70 dark:bg-[#7C3AED]/30 text-inherit ${opts.onStory ? 'cursor-pointer hover:bg-[#D7C9F7]' : ''}`}
          onClick={opts.onStory ? (e) => { e.stopPropagation(); opts.onStory!(title); } : undefined}
          role={opts.onStory ? 'button' : undefined}
          title={title}
        >📖 {title}</span>,
      );
    }
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) out.push(frenchSpacing(text.slice(lastIndex)));
  return out;
}

// Spoiler « facon Discord » : le contenu entre ||…|| est masque derriere une
// pastille « Spoil · Afficher ». Chaque destinataire revele de SON cote.
export function SpoilerChip({ content, opts }: { content: string; opts?: InlineOpts }) {
  const { t } = useTranslation('messages');
  const [revealed, setRevealed] = useState<string | null>(null);
  if (revealed === content) return <span className="rounded bg-[#EBE4FB]/30 px-1">{tokenizeInline(content, 'sp-', opts)}</span>;
  return <button type="button" onClick={event => { event.stopPropagation(); setRevealed(content); }} aria-label={t('spoiler.revealLabel')} className="block w-full min-w-40 rounded-[14px] border-[1.5px] border-dashed border-current p-3 text-start">
    <span className="flex items-center gap-2 text-xs font-extrabold"><EyeOff className="w-4 h-4" />{t('spoiler.title')}</span>
    <span aria-hidden="true" className="block h-2.5 w-4/5 rounded bg-current opacity-10 my-3" />
    <span className="block rounded-full bg-[#EBE4FB] border border-[#ECE7F3] text-[#241A14] font-extrabold text-center text-xs px-3 py-2">{t('spoiler.reveal')}</span>
  </button>;
}

// Aperçus (liste, réponse) : on ne DOIT jamais y révéler un spoiler. On
// remplace ||…|| par une étiquette neutre.
export function maskSpoilers(text: string): string {
  if (!text || text.indexOf('||') === -1) return text;
  return text.replace(/\|\|[\s\S]+?\|\|/g, `🚫 ${i18n.t('messages:spoiler.title')}`);
}

// Marqueur de spoiler : ||texte||. Autorisé dans les clubs ET dans les messages
// privés (décision produit) ; `allowSpoiler` reste désactivable pour un rendu
// brut. `opts` porte le contexte
// (mentions/œuvres cliquables, ta mention mise en avant).
export function renderMessageText(text: string, allowSpoiler = false, opts: InlineOpts = {}): React.ReactNode {
  if (!text) return text;
  if (!allowSpoiler || text.indexOf('||') === -1) {
    const inline = tokenizeInline(text, '', opts);
    return inline.length ? inline : text;
  }
  const spoilerRe = /\|\|([\s\S]+?)\|\|/g;
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = spoilerRe.exec(text)) !== null) {
    if (m.index > lastIndex) out.push(...tokenizeInline(text.slice(lastIndex, m.index), `s${key}-`, opts));
    out.push(<SpoilerChip key={`spoil-${key++}`} content={m[1]} opts={opts} />);
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) out.push(...tokenizeInline(text.slice(lastIndex), `s${key}-`, opts));
  return out.length ? out : text;
}
