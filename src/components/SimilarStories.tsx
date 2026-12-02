import React, { useEffect, useState } from 'react';
import { BookOpen, Loader2 } from 'lucide-react';
import { Story } from '../types';
import { authHeaders } from '../utils/auth';
import { generateCoverDataUri } from '../utils/coverImage';
import { useTranslation } from 'react-i18next';

/**
 * « Les lecteurs ont aussi aimé » — recommandation par co-occurrence (Phase 2
 * du moteur). Récupère /api/reco/similar/:id (item-item) et affiche des cartes.
 * Silencieux : si l'API ne renvoie rien, la section ne s'affiche pas du tout.
 */
export default function SimilarStories({
  storyId,
  onSelect,
}: {
  storyId: string;
  onSelect?: (story: Story) => void;
}) {
  const { t } = useTranslation('misc');
  const [items, setItems] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/reco/similar/${encodeURIComponent(storyId)}?limit=8`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => { if (!cancelled) setItems(Array.isArray(data) ? data : []); })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [storyId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6 text-[#9B78EA]">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }
  if (!items.length) return null;

  return (
    <section className="mt-10 pt-8 border-t border-[#ECE7F3] dark:border-[#3A2F27]">
      <h3 className="text-[11px] font-bold text-[#7C3AED] mb-4 flex items-center gap-2">
        <BookOpen className="w-3.5 h-3.5" /> {t('similar.title')}
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x">
        {items.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect?.(s)}
            className="snap-start shrink-0 w-32 text-start group"
          >
            <div className="w-32 h-44 rounded-xl overflow-hidden bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] shadow-sm group-hover:shadow-[0_4px_16px_rgba(124,58,237,0.12)] group-active:scale-[0.98] transition">
              <img
                src={s.cover || generateCoverDataUri(s.title)}
                alt={s.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="mt-1.5 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA] leading-tight line-clamp-2">{s.title}</p>
            <p className="text-[11px] text-[#6B5E54] dark:text-[#B8A99A] truncate">{s.authorName}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
