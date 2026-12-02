import { User, Story } from '../../types';
import { generateCoverDataUri } from '../../utils/coverImage';

export interface ComposerSuggestionsProps {
  mentionActive: boolean;
  activeGroupId: string;
  mentionSuggestions: User[];
  applyMention: (username: string) => void;
  storyTagActive: boolean;
  storySuggestions: Story[];
  applyStoryTag: (story: Story) => void;
}

export default function ComposerSuggestions({ mentionActive, activeGroupId, mentionSuggestions, applyMention, storyTagActive, storySuggestions, applyStoryTag }: ComposerSuggestionsProps) {
  return (
    <>
              {/* Autocomplétion des MENTIONS @ (groupes). */}
              {mentionActive && activeGroupId && mentionSuggestions.length > 0 && (
                <div className="mb-1.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden max-h-52 overflow-y-auto">
                  {mentionSuggestions.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => applyMention(u.username)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start"
                    >
                      <img src={u.avatar} alt={u.username} className="w-7 h-7 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                      <span className="text-xs font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Autocomplétion des ŒUVRES (#) — groupes uniquement. */}
              {storyTagActive && activeGroupId && storySuggestions.length > 0 && (
                <div className="mb-1.5 bg-[#FAF8FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-2xl shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none overflow-hidden max-h-52 overflow-y-auto">
                  {storySuggestions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => applyStoryTag(s)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start"
                    >
                      <img src={s.cover || generateCoverDataUri(s.title)} alt={s.title} className="w-6 h-8 rounded object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">📖 {s.title}</span>
                        <span className="block text-[10px] text-[#8A7A68] truncate">{s.authorName}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
    </>
  );
}
