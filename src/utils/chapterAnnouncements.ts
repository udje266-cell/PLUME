/**
 * Annonces de chapitres programmes vues par les lecteurs : compte a rebours,
 * accroche, « Me prevenir » et nombre de lecteurs qui attendent.
 */
import { authHeaders } from './auth';

export interface ChapterAnnouncement {
  chapterId: string;
  storyId: string;
  number: number;
  /** null : titre mystere. */
  title: string | null;
  teaser: string | null;
  scheduledAt: string;
  waiting: number;
  reminded: boolean;
}

export interface CountdownParts { days: number; hours: number; minutes: number; seconds: number; done: boolean }

/** Decoupe le temps restant (ms) en jours / heures / minutes / secondes. */
export function countdownParts(msLeft: number): CountdownParts {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    done: total === 0,
  };
}

const asList = (data: any): ChapterAnnouncement[] => (Array.isArray(data?.announcements) ? data.announcements : []);

export async function fetchStoryAnnouncements(storyId: string): Promise<ChapterAnnouncement[]> {
  const r = await fetch(`/api/stories/${encodeURIComponent(storyId)}/announcements`, { headers: authHeaders() });
  return r.ok ? asList(await r.json()) : [];
}

export async function fetchUpcomingAnnouncements(): Promise<ChapterAnnouncement[]> {
  const r = await fetch('/api/announcements/upcoming', { headers: authHeaders() });
  return r.ok ? asList(await r.json()) : [];
}

/** Active ou retire « Me prevenir » ; renvoie l'annonce a jour (null si elle n'existe plus). */
export async function setChapterReminder(chapterId: string, on: boolean): Promise<ChapterAnnouncement | null> {
  const r = await fetch(`/api/chapters/${encodeURIComponent(chapterId)}/reminder`, { method: on ? 'POST' : 'DELETE', headers: authHeaders() });
  if (!r.ok) throw new Error(`reminder ${r.status}`);
  const data = await r.json();
  return data?.announcement ?? null;
}
