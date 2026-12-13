/**
 * Extrait le code a 6 chiffres d'un texte colle ou saisi.
 *
 * Quand on copie le mail d'inscription en entier, le texte contient aussi
 * « code de validation a 6 chiffres » et « valide pendant 10 minutes » : garder
 * tous les chiffres dans l'ordre donnait « 680844 » au lieu du vrai code. On
 * prend donc d'abord une suite d'exactement 6 chiffres (eventuellement separes
 * par des espaces), puis on retombe sur les chiffres bruts.
 */
export function extractOtpDigits(text: string): string {
  const raw = String(text ?? '');
  const exact = raw.match(/(?<!\d)\d{6}(?!\d)/);
  if (exact) return exact[0];
  const spaced = raw.match(/(?<!\d)\d(?:[   -]?\d){5}(?!\d)/);
  if (spaced) return spaced[0].replace(/\D/g, '');
  return raw.replace(/\D/g, '');
}
