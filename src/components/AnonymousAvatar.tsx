/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pastille neutre affichee a la place de la photo de l'auteur d'une histoire
 * publiee anonymement.
 */

import { EyeOff } from 'lucide-react';

export default function AnonymousAvatar({ className = 'w-5 h-5', iconClassName = 'w-3 h-3' }: { className?: string; iconClassName?: string }) {
  return (
    <span aria-hidden="true" className={`${className} shrink-0 rounded-full flex items-center justify-center bg-[#EBE4FB] dark:bg-[#3A2F27] text-[#5626A8] dark:text-[#D7C9F7]`}>
      <EyeOff className={iconClassName} />
    </span>
  );
}
