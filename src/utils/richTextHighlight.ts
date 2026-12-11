import type { AppBskyRichtextFacet } from '@atproto/api';

export interface RichTextSegment {
  text: string;
  highlight: boolean;
}

const RICH_TOKEN_REGEX =
  /(https?:\/\/[^\s\u3000]+|(?:^|(?<=[\s\u3000]))(?:#[^\s\u3000#.,!?;:()[\]{}]+|\$[A-Za-z][A-Za-z0-9._-]{0,19}|@[a-zA-Z0-9.-]+))/g;

const CASHTAG_REGEX = /(?:^|(?<=[\s\u3000]))(\$[A-Za-z][A-Za-z0-9._-]{0,19})/g;

export function splitRichTextSegments(input: string): RichTextSegment[] {
  if (!input) return [];

  const segments: RichTextSegment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(RICH_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    const token = match[0];
    if (idx > lastIndex) {
      segments.push({
        text: input.slice(lastIndex, idx),
        highlight: false,
      });
    }
    segments.push({
      text: token,
      highlight: true,
    });
    lastIndex = idx + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({
      text: input.slice(lastIndex),
      highlight: false,
    });
  }

  return segments;
}

export function extractCashtagFacets(
  text: string,
  existingFacets: AppBskyRichtextFacet.Main[] = []
): AppBskyRichtextFacet.Main[] {
  if (!text) return existingFacets;

  const encoder = new TextEncoder();
  const merged = [...existingFacets];

  for (const match of text.matchAll(CASHTAG_REGEX)) {
    const idx = match.index ?? 0;
    const token = match[1];
    const byteStart = encoder.encode(text.slice(0, idx)).length;
    const byteEnd = byteStart + encoder.encode(token).length;

    const overlaps = merged.some(
      (f) =>
        f.index.byteStart < byteEnd && f.index.byteEnd > byteStart
    );
    if (!overlaps) {
      merged.push({
        index: { byteStart, byteEnd },
        features: [
          {
            $type: 'app.bsky.richtext.facet#tag',
            tag: token.slice(1),
          },
        ],
      });
    }
  }

  return merged.sort((a, b) => a.index.byteStart - b.index.byteStart);
}
