/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Bouton retour physique Android pour les SURCOUCHES (éditeur, modals…).
 *
 * App dispatch un CustomEvent('plume-back') annulable AVANT son comportement
 * global : le composant monté le plus « haut » intercepte l'événement, ferme
 * son overlay et consomme le retour. Sur le web, l'événement n'est jamais
 * émis : ce hook est inerte (zéro impact).
 */

import { useEffect, useRef } from 'react';

// Pile LIFO des gestionnaires : le DERNIER monté (l'overlay le plus haut) est
// consulté en premier — `dispatchEvent` appellerait sinon les écouteurs dans
// l'ordre d'abonnement, donc l'overlay le plus BAS d'abord.
const backStack: Array<{ current: () => boolean }> = [];

function onBack(e: Event): void {
  if (e.defaultPrevented) return;
  for (let i = backStack.length - 1; i >= 0; i--) {
    if (backStack[i].current()) { e.preventDefault(); return; }
  }
}

/**
 * Intercepte le retour Android tant que le composant est monté.
 * `handler()` doit retourner true si le retour a été consommé (un overlay
 * s'est fermé) ; false pour laisser la main aux autres écouteurs puis à App.
 */
export function useAndroidBack(handler: () => boolean): void {
  // Réf pour toujours exécuter la DERNIÈRE version du handler sans se
  // réabonner à chaque rendu (la position dans la pile resterait sinon instable).
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const entry = handlerRef;
    backStack.push(entry);
    if (backStack.length === 1) window.addEventListener('plume-back', onBack);
    return () => {
      const idx = backStack.lastIndexOf(entry);
      if (idx >= 0) backStack.splice(idx, 1);
      if (backStack.length === 0) window.removeEventListener('plume-back', onBack);
    };
  }, []);
}
