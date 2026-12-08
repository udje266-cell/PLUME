/** Formats localisés (dates, nombres, relatif) selon la langue active, via Intl. */
import { getCurrentLanguage } from './index';

type DateInput = Date | string | number;

const toDate = (value: DateInput): Date => (value instanceof Date ? value : new Date(value));

export function formatDate(value: DateInput, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(getCurrentLanguage(), options).format(date);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(getCurrentLanguage(), options).format(value);
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31_536_000], ['month', 2_592_000], ['week', 604_800],
  ['day', 86_400], ['hour', 3_600], ['minute', 60], ['second', 1],
];

/** « il y a 3 jours », « in 2 hours », « منذ ساعتين »… */
export function formatRelative(value: DateInput, now: DateInput = Date.now()): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((date.getTime() - toDate(now).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(getCurrentLanguage(), { numeric: 'auto' });
  for (const [unit, secs] of UNITS) {
    if (Math.abs(diffSec) >= secs || unit === 'second') return rtf.format(Math.round(diffSec / secs), unit);
  }
  return rtf.format(0, 'second');
}

/** Seuil a partir duquel un compteur passe en notation compacte (37,9 k). */
const COMPACT_FROM = 10_000;

/** Compteur social : « 5 926 », « 37,9 k », « 306,3 k », « 1,2 M » (selon la langue). */
export function formatCount(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  if (safe < COMPACT_FROM) return formatNumber(safe);
  return formatNumber(safe, { notation: 'compact', maximumFractionDigits: 1 });
}
