/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Search, 
  X, 
  Eye, 
  Heart, 
  MessageCircle, 
  Star, 
  BookOpen, 
  SlidersHorizontal,
  BookmarkCheck,
  Award,
  Bookmark,
  ExternalLink,
  Tag,
  UserCheck,
  UserPlus
} from 'lucide-react';
import { Story, User } from '../types';
import { optimizedImage } from '../utils/imageUrl';
import { displayRole } from '../utils/role';
import { VerifiedBadge } from './VerifiedBadge';
import { GENRES } from '../data';
import { showToast } from '../utils/native';

interface ExplorerViewProps {
  stories: Story[];
  users?: User[];
  onSelectStory: (story: Story) => void;
  activeFilter: { type: string; value: string } | null;
  onClearFilter: () => void;
  onOpenDiscussion: (partnerId: string) => void;
  onViewProfile?: (userId: string) => void;
}

type SortOption = 'trending' | 'reads' | 'rating' | 'newest' | 'chapters' | 'favorites';

// Normalise une chaîne pour une recherche tolérante : minuscules + suppression
// des accents/diacritiques (« Éveil » devient « eveil »), afin que « eveil »
// trouve « Éveil » et que « alice » trouve « Alice ».
const normalizeText = (value: string) =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

interface SavedFilter {
  id: string;
  name: string;
  query: string;
  genre: string;
  sortBy: SortOption;
}

// Même liste que la création d'œuvre et le menu latéral (src/data.ts).
const ALL_SPEC_GENRES = GENRES;

