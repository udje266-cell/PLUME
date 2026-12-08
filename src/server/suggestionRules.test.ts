import { describe, expect, it } from 'vitest';
import { parseSuggestionPage, rankByTaste, sharedGenres, tasteGenres } from './suggestionRules';

describe('tasteGenres', () => {
  it('merges favorite, written and read genres without duplicates', () => {
    expect(tasteGenres({ favoriteGenres: ['Thriller'], writtenGenres: ['Fantasy', 'thriller'], readGenres: ['Romance'] }))
      .toEqual(['Thriller', 'Fantasy', 'Romance']);
  });
});

describe('sharedGenres', () => {
  it('is case insensitive and keeps my spelling', () => {
    expect(sharedGenres(['Thriller', 'Poésie'], ['thriller', 'SF'])).toEqual(['Thriller']);
  });
});

describe('rankByTaste', () => {
  const c = (id: string, genres: string[], activity = 0) => ({ user: { id }, tastes: { readGenres: genres }, activity });
  it('returns nothing when I have no literary tendency', () => {
    expect(rankByTaste({}, [c('a', ['Thriller'])])).toEqual([]);
  });
  it('excludes profiles without any genre in common', () => {
    const out = rankByTaste({ favoriteGenres: ['Thriller'] }, [c('a', ['Romance']), c('b', ['Thriller'])]);
    expect(out.map((r) => r.user.id)).toEqual(['b']);
  });
  it('sorts by number of shared genres, then by activity', () => {
    const out = rankByTaste({ favoriteGenres: ['Thriller', 'Fantasy'] }, [
      c('low', ['Thriller'], 1), c('both', ['Fantasy', 'Thriller'], 0), c('active', ['Fantasy'], 9),
    ]);
    expect(out.map((r) => r.user.id)).toEqual(['both', 'active', 'low']);
    expect(out[0].sharedGenres).toEqual(['Thriller', 'Fantasy']);
  });
});

describe('parseSuggestionPage', () => {
  it('bounds page and limit', () => {
    expect(parseSuggestionPage({})).toEqual({ page: 1, limit: 12 });
    expect(parseSuggestionPage({ page: '3', limit: '500' })).toEqual({ page: 3, limit: 30 });
    expect(parseSuggestionPage({ page: '-1', limit: '0' })).toEqual({ page: 1, limit: 12 });
  });
});
