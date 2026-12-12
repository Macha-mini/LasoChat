import { AppBskyFeedDefs } from '@atproto/api';

import { getAgent } from '@/src/services/atproto/client';
import { mapFeedViewPostToChatMessage } from '@/src/services/atproto/mappers';
import type { ChatMessageItem } from '@/src/types/domain';

export async function fetchBookmarks(params: {
  selfDid: string;
  cursor?: string;
  limit?: number;
}): Promise<{ items: ChatMessageItem[]; cursor?: string }> {
  const agent = getAgent();
  const res = await agent.app.bsky.bookmark.getBookmarks({
    cursor: params.cursor,
    limit: params.limit ?? 50,
  });

  const items: ChatMessageItem[] = [];
  for (const b of res.data.bookmarks) {
    if (AppBskyFeedDefs.isPostView(b.item)) {
      const mapped = mapFeedViewPostToChatMessage(
        { post: b.item },
        params.selfDid
      );
      items.push({
        ...mapped,
        viewerBookmarked: true,
      });
    }
  }

  return {
    items,
    cursor: res.data.cursor,
  };
}

export async function createBookmark(params: {
  uri: string;
  cid: string;
}): Promise<void> {
  const agent = getAgent();
  await agent.app.bsky.bookmark.createBookmark({
    uri: params.uri,
    cid: params.cid,
  });
}

export async function deleteBookmark(uri: string): Promise<void> {
  const agent = getAgent();
  await agent.app.bsky.bookmark.deleteBookmark({ uri });
}