export default function ExplorerView({
  stories,
  users,
  onSelectStory,
  activeFilter,
  onClearFilter,
  onOpenDiscussion,
  onViewProfile
}: ExplorerViewProps) {
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('Tous');
  const [sortBy, setSortBy] = useState<SortOption>('trending');
  
  // Saved filters state
  // Aucun filtre pre-injecte : la liste demarre vide et ne contient que les
  // filtres REELLEMENT enregistres par l'utilisateur (avant, deux faux filtres
  // « SF Neuve » / « Populaires » apparaissaient comme s'il les avait crees).
  const defaultSavedFilters: SavedFilter[] = [];
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>(() => {
    try {
      const saved = localStorage.getItem('plume_saved_explorer_filters');
      return saved ? JSON.parse(saved) : defaultSavedFilters;
    } catch {
      return defaultSavedFilters;
    }
  });
  
  const [filterNameInput, setFilterNameInput] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  // Author modal state
  const [viewedAuthor, setViewedAuthor] = useState<Story | null>(null);

  // Syncer saved filters to storage
  useEffect(() => {
    localStorage.setItem('plume_saved_explorer_filters', JSON.stringify(savedFilters));
  }, [savedFilters]);

  // Hook preset filter selection
  useEffect(() => {
    if (activeFilter) {
      if (activeFilter.type === 'genre') {
        setSelectedGenre(activeFilter.value);
      } else if (activeFilter.type === 'search') {
        // Requête transmise depuis la barre de recherche de l'accueil.
        setSearchQuery(activeFilter.value);
      } else if (activeFilter.type === 'ranking') {
        // Classements du menu latéral (Top Lectures / Favoris / Tendance) :
        // ils n'avaient AUCUN effet auparavant. On les applique comme un tri global.
        setSelectedGenre('Tous');
        setSearchQuery('');
        const map: Record<string, SortOption> = { reads: 'reads', favorites: 'favorites', trending: 'trending' };
        setSortBy(map[activeFilter.value] || 'trending');
      }
    }
  }, [activeFilter]);

  // Filtres actifs (différents des valeurs par défaut) : pilotent le badge et
  // le bouton « Tout effacer » — avant, aucun moyen visuel de savoir qu'un
  // filtre restait appliqué ni de le retirer d'un geste.
  const hasActiveFilters = searchQuery.trim() !== '' || selectedGenre !== 'Tous' || sortBy !== 'trending';
  const resetFilters = () => {
    setSearchQuery('');
    setSelectedGenre('Tous');
    setSortBy('trending');
    if (typeof onClearFilter === 'function') onClearFilter();
  };

  // Handle Save filter
  const handleSaveFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!filterNameInput.trim()) return;

    const newFilter: SavedFilter = {
      id: `filter_${Date.now()}`,
      name: filterNameInput.trim(),
      query: searchQuery,
      genre: selectedGenre,
      sortBy: sortBy
    };

    setSavedFilters([...savedFilters, newFilter]);
    setFilterNameInput('');
    setShowSaveDialog(false);
    showToast('Filtre sauvegardé. Retrouvez-le en tête de page.');
  };

  const handleApplySavedFilter = (filter: SavedFilter) => {
    setSearchQuery(filter.query);
    setSelectedGenre(filter.genre);
    setSortBy(filter.sortBy);
  };

  const handleDeleteSavedFilter = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedFilters(savedFilters.filter(f => f.id !== id));
  };

  // Filter criteria application
  const filteredStories = stories.filter((story) => {
    if (story.isFlagged) return false;
    if (story.status !== 'Publié') return false;

    // Search query check (title, author, tags, description), insensible à la
    // casse ET aux accents.
    const textQuery = normalizeText(searchQuery.trim());
    if (textQuery) {
      const matchTitle = normalizeText(story.title).includes(textQuery);
      const matchAuthor = normalizeText(story.authorName).includes(textQuery);
      const matchDesc = normalizeText(story.description).includes(textQuery);
      const matchTags = story.tags.some(t => normalizeText(t).includes(textQuery));
      const storyGenreList = (Array.isArray(story.genres) && story.genres.length ? story.genres : [story.genre]);
      const matchGenre = storyGenreList.some(g => normalizeText(g).includes(textQuery));
      if (!matchTitle && !matchAuthor && !matchDesc && !matchTags && !matchGenre) {
        return false;
      }
    }

    // Liste complète des genres du récit (multi-genres, avec repli sur le
    // genre principal historique).
    const storyGenres = (Array.isArray(story.genres) && story.genres.length ? story.genres : [story.genre]);

    // Genre selector check
    if (selectedGenre !== 'Tous') {
      const gNorm = selectedGenre.toLowerCase();
      const match = storyGenres.some(g => {
        const stNorm = g.toLowerCase();
        return stNorm.includes(gNorm) || gNorm.includes(stNorm);
      });
      if (!match) return false;
    }

    // Lateral parent filter sync
    if (activeFilter && selectedGenre === 'Tous') {
      const { type, value } = activeFilter;
      if (type === 'genre' && !storyGenres.some(g => g.toLowerCase().includes(value.toLowerCase()))) return false;
      if (type === 'category' && story.category !== value) return false;
      if (type === 'ambiance' && story.ambiance !== value) return false;
      if (type === 'format' && story.format !== value) return false;
    }

    return true;
  });

  // Apply Sorting
  const TRENDING_HALF_LIFE_DAYS = 30;
  const trendingScore = (story: Story) => {
    const ageDays = Math.max(0, (Date.now() - new Date(story.publishDate).getTime()) / 86_400_000) || 0;
    const engagement = (story.reads || 0) * Math.max(1, story.rating || 0) + (story.favoritesCount || 0) * 10;
    return engagement / (1 + ageDays / TRENDING_HALF_LIFE_DAYS);
  };
  const sortedStories = [...filteredStories].sort((a, b) => {
    if (sortBy === 'reads') {
      return b.reads - a.reads;
    }
    if (sortBy === 'rating') {
      return b.rating - a.rating;
    }
    if (sortBy === 'newest') {
      return new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime();
    }
    if (sortBy === 'chapters') {
      return b.chapters.length - a.chapters.length;
    }
    if (sortBy === 'favorites') {
      return (b.favoritesCount || 0) - (a.favoritesCount || 0);
    }
    // Default 'trending' : popularite ponderee par la fraicheur (sinon
    // identique a « Plus populaires »).
    return trendingScore(b) - trendingScore(a);
  });

  // Profils correspondants : on ne les affiche que lorsqu'une recherche texte
  // est saisie (sinon on listerait tout le monde). Recherche sur le pseudo, la
  // bio et les genres favoris, insensible à la casse et aux accents.
  const profileQuery = normalizeText(searchQuery.trim());
  const matchedUsers = profileQuery
    ? (users || []).filter((u) => {
        if (u.isFlagged) return false;
        if (normalizeText(u.username).includes(profileQuery)) return true;
        if (u.bio && normalizeText(u.bio).includes(profileQuery)) return true;
        return (u.favoriteGenres || []).some((g) => normalizeText(g).includes(profileQuery));
      }).slice(0, 12)
    : [];

  const fieldCls = 'w-full h-11 rounded-[14px] border-[1.5px] border-[#CDBFAE] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#14100D] px-3 text-[14px] font-bold text-[#241A14] dark:text-[#F1E8DA] outline-none focus:ring-2 focus:ring-[#7C3AED]/50';

  return (
    <div className="max-w-xl lg:max-w-none mx-auto px-4 sm:px-7 lg:px-10 xl:px-16 pt-2 space-y-6 animate-fade-in text-left select-none pb-32 text-[#241A14] dark:text-[#F1E8DA]">
      
      {/* 1. Header Banner */}
      <header>
        <p className="plume-hand -rotate-2 origin-left text-[24px] leading-none text-[#9B78EA]">fouille, flâne, trouve</p>
        <h1 className="mt-1 font-serif text-[clamp(30px,8.4vw,44px)] font-bold leading-[0.98] tracking-[-0.035em]">Explorer</h1>
        <p className="mt-1.5 text-[14px] text-[#6B5A48] dark:text-[#B8A992] sm:text-base">Toutes les histoires de PLUME, à portée de main.</p>
      </header>

      {/* Mise en page DESKTOP : filtres a gauche (colonne collante) + resultats
          a droite. Sur mobile, tout reste empile (styles lg: uniquement). */}
      <div className="lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-6 lg:items-start">
      <aside className="space-y-5 lg:sticky lg:top-4">
      {/* 2. Saved filters row */}
      {savedFilters.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-serif text-[18px] font-bold tracking-[-0.02em]">Mes filtres sauvegardés</h2>
          <div className="flex flex-wrap gap-2">
            {savedFilters.map((f) => (
              <span 
                key={f.id} 
                onClick={() => handleApplySavedFilter(f)}
                className="inline-flex min-h-[36px] items-center gap-1.5 pl-3 pr-1 rounded-full bg-[#EAE0CE] dark:bg-[#1E1814] border border-[#CDBFAE] dark:border-[#3A2F27] text-[13px] font-bold cursor-pointer transition hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C]"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#B9A2F1]" />
                <span>{f.name}</span>
                <button
                  id={`del-saved-filter-${f.id}`}
                  onClick={(e) => handleDeleteSavedFilter(f.id, e)}
                  className="w-7 h-7 rounded-full hover:bg-[#FBF7EF] dark:hover:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] font-bold"
                  title="Supprimer ce filtre"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3. Search block */}
      <div className="space-y-3 rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EFE6D6] dark:bg-[#1E1814] p-3.5 shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none">
        
        {/* Search input bar */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-[#8A7A68]" />
          <input
            id="explorer-search-field"
            type="text"
            placeholder="Titre, auteur, mot-clé, tag…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-12 w-full rounded-[16px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#14100D] pl-11 pr-11 text-[14px] outline-none placeholder:text-[#8A7A68] focus:ring-2 focus:ring-[#7C3AED]/50 text-[#241A14] dark:text-[#F1E8DA]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-[#6B5A48] dark:text-[#B8A992] hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Dropdown selectors for exact Genres */}
        <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-center gap-2">
          <div className="flex-1 min-w-0">
            <label className="block text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1 pl-1">Genre littéraire</label>
            <select
              id="explorer-genre-dropdown"
              value={selectedGenre}
              onChange={(e) => setSelectedGenre(e.target.value)}
              className={fieldCls}
            >
              <option value="Tous">Tous les genres</option>
              {ALL_SPEC_GENRES.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-0">
            <label className="block text-[12px] font-bold text-[#6B5A48] dark:text-[#B8A992] mb-1 pl-1">Trier par</label>
            <select
              id="explorer-sort-dropdown"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className={fieldCls}
            >
              <option value="trending">Tendances</option>
              <option value="reads">Plus populaires</option>
              <option value="rating">Mieux notées</option>
              <option value="newest">Plus récentes</option>
              <option value="favorites">Plus de favoris</option>
              <option value="chapters">Plus de chapitres</option>
            </select>
          </div>
        </div>

        {/* Actions row: Save filter button */}
        <div className="pt-1 flex flex-wrap justify-between items-center gap-2">
          <span className="text-[13px] font-bold text-[#6B5A48] dark:text-[#B8A992] flex items-center gap-2">
            {filteredStories.length} résultat{filteredStories.length > 1 ? 's' : ''} filtré{filteredStories.length > 1 ? 's' : ''}
            {hasActiveFilters && (
              <button
                id="explorer-clear-filters"
                onClick={resetFilters}
                className="min-h-[32px] px-1 text-[13px] font-bold text-[#7C3AED] dark:text-[#B9A2F1] underline underline-offset-4"
              >
                ✕ Tout effacer
              </button>
            )}
          </span>
          
          {!showSaveDialog ? (
            <button
              id="show-save-filter-btn"
              onClick={() => setShowSaveDialog(true)}
              className="shrink-0 min-h-[40px] px-3.5 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#14100D] text-[13px] font-bold flex items-center gap-1.5 transition hover:bg-[#EBE4FB] hover:text-[#241A14]"
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>Sauvegarder ce filtre</span>
            </button>
          ) : (
            <form onSubmit={handleSaveFilter} className="flex items-center gap-1.5 w-full justify-end">
              <input
                id="save-filter-input"
                type="text"
                placeholder="Nom (Ex. Thrillers Sombre)"
                value={filterNameInput}
                onChange={(e) => setFilterNameInput(e.target.value)}
                className="min-w-0 flex-1 h-10 rounded-[14px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#14100D] px-3 text-[14px] outline-none focus:ring-2 focus:ring-[#7C3AED]/50"
                required
              />
              <button
                type="submit"
                id="save-filter-submit"
                className="h-10 px-4 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[13px] font-extrabold"
              >
                Ok
              </button>
              <button
                type="button"
                id="save-filter-cancel"
                onClick={() => setShowSaveDialog(false)}
                className="w-10 h-10 rounded-full text-[#6B5A48] dark:text-[#B8A992] font-bold text-lg hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C]"
              >
                ×
              </button>
            </form>
          )}
        </div>

      </div>

      </aside>

      {/* Colonne de droite : profils correspondants + grille de resultats. */}
      <div className="space-y-6 min-w-0 mt-6 lg:mt-0">
      {/* 3.5 Matching profiles (only when a text search is active) */}
      {matchedUsers.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#7C3AED] dark:text-[#B9A2F1]" />
            <h3 className="font-serif text-[22px] font-bold tracking-[-0.02em]">
              Profils ({matchedUsers.length})
            </h3>
          </div>
          <div className="space-y-2">
            {matchedUsers.map((u) => (
              <div
                key={u.id}
                id={`search-profile-${u.id}`}
                onClick={() => onViewProfile?.(u.id)}
                className="flex items-center gap-3 rounded-[18px] border border-[#CDBFAE] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#1E1814] p-3 transition hover:border-[#ECE7F3] cursor-pointer"
              >
                <img
                  src={optimizedImage(u.avatar, 64, { square: true })}
                  alt={u.username}
                  className="w-11 h-11 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#EAE0CE] dark:bg-[#14100D] flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-[14px] font-bold truncate">{u.username}</span>
                    {u.isVerified && <VerifiedBadge size="xs" className="flex-shrink-0" />}
                  </div>
                  <p className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] truncate">{u.bio || displayRole(u.role)}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDiscussion(u.id);
                  }}
                  className="flex-shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-[#7C3AED] dark:text-[#B9A2F1] hover:bg-[#EBE4FB] dark:hover:bg-[#2A221C] transition"
                  title="Envoyer un message"
                >
                  <MessageCircle className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Results List / Grid */}
      {sortedStories.length === 0 && matchedUsers.length === 0 ? (
        <div className="py-10 px-5 text-center rounded-[22px] border-[1.5px] border-dashed border-[#8A7A68] dark:border-[#3A2F27]">
          <SlidersHorizontal className="w-9 h-9 mx-auto -rotate-6 text-[#8A7A68]" />
          <h4 className="font-serif text-[20px] font-bold tracking-[-0.02em] mt-2">Aucun résultat trouvé</h4>
          <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] mt-1 max-w-xs mx-auto text-center">
            Modifiez la recherche, changez de genre ou désactivez les filtres pour découvrir de nouvelles œuvres.
          </p>
          {hasActiveFilters && (
            <button
              id="explorer-clear-filters-empty"
              onClick={resetFilters}
              className="mt-4 min-h-[44px] px-5 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[14px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-7 pb-8">
          {sortedStories.map((story, position) => (
            <div
              key={story.id}
              id={`search-story-${story.id}`}
              className="min-w-0 flex flex-col group"
            >
              {/* Aspect 2:3 Cover container with responsive tags */}
              <div 
                onClick={() => onSelectStory(story)}
                className={`relative aspect-[2/3] w-full cursor-pointer transition-transform group-hover:rotate-0 ${position % 3 === 1 ? 'rotate-1' : '-rotate-1'}`}
              >
                <img 
                  src={optimizedImage(story.cover, 240)} 
                  alt={story.title} 
                  className="w-full h-full rounded-[7px] object-cover bg-[#EAE0CE] dark:bg-[#1E1814] shadow-[3px_4px_0_rgba(36,26,20,.25)]" 
                  referrerPolicy="no-referrer"
                />

                {/* Floating genre pill — genre COMPLET (« Huis clos », pas « Huis »).
                    Troncature propre par CSS si vraiment long, jamais coupée en
                    plein mot par un split(' '). */}
                <div className="absolute top-2 -left-1.5 max-w-[75%]">
                  <span className="block truncate -rotate-[4deg] rounded-md bg-[#EBE4FB] px-1.5 py-0.5 text-[11px] font-extrabold text-[#241A14] shadow-[1.5px_1.5px_0_#241A14]">
                    {story.genre}
                  </span>
                </div>

                {story.ageRating && story.ageRating !== 'all' && (
                  <div className="absolute top-2 right-1.5">
                    <span className="block rotate-[5deg] rounded-md bg-[#241A14] px-1.5 py-0.5 text-[11px] font-extrabold text-[#FAF8FD]">
                      {story.ageRating}+
                    </span>
                  </div>
                )}

                {/* Statistics strip, collée sous la couverture */}
                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between rounded-full bg-[#FAF8FD]/95 dark:bg-[#14100D]/90 px-2 py-0.5 text-[11px] font-bold text-[#241A14] dark:text-[#F1E8DA]">
                  <span className="flex items-center gap-0.5">
                    <Eye className="w-3 h-3" />
                    <span>{story.reads}</span>
                  </span>
                  <span className="flex items-center gap-0.5">
                    <Heart className="w-3 h-3 text-[#9B78EA] fill-[#9B78EA]" />
                    <span>{story.likes}</span>
                  </span>
                  <span className="flex items-center gap-0.5">
                    <BookOpen className="w-3 h-3 text-[#7C3AED] dark:text-[#B9A2F1]" />
                    <span>{story.chapters.length}</span>
                  </span>
                </div>
              </div>

              {/* Title & Author Info Section */}
              <div className="pt-2.5 text-left space-y-1">
                <h4 
                  onClick={() => onSelectStory(story)}
                  className="font-serif text-[16px] font-bold leading-[1.1] tracking-[-0.02em] line-clamp-2 hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] cursor-pointer"
                >
                  {story.title}
                </h4>
                
                {/* Author consultation clickable button (Satisfies: Consulter un auteur) */}
                <div className="flex items-center gap-1.5 w-fit">
                  <img 
                    src={optimizedImage(story.authorAvatar, 48, { square: true })} 
                    alt={story.authorName} 
                    onClick={() => setViewedAuthor(story)}
                    className="w-5 h-5 rounded-full object-cover border border-[#ECE7F3] dark:border-[#3A2F27] cursor-pointer hover:scale-110 transition-transform" 
                    referrerPolicy="no-referrer"
                    title="Consulter cet auteur"
                  />
                  <span 
                    onClick={() => {
                      if (onViewProfile) {
                        onViewProfile(story.authorId);
                      } else {
                        onOpenDiscussion(story.authorId);
                      }
                    }}
                    className="text-[12px] text-[#6B5A48] dark:text-[#B8A992] line-clamp-1 hover:text-[#7C3AED] dark:hover:text-[#B9A2F1] cursor-pointer transition-colors"
                    title="Consulter le profil de l'auteur"
                  >
                    Par {story.authorName}
                  </span>
                </div>
              </div>

            </div>
          ))}
        </div>
      )}

      </div>
      </div>

      {/* AUTHOR INFOS OVERLAY MODAL */}
      {viewedAuthor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in select-none">
          <div 
            className="absolute inset-0 bg-[#241A14]/55" 
            onClick={() => setViewedAuthor(null)} 
          />

          <div className="relative w-full max-w-xs bg-[#FAF8FD] dark:bg-[#1E1814] text-[#241A14] dark:text-[#F1E8DA] rounded-[22px] border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] shadow-[0_2px_12px_rgba(124,58,237,0.08)] dark:shadow-none animate-scale-up p-5 text-center space-y-4">
            <button 
              id="close-author-modal"
              onClick={() => setViewedAuthor(null)}
              className="absolute top-1.5 right-1.5 w-11 h-11 flex items-center justify-center rounded-full hover:bg-[#EAE0CE] dark:hover:bg-[#2A221C] text-[#6B5A48] dark:text-[#B8A992]"
            >
              <X className="w-5 h-5" />
            </button>

            <img 
              src={optimizedImage(viewedAuthor.authorAvatar, 96, { square: true })} 
              alt={viewedAuthor.authorName} 
              className="w-20 h-20 rounded-full object-cover border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] mx-auto"
              referrerPolicy="no-referrer"
            />

            <div>
              <h3 className="font-serif font-bold text-[22px] tracking-[-0.025em] flex items-center justify-center gap-1">
                <span>{viewedAuthor.authorName}</span>
                {viewedAuthor.authorVerified && <VerifiedBadge size="sm" />}
              </h3>
              <span className="mt-1.5 inline-block -rotate-3 rounded-md bg-[#EBE4FB] px-2 py-0.5 text-[11px] font-extrabold text-[#241A14] shadow-[1.5px_1.5px_0_#241A14]">Auteur Plume</span>
            </div>

            {(() => {
              // Vraie bio de l'auteur (depuis la liste des utilisateurs) au lieu
              // d'une citation inventee. Repli neutre si la bio est vide.
              const realBio = (users || []).find((u) => u.id === viewedAuthor.authorId)?.bio?.trim();
              return (
                <p className="text-[14px] text-[#6B5A48] dark:text-[#B8A992] leading-normal">
                  {realBio ? realBio : `Auteur sur PLUME — écrit notamment du ${viewedAuthor.genre}.`}
                </p>
              );
            })()}

            <div className="pt-3 border-t border-[#ECE7F3]/15 dark:border-[#3A2F27] flex justify-center gap-2">
              {onViewProfile && (
                <button
                  id="view-profile-btn"
                  onClick={() => {
                    onViewProfile(viewedAuthor.authorId);
                    setViewedAuthor(null);
                  }}
                  className="min-h-[44px] px-5 rounded-full border-[1.5px] border-[#ECE7F3] dark:border-[#3A2F27] bg-[#FBF7EF] dark:bg-[#14100D] text-[14px] font-bold transition"
                >
                  Profil
                </button>
              )}
              <button
                id="author-dialog-msg-btn"
                onClick={() => {
                  onOpenDiscussion(viewedAuthor.authorId);
                  setViewedAuthor(null);
                }}
                className="min-h-[44px] px-5 rounded-full border-[1.5px] border-[#ECE7F3] bg-[#9B78EA] text-[#241A14] text-[14px] font-extrabold shadow-[0_2px_12px_rgba(124,58,237,0.08)] transition"
              >
                Message
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
