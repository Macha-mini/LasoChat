import { AppBskyActorDefs, type AppBskyFeedDefs, AtUri, RichText } from '@atproto/api';

import type { TalkRoomSummary } from '@/src/types/domain';
import { extractCashtagFacets } from '@/src/utils/richTextHighlight';
import { getAgent } from './client';

export function getFeedRoomId(feedUri: string): string {
  if (feedUri === 'following') return 'feed:following';
  if (feedUri.includes('/app.bsky.graph.list/')) {
    return `list:${feedUri}`;
  }
  return `feed:${feedUri}`;
}

function countUnreadFeedPosts(
  feed: AppBskyFeedDefs.FeedViewPost[],
  lastSeenIso?: string
): number {
  if (!lastSeenIso) return 0;
  const seenMs = Date.parse(lastSeenIso);
  if (!Number.isFinite(seenMs)) return 0;

  let count = 0;
  for (const item of feed) {
    const rec = item.post.record as { createdAt?: string };
    const ts = Date.parse(rec.createdAt || item.post.indexedAt);
    if (Number.isFinite(ts) && ts > seenMs) {
      count += 1;
    }
  }
  return count;
}

export async function getSavedFeedRooms(
  pinnedRoomIds: string[],
  feedLastSeenAt: Record<string, string> = {}
): Promise<TalkRoomSummary[]> {
  const agent = getAgent();
  const rooms: TalkRoomSummary[] = [];

  // Always include the Following timeline as a pinned-capable feed room
  let followingPreview = 'フォロー中のユーザーの最新投稿';
  let followingTime: string | undefined;
  let followingUnread = 0;
  try {
    const tl = await agent.getTimeline({ limit: 15 });
    const latest = tl.data.feed[0];
    if (latest) {
      const rec = latest.post.record as { text?: string; createdAt?: string };
      const name = latest.post.author.displayName || latest.post.author.handle;
      followingPreview = `${name}: ${rec.text || '(メディア)'}`;
      followingTime = rec.createdAt || latest.post.indexedAt;
      followingUnread = countUnreadFeedPosts(
        tl.data.feed,
        feedLastSeenAt['following']
      );
    }
  } catch {
    // Keep fallback subtitle
  }

  rooms.push({
    id: 'feed:following',
    kind: 'feed',
    title: 'フォロー中 (Following)',
    subtitle: followingPreview,
    updatedAt: followingTime,
    unreadCount: followingUnread,
    isPinned: pinnedRoomIds.includes('feed:following'),
    feedUri: 'following',
    feedType: 'timeline',
    sortOrder: 0,
  });

  // LasoChat local Keep-Memo-like feed for the user's own posts, replies, reposts, and quotes
  let myAccountPreview = '自分の投稿・返信・リポスト・引用メモ';
  let myAccountTime: string | undefined;
  let myAccountUnread = 0;
  try {
    const myFeed = await agent.getAuthorFeed({
      actor: agent.assertDid,
      filter: 'posts_with_replies',
      limit: 15,
    });
    const latest = myFeed.data.feed[0];
    if (latest) {
      const rec = latest.post.record as { text?: string; createdAt?: string };
      const name = latest.post.author.displayName || latest.post.author.handle;
      myAccountPreview = `${name}: ${rec.text || '(メディア)'}`;
      myAccountTime = rec.createdAt || latest.post.indexedAt;
      myAccountUnread = countUnreadFeedPosts(
        myFeed.data.feed,
        feedLastSeenAt['my-account']
      );
    }
  } catch {
    // Keep fallback subtitle
  }

  rooms.push({
    id: 'feed:my-account',
    kind: 'feed',
    title: 'My Account',
    subtitle: myAccountPreview,
    updatedAt: myAccountTime,
    unreadCount: myAccountUnread,
    isPinned: pinnedRoomIds.includes('feed:my-account'),
    feedUri: 'my-account',
    feedType: 'timeline',
    sortOrder: 1,
  });

  try {
    const prefRes = await agent.app.bsky.actor.getPreferences();
    const savedV2 = prefRes.data.preferences.find((p) =>
      AppBskyActorDefs.isSavedFeedsPrefV2(p)
    );

    if (savedV2 && AppBskyActorDefs.isSavedFeedsPrefV2(savedV2)) {
      const savedOrderMap = new Map<string, number>();
      savedV2.items.forEach((item, idx) => {
        if ((item.type === 'feed' || item.type === 'list') && item.value.startsWith('at://')) {
          savedOrderMap.set(item.value, idx);
        }
      });

      const feedItems = savedV2.items.filter(
        (item) => item.type === 'feed' && item.value.startsWith('at://')
      );
      const uris = feedItems.map((i) => i.value);

      if (uris.length > 0) {
        const genRes = await agent.app.bsky.feed.getFeedGenerators({ feeds: uris });
        const feedMap = new Map<string, AppBskyFeedDefs.GeneratorView>(
          genRes.data.feeds.map((f) => [f.uri, f])
        );

        const feedRooms = await Promise.all(
          feedItems.map(async (item, idx) => {
            const gen = feedMap.get(item.value);
            if (!gen) return null;

            let subtitle = gen.description?.split('\n')[0] || `@${gen.creator.handle} のフィード`;
            let updatedAt: string | undefined = gen.indexedAt;
            let unreadCount = 0;

            try {
              const latestRes = await agent.app.bsky.feed.getFeed({
                feed: item.value,
                limit: 15,
              });
              const latest = latestRes.data.feed[0];
              if (latest) {
                const rec = latest.post.record as { text?: string; createdAt?: string };
                const authorName =
                  latest.post.author.displayName || latest.post.author.handle;
                subtitle = `${authorName}: ${rec.text || '(メディア)'}`;
                updatedAt = rec.createdAt || latest.post.indexedAt;
                unreadCount = countUnreadFeedPosts(
                  latestRes.data.feed,
                  feedLastSeenAt[item.value]
                );
              }
            } catch {
              // Ignore preview fetch error for individual feed
            }

            const roomId = `feed:${item.value}`;
            const summary: TalkRoomSummary = {
              id: roomId,
              kind: 'feed',
              title: gen.displayName,
              subtitle,
              avatar: gen.avatar,
              updatedAt,
              unreadCount,
              isPinned: pinnedRoomIds.includes(roomId) || Boolean(item.pinned),
              feedUri: item.value,
              feedType: 'feed',
              sortOrder: (savedOrderMap.get(item.value) ?? idx) + 2,
            };
            return summary;
          })
        );
        for (const r of feedRooms) {
          if (r) rooms.push(r);
        }
      }

      // Also include saved lists (type === 'list') and user's own lists
      const savedLists = savedV2.items.filter(
        (item) => item.type === 'list' && item.value.startsWith('at://')
      );
      const listUriSet = new Set<string>(savedLists.map((l) => l.value));
      const pinnedListSet = new Set<string>(
        savedLists.filter((l) => l.pinned).map((l) => l.value)
      );

      try {
        const myListsRes = await agent.app.bsky.graph.getLists({
          actor: agent.assertDid,
          limit: 30,
        });
        for (const l of myListsRes.data.lists) {
          listUriSet.add(l.uri);
        }
      } catch {
        // Ignore own lists fetch error
      }

      const listOffset = rooms.length;
      const listRooms = await Promise.all(
        Array.from(listUriSet).map(async (listUri, idx) => {
          try {
            const listRes = await agent.app.bsky.graph.getList({
              list: listUri,
              limit: 1,
            });
            const listView = listRes.data.list;
            let subtitle = listView.description?.split('\n')[0] || 'リスト';
            let updatedAt: string | undefined = listView.indexedAt;
            let unreadCount = 0;

            try {
              const latestRes = await agent.app.bsky.feed.getListFeed({
                list: listUri,
                limit: 15,
              });
              const latest = latestRes.data.feed[0];
              if (latest) {
                const rec = latest.post.record as { text?: string; createdAt?: string };
                const authorName =
                  latest.post.author.displayName || latest.post.author.handle;
                subtitle = `${authorName}: ${rec.text || '(メディア)'}`;
                updatedAt = rec.createdAt || latest.post.indexedAt;
                unreadCount = countUnreadFeedPosts(
                  latestRes.data.feed,
                  feedLastSeenAt[listUri]
                );
              }
            } catch {
              // Ignore preview error
            }

            const roomId = `list:${listUri}`;
            const summary: TalkRoomSummary = {
              id: roomId,
              kind: 'feed',
              title: listView.name,
              subtitle,
              avatar: listView.avatar,
              updatedAt,
              unreadCount,
              isPinned: pinnedRoomIds.includes(roomId) || pinnedListSet.has(listUri),
              feedUri: listUri,
              feedType: 'list',
              sortOrder: savedOrderMap.has(listUri)
                ? savedOrderMap.get(listUri)! + 2
                : listOffset + idx + 1000,
            };
            return summary;
          } catch {
            return null;
          }
        })
      );
      for (const r of listRooms) {
        if (r) rooms.push(r);
      }
    }
  } catch {
    // Return at least Following timeline
  }

  return rooms;
}

