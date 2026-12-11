import type { AppBskyFeedDefs } from '@atproto/api';

import { getAgent } from './client';

export async function fetchNotifications(cursor?: string) {
  const agent = getAgent();
  const res = await agent.listNotifications({
    cursor,
    limit: 40,
  });

  const subjectUris = Array.from(
    new Set(
      res.data.notifications
        .map((n) => n.reasonSubject)
        .filter((u): u is string => Boolean(u && u.includes('/app.bsky.feed.post/')))
    )
  );

  const subjectPosts: Record<string, AppBskyFeedDefs.PostView> = {};

  // getPosts accepts up to 25 URIs per call
  for (let i = 0; i < subjectUris.length; i += 25) {
    const chunk = subjectUris.slice(i, i + 25);
    try {
      const postsRes = await agent.getPosts({ uris: chunk });
      for (const p of postsRes.data.posts) {
        subjectPosts[p.uri] = p;
      }
    } catch {
      // Ignore individual hydration errors
    }
  }

  return {
    notifications: res.data.notifications,
    subjectPosts,
    cursor: res.data.cursor,
    seenAt: res.data.seenAt,
  };
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const agent = getAgent();
  const res = await agent.countUnreadNotifications();
  return res.data.count;
}

export async function markNotificationsSeen() {
  const agent = getAgent();
  return agent.updateSeenNotifications(new Date().toISOString());
}
