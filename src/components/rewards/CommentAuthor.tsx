/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Auteur d'un commentaire : photo + pseudo. Detenteur d'une legende (effet
 * active) : cadre dore anime autour de la photo et pseudo en or.
 */

import { useCosmetics } from '../../utils/legendFlair';
import { AvatarFrame, NAME_COLOR_CLASS, framePhotoScale } from '../shop/CosmeticArt';

interface Props {
  userId: string;
  username: string;
  avatar: string;
  title: string;
  onOpen: () => void;
}

export default function CommentAuthor({ userId, username, avatar, title, onOpen }: Props) {
  const c = useCosmetics(userId);
  const flair = c.flair;
  const nameColor = !flair && c.nameColor ? NAME_COLOR_CLASS[c.nameColor] : '';
  return (
    <>
      <button type="button" onClick={onOpen} title={title} className={`relative shrink-0 rounded-full ${flair && !c.frame ? 'plume-legend-ring p-[2px]' : ''}`}>
        <AvatarFrame frame={c.frame} />
        <img
          src={avatar}
          alt={username}
          className={`w-8 h-8 rounded-full object-cover cursor-pointer hover:scale-105 transition-transform ${flair ? '' : 'border border-[#ECE7F3] dark:border-[#3A2F27]'}`}
          referrerPolicy="no-referrer"
          style={{ transform: `scale(${framePhotoScale(c.frame)})` }}
        />
      </button>
      <button
        type="button"
        onClick={onOpen}
        title={title}
        className={`text-[14px] font-bold hover:underline underline-offset-4 cursor-pointer transition-colors ${flair ? 'plume-legend-name' : nameColor || 'hover:text-[#7C3AED] dark:hover:text-[#B9A2F1]'}`}
      >
        {username}
      </button>
    </>
  );
}