export async function fetchFeedPosts(params: {
  feedUri: string;
  cursor?: string;
  limit?: number;
}) {
  const agent = getAgent();
  const limit = params.limit ?? 30;

  if (params.feedUri === 'following') {
    const res = await agent.getTimeline({
      cursor: params.cursor,
      limit,
    });
    return {
      feed: res.data.feed,
      cursor: res.data.cursor,
    };
  }

  if (params.feedUri === 'my-account') {
    const res = await agent.getAuthorFeed({
      actor: agent.assertDid,
      filter: 'posts_with_replies',
      cursor: params.cursor,
      limit,
    });
    return {
      feed: res.data.feed,
      cursor: res.data.cursor,
    };
  }

  if (params.feedUri.includes('/app.bsky.graph.list/')) {
    const res = await agent.app.bsky.feed.getListFeed({
      list: params.feedUri,
      cursor: params.cursor,
      limit,
    });
    return {
      feed: res.data.feed,
      cursor: res.data.cursor,
    };
  }

  const res = await agent.app.bsky.feed.getFeed({
    feed: params.feedUri,
    cursor: params.cursor,
    limit,
  });
  return {
    feed: res.data.feed,
    cursor: res.data.cursor,
  };
}

export async function getFeedGeneratorInfo(feedUri: string) {
  if (feedUri === 'following') {
    return {
      uri: 'following',
      displayName: 'フォロー中 (Following)',
      description: 'フォローしているアカウントの投稿',
      avatar: undefined,
    };
  }
  const agent = getAgent();
  const res = await agent.app.bsky.feed.getFeedGenerator({ feed: feedUri });
  return res.data.view;
}

