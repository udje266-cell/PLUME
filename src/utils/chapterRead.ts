/** Pourcentage d'un chapitre a partir duquel il compte comme LU (client et serveur). */
export const CHAPTER_READ_PERCENT = 90;

export interface ChapterReadRef { storyId: string; chapterId: string }

/** Union sans doublon (par chapitre) de plusieurs sources de chapitres lus. */
export function mergeFullyRead(...sources: ChapterReadRef[][]): ChapterReadRef[] {
  const seen = new Map<string, ChapterReadRef>();
  sources.flat().forEach((r) => {
    if (!seen.has(r.chapterId)) seen.set(r.chapterId, { storyId: r.storyId, chapterId: r.chapterId });
  });
  return [...seen.values()];
}

/** Identifiant de chapitre depuis une cle locale « userId:storyId:chapterId » (ou un id nu). */
export function chapterIdFromReadKey(key: string): string {
  return key.includes(':') ? key.split(':').pop() || key : key;
}
