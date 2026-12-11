import {
  extractCashtagFacets,
  splitRichTextSegments,
} from '@/src/utils/richTextHighlight';

describe('splitRichTextSegments & extractCashtagFacets', () => {
  test('highlights URLs, hashtags, cashtags, and mentions while keeping normal text', () => {
    const segments = splitRichTextSegments(
      '今日は https://bsky.app をチェック #Bluesky $AAPL @alice.bsky.social 最高！'
    );
    expect(segments).toEqual([
      { text: '今日は ', highlight: false },
      { text: 'https://bsky.app', highlight: true },
      { text: ' をチェック ', highlight: false },
      { text: '#Bluesky', highlight: true },
      { text: ' ', highlight: false },
      { text: '$AAPL', highlight: true },
      { text: ' ', highlight: false },
      { text: '@alice.bsky.social', highlight: true },
      { text: ' 最高！', highlight: false },
    ]);
  });

  test('handles empty string and hashtags at start of line', () => {
    expect(splitRichTextSegments('')).toEqual([]);
    expect(splitRichTextSegments('#開発中 $BTC 進捗')).toEqual([
      { text: '#開発中', highlight: true },
      { text: ' ', highlight: false },
      { text: '$BTC', highlight: true },
      { text: ' 進捗', highlight: false },
    ]);
  });

  test('extractCashtagFacets creates UTF-8 byte-indexed tag facets', () => {
    const facets = extractCashtagFacets('注目 $NVDA 株');
    expect(facets).toHaveLength(1);
    expect(facets[0].features[0]).toEqual({
      $type: 'app.bsky.richtext.facet#tag',
      tag: 'NVDA',
    });
    expect(facets[0].index.byteStart).toBe(7); // "注目 " = 3+3+1 bytes
    expect(facets[0].index.byteEnd).toBe(12); // "$NVDA" = 5 bytes
  });
});
