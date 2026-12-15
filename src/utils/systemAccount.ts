/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Compte systeme PLUME : il signe les messages de l'application (ex. pack
 * Premiere aube) et ne recoit pas de reponses.
 */
export const PLUME_SYSTEM_ID = 'plume-system';

export function isPlumeSystemUser(id: string | null | undefined): boolean {
  return id === PLUME_SYSTEM_ID;
}