export interface PendingMediaAttachment {
  uri: string;
  kind: 'image' | 'video';
  mimeType: string;
  width?: number;
  height?: number;
  alt?: string;
}

async function readLocalUriAsBytes(uri: string): Promise<Uint8Array> {
  const response = await fetch(uri);
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function uploadVideoWithPolling(
  agent: ReturnType<typeof getAgent>,
  video: PendingMediaAttachment
) {
  const bytes = await readLocalUriAsBytes(video.uri);
  try {
    const videoProxy = agent.withProxy('bsky_video', 'did:web:video.bsky.app');
    const uploadRes = await videoProxy.app.bsky.video.uploadVideo(bytes, {
      encoding: 'video/mp4',
    });
    let status = uploadRes.data.jobStatus;
    let attempts = 0;
    while (
      !status.blob &&
      status.state !== 'JOB_STATE_FAILED' &&
      attempts < 30
    ) {
      await new Promise((r) => setTimeout(r, 1500));
      const poll = await videoProxy.app.bsky.video.getJobStatus({
        jobId: status.jobId,
      });
      status = poll.data.jobStatus;
      attempts += 1;
    }
    if (status.blob) {
      return status.blob;
    }
  } catch {
    // Fallback to direct PDS uploadBlob if video service proxy is unavailable
  }

  const uploaded = await agent.uploadBlob(bytes, {
    encoding: video.mimeType || 'video/mp4',
  });
  return uploaded.data.blob;
}

export type ReplyRule = 'everyone' | 'following' | 'mentioned' | 'nobody';

async function applyPostGates(params: {
  postUri: string;
  replyRule?: ReplyRule;
  allowQuote?: boolean;
}) {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) return;
  const rkey = new AtUri(params.postUri).rkey;

  if (params.replyRule && params.replyRule !== 'everyone') {
    const allow =
      params.replyRule === 'nobody'
        ? []
        : params.replyRule === 'following'
          ? [{ $type: 'app.bsky.feed.threadgate#followingRule' }]
          : [{ $type: 'app.bsky.feed.threadgate#mentionRule' }];

    await agent.app.bsky.feed.threadgate.create(
      { repo, rkey },
      {
        post: params.postUri,
        allow,
        createdAt: new Date().toISOString(),
      }
    );
  }

  if (params.allowQuote === false) {
    await agent.app.bsky.feed.postgate.create(
      { repo, rkey },
      {
        post: params.postUri,
        embeddingRules: [{ $type: 'app.bsky.feed.postgate#disableRule' }],
        createdAt: new Date().toISOString(),
      }
    );
  }
}

