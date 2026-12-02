/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Statistiques de texte d'un chapitre (mots, paragraphes) envoyées dans la
 * liste « résumé » des récits (`GET /api/stories?fields=summary`), qui
 * n'inclut plus le texte intégral. Le client s'en sert pour le temps de
 * lecture, les mots écrits et le poids des chapitres dans la progression.
 */

import { contentToParagraphs } from '../utils/chapterParagraphs';

export interface ChapterTextStats {
  wordCount: number;
  paragraphCount: number;
}

/** Même calcul que `wordsOf` (src/utils/readingTime.ts) et `contentToParagraphs`. */
export function chapterTextStats(content: string | null | undefined): ChapterTextStats {
  const html = content || '';
  return {
    wordCount: html ? html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length : 0,
    paragraphCount: contentToParagraphs(html).length,
  };
}

interface CacheEntry extends ChapterTextStats { stamp: string }

/**
 * Cache mémoire des statistiques par chapitre, invalidé par `updatedAt` :
 * seul le texte des chapitres nouveaux ou modifiés est relu en base.
 */
export class ChapterStatsCache {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(private readonly maxEntries = 50_000) {}

  get(id: string, stamp: string): ChapterTextStats | undefined {
    const e = this.entries.get(id);
    return e && e.stamp === stamp ? { wordCount: e.wordCount, paragraphCount: e.paragraphCount } : undefined;
  }

  set(id: string, stamp: string, stats: ChapterTextStats): void {
    if (this.entries.size >= this.maxEntries && !this.entries.has(id)) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(id, { ...stats, stamp });
  }
}

export function chapterStamp(chapter: { updatedAt?: Date | string | null }): string {
  const u = chapter.updatedAt;
  return u ? new Date(u).toISOString() : '';
}
