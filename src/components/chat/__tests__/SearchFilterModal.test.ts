import {
  buildSearchQueryParams,
  DEFAULT_SEARCH_FILTERS,
  hasActiveSearchFilters,
  type SearchFilterState,
} from '@/src/components/chat/SearchFilterModal';

describe('SearchFilterModal helpers', () => {
  it('returns base query when no filters are active', () => {
    expect(hasActiveSearchFilters(DEFAULT_SEARCH_FILTERS)).toBe(false);
    expect(buildSearchQueryParams('cats', DEFAULT_SEARCH_FILTERS)).toEqual({
      q: 'cats',
      since: undefined,
      until: undefined,
      lang: undefined,
      author: undefined,
      mentions: undefined,
    });
  });

  it('builds excluded words, exact phrase, dates, lang, and custom author filters', () => {
    const filters: SearchFilterState = {
      ...DEFAULT_SEARCH_FILTERS,
      allWords: 'cats dogs',
      excludedWords: 'cows pigs',
      exactPhrase: "what's up",
      since: '2026-01-01',
      until: '2026-12-31',
      lang: 'ja',
      authorMode: 'custom',
      authorRules: [
        {
          id: 'r1',
          action: 'include',
          direction: 'from',
          handles: ['@macha-mini.bsky.social'],
        },
      ],
    };

    expect(hasActiveSearchFilters(filters)).toBe(true);
    expect(buildSearchQueryParams('cats', filters)).toEqual({
      q: 'cats dogs "what\'s up" -cows -pigs',
      since: '2026-01-01T00:00:00.000Z',
      until: '2026-12-31T23:59:59.999Z',
      lang: 'ja',
      author: 'macha-mini.bsky.social',
      mentions: undefined,
    });
  });
});