export async function createBlueskyPost(params: {
  text: string;
  replyTo?: {
    root: { uri: string; cid: string };
    parent: { uri: string; cid: string };
  };
  quote?: { uri: string; cid: string };
  media?: PendingMediaAttachment[];
  replyRule?: ReplyRule;
  allowQuote?: boolean;
}) {
  const agent = getAgent();
  const rt = new RichText({ text: params.text });
  await rt.detectFacets(agent);
  const facets = extractCashtagFacets(rt.text, rt.facets);

  const postRecord: Parameters<typeof agent.post>[0] = {
    text: rt.text,
    facets: facets.length > 0 ? facets : undefined,
    createdAt: new Date().toISOString(),
  };

  if (params.replyTo) {
    postRecord.reply = params.replyTo;
  }

  let mediaEmbed: Record<string, unknown> | undefined;

  if (params.media && params.media.length > 0) {
    const firstVideo = params.media.find((m) => m.kind === 'video');
    if (firstVideo) {
      const videoBlob = await uploadVideoWithPolling(agent, firstVideo);
      mediaEmbed = {
        $type: 'app.bsky.embed.video',
        video: videoBlob,
        alt: firstVideo.alt ?? '',
        ...(firstVideo.width && firstVideo.height
          ? {
              aspectRatio: {
                width: firstVideo.width,
                height: firstVideo.height,
              },
            }
          : {}),
      };
    } else {
      const images = params.media.filter((m) => m.kind === 'image').slice(0, 10);
      const uploadedImages = await Promise.all(
        images.map(async (img) => {
          const bytes = await readLocalUriAsBytes(img.uri);
          const uploaded = await agent.uploadBlob(bytes, {
            encoding: img.mimeType || 'image/jpeg',
          });
          return {
            image: uploaded.data.blob,
            alt: img.alt ?? '',
            width: img.width,
            height: img.height,
          };
        })
      );
      if (uploadedImages.length > 4) {
        mediaEmbed = {
          $type: 'app.bsky.embed.gallery',
          items: uploadedImages.map((u) => ({
            $type: 'app.bsky.embed.gallery#image',
            image: u.image,
            alt: u.alt,
            aspectRatio: {
              width: u.width || 1000,
              height: u.height || 1000,
            },
          })),
        };
      } else {
        mediaEmbed = {
          $type: 'app.bsky.embed.images',
          images: uploadedImages.map((u) => ({
            image: u.image,
            alt: u.alt,
            ...(u.width && u.height
              ? {
                  aspectRatio: {
                    width: u.width,
                    height: u.height,
                  },
                }
              : {}),
          })),
        };
      }
    }
  }

  if (params.quote && mediaEmbed) {
    postRecord.embed = {
      $type: 'app.bsky.embed.recordWithMedia',
      record: {
        $type: 'app.bsky.embed.record',
        record: {
          uri: params.quote.uri,
          cid: params.quote.cid,
        },
      },
      media: mediaEmbed as never,
    };
  } else if (params.quote) {
    postRecord.embed = {
      $type: 'app.bsky.embed.record',
      record: {
        uri: params.quote.uri,
        cid: params.quote.cid,
      },
    };
  } else if (mediaEmbed) {
    postRecord.embed = mediaEmbed as never;
  }

  const created = await agent.post(postRecord);
  await applyPostGates({
    postUri: created.uri,
    replyRule: params.replyRule,
    allowQuote: params.allowQuote,
  });
  return created;
}

export async function createBlueskyThread(params: {
  items: { text: string; media?: PendingMediaAttachment[] }[];
  replyTo?: {
    root: { uri: string; cid: string };
    parent: { uri: string; cid: string };
  };
  quote?: { uri: string; cid: string };
  replyRule?: ReplyRule;
  allowQuote?: boolean;
}) {
  if (params.items.length === 0) {
    throw new Error('投稿内容を入力してください');
  }

  let rootRef = params.replyTo?.root;
  let parentRef = params.replyTo?.parent;
  let firstCreated: { uri: string; cid: string } | null = null;

  for (let i = 0; i < params.items.length; i++) {
    const item = params.items[i];
    const created = await createBlueskyPost({
      text: item.text,
      media: item.media,
      replyTo:
        i === 0
          ? params.replyTo
          : rootRef && parentRef
            ? { root: rootRef, parent: parentRef }
            : undefined,
      quote: i === 0 ? params.quote : undefined,
      replyRule: i === 0 ? params.replyRule : undefined,
      allowQuote: params.allowQuote,
    });
    if (i === 0) {
      firstCreated = created;
      if (!rootRef) rootRef = { uri: created.uri, cid: created.cid };
    }
    parentRef = { uri: created.uri, cid: created.cid };
  }

  return firstCreated;
}

export async function togglePostLike(params: {
  uri: string;
  cid: string;
  currentLikeUri?: string;
}): Promise<string | undefined> {
  const agent = getAgent();
  if (params.currentLikeUri) {
    await agent.deleteLike(params.currentLikeUri);
    return undefined;
  }
  const res = await agent.like(params.uri, params.cid);
  return res.uri;
}

export async function togglePostRepost(params: {
  uri: string;
  cid: string;
  currentRepostUri?: string;
}): Promise<string | undefined> {
  const agent = getAgent();
  if (params.currentRepostUri) {
    await agent.deleteRepost(params.currentRepostUri);
    return undefined;
  }
  const res = await agent.repost(params.uri, params.cid);
  return res.uri;
}

export async function deleteBlueskyPost(uri: string) {
  const agent = getAgent();
  return agent.deletePost(uri);
}

export async function fetchPostThread(uri: string) {
  const agent = getAgent();
  const res = await agent.getPostThread({ uri, depth: 6, parentHeight: 80 });
  return res.data.thread;
}

export async function getSavedFeedEntries(): Promise<Record<string, string>> {
  const agent = getAgent();
  const prefRes = await agent.app.bsky.actor.getPreferences();
  const savedV2 = prefRes.data.preferences.find((p) =>
    AppBskyActorDefs.isSavedFeedsPrefV2(p)
  );
  const map: Record<string, string> = {};
  if (savedV2 && AppBskyActorDefs.isSavedFeedsPrefV2(savedV2)) {
    for (const item of savedV2.items) {
      if (item.type === 'feed') {
        map[item.value] = item.id;
      }
    }
  }
  return map;
}

export async function saveFeedToAccount(feedUri: string, pinned = true) {
  const agent = getAgent();
  return agent.addSavedFeeds([
    {
      type: 'feed',
      value: feedUri,
      pinned,
    },
  ]);
}

export async function removeSavedFeedFromAccount(savedId: string) {
  const agent = getAgent();
  return agent.removeSavedFeeds([savedId]);
}

export async function fetchPostLikes(uri: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.getLikes({ uri, cursor, limit: 50 });
  return {
    actors: res.data.likes.map((l) => l.actor),
    cursor: res.data.cursor,
  };
}

export async function fetchPostReposts(uri: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.getRepostedBy({ uri, cursor, limit: 50 });
  return {
    actors: res.data.repostedBy,
    cursor: res.data.cursor,
  };
}

export async function fetchPostQuotes(uri: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.app.bsky.feed.getQuotes({ uri, cursor, limit: 40 });
  return {
    posts: res.data.posts.map((post) => ({ post })),
    cursor: res.data.cursor,
  };
}

export async function searchPostsByHashtag(params: {
  tag: string;
  cursor?: string;
  limit?: number;
}): Promise<{ feed: AppBskyFeedDefs.FeedViewPost[]; cursor?: string }> {
  const agent = getAgent();
  const normalized = params.tag.replace(/^#/, '');
  const res = await agent.app.bsky.feed.searchPosts({
    q: `#${normalized}`,
    sort: 'latest',
    cursor: params.cursor,
    limit: params.limit ?? 30,
  });
  return {
    feed: res.data.posts.map((post) => ({ post })),
    cursor: res.data.cursor,
  };
}

export async function searchPostsByQuery(params: {
  q: string;
  author?: string;
  mentions?: string;
  since?: string;
  until?: string;
  lang?: string;
  cursor?: string;
  limit?: number;
}): Promise<{ feed: AppBskyFeedDefs.FeedViewPost[]; cursor?: string }> {
  const agent = getAgent();
  const res = await agent.app.bsky.feed.searchPosts({
    q: params.q.trim(),
    ...(params.author ? { author: params.author } : {}),
    ...(params.mentions ? { mentions: params.mentions } : {}),
    ...(params.since ? { since: params.since } : {}),
    ...(params.until ? { until: params.until } : {}),
    ...(params.lang ? { lang: params.lang } : {}),
    sort: 'latest',
    cursor: params.cursor,
    limit: params.limit ?? 30,
  });
  return {
    feed: res.data.posts.map((post) => ({ post })),
    cursor: res.data.cursor,
  };
}

export async function searchPopularFeeds(params: {
  query?: string;
  cursor?: string;
  limit?: number;
}): Promise<{ feeds: AppBskyFeedDefs.GeneratorView[]; cursor?: string }> {
  const agent = getAgent();
  const res = await agent.app.bsky.unspecced.getPopularFeedGenerators({
    query: params.query?.trim() || undefined,
    cursor: params.cursor,
    limit: params.limit ?? 25,
  });
  return {
    feeds: res.data.feeds,
    cursor: res.data.cursor,
  };
}

export async function getSavedFeedPrefs(): Promise<AppBskyActorDefs.SavedFeed[]> {
  const prefs = await getAgent().getPreferences();
  return prefs.savedFeeds ?? [];
}

export async function saveAndPinFeed(uri: string, type: 'feed' | 'list' = 'feed'): Promise<void> {
  await getAgent().addSavedFeeds([
    {
      type,
      value: uri,
      pinned: true,
    },
  ]);
}

export async function removeSavedFeed(id: string): Promise<void> {
  await getAgent().removeSavedFeeds([id]);
}

export async function overwriteSavedFeeds(
  items: AppBskyActorDefs.SavedFeed[]
): Promise<void> {
  await getAgent().overwriteSavedFeeds(items);
}

export async function fetchFeedGeneratorsMeta(
  uris: string[]
): Promise<AppBskyFeedDefs.GeneratorView[]> {
  if (uris.length === 0) return [];
  const res = await getAgent().app.bsky.feed.getFeedGenerators({ feeds: uris });
  return res.data.feeds;
}
