import { AppBskyFeedDefs } from '@atproto/api';

export type ThreadEntry =
  | {
      kind: 'post';
      item: AppBskyFeedDefs.FeedViewPost;
      isFocus: boolean;
      showThreadLineTop: boolean;
      showThreadLineBottom: boolean;
    }
  | {
      kind: 'placeholder';
      uri: string;
      reason: 'not_found' | 'blocked';
      showThreadLineTop: boolean;
      showThreadLineBottom: boolean;
    }
  | {
      kind: 'more_replies';
      targetUri: string;
      extraCount?: number;
    };

/**
 * Builds a flattened list of thread entries matching Bluesky's thread view:
 * - Full ancestor chain above the focus post (including deleted/blocked placeholders)
 * - Focus post
 * - Top-level reply branches, each walking all fetched descendant levels
 *   along the primary chain plus a "more replies" link when a branch continues
 *   or has sibling replies.
 */
export function buildThreadEntries(node: unknown): ThreadEntry[] {
  if (!AppBskyFeedDefs.isThreadViewPost(node)) return [];
  const rootThread = node as AppBskyFeedDefs.ThreadViewPost;

  const parentEntries: ThreadEntry[] = [];
  let currParent: unknown = rootThread.parent;
  const seenParentUris = new Set<string>([rootThread.post.uri]);

  while (currParent) {
    if (AppBskyFeedDefs.isThreadViewPost(currParent)) {
      const p = currParent as AppBskyFeedDefs.ThreadViewPost;
      if (seenParentUris.has(p.post.uri)) break;
      seenParentUris.add(p.post.uri);
      parentEntries.unshift({
        kind: 'post',
        item: { post: p.post },
        isFocus: false,
        showThreadLineTop: false,
        showThreadLineBottom: true,
      });
      currParent = p.parent;
      continue;
    }

    if (AppBskyFeedDefs.isNotFoundPost(currParent)) {
      const nf = currParent as AppBskyFeedDefs.NotFoundPost;
      parentEntries.unshift({
        kind: 'placeholder',
        uri: nf.uri,
        reason: 'not_found',
        showThreadLineTop: false,
        showThreadLineBottom: true,
      });
      break;
    }

    if (AppBskyFeedDefs.isBlockedPost(currParent)) {
      const bp = currParent as AppBskyFeedDefs.BlockedPost;
      parentEntries.unshift({
        kind: 'placeholder',
        uri: bp.uri,
        reason: 'blocked',
        showThreadLineTop: false,
        showThreadLineBottom: true,
      });
      break;
    }

    break;
  }

  for (let i = 0; i < parentEntries.length; i++) {
    const entry = parentEntries[i];
    if (entry.kind === 'post' || entry.kind === 'placeholder') {
      entry.showThreadLineTop = i > 0;
      entry.showThreadLineBottom = true;
    }
  }

  const entries: ThreadEntry[] = [
    ...parentEntries,
    {
      kind: 'post',
      item: { post: rootThread.post },
      isFocus: true,
      showThreadLineTop: parentEntries.length > 0,
      showThreadLineBottom: false,
    },
  ];

  if (!rootThread.replies || rootThread.replies.length === 0) {
    return entries;
  }

  const seenReplyUris = new Set<string>([rootThread.post.uri]);

  const appendReplySubtree = (node: unknown, connectFromParent: boolean): void => {
    if (AppBskyFeedDefs.isNotFoundPost(node)) {
      const nf = node as AppBskyFeedDefs.NotFoundPost;
      entries.push({
        kind: 'placeholder',
        uri: nf.uri,
        reason: 'not_found',
        showThreadLineTop: connectFromParent,
        showThreadLineBottom: false,
      });
      return;
    }

    if (AppBskyFeedDefs.isBlockedPost(node)) {
      const bp = node as AppBskyFeedDefs.BlockedPost;
      entries.push({
        kind: 'placeholder',
        uri: bp.uri,
        reason: 'blocked',
        showThreadLineTop: connectFromParent,
        showThreadLineBottom: false,
      });
      return;
    }

    if (!AppBskyFeedDefs.isThreadViewPost(node)) return;
    const tvp = node as AppBskyFeedDefs.ThreadViewPost;
    if (seenReplyUris.has(tvp.post.uri)) return;
    seenReplyUris.add(tvp.post.uri);

    const childReplies = (tvp.replies ?? []).filter(
      (c) =>
        AppBskyFeedDefs.isThreadViewPost(c) ||
        AppBskyFeedDefs.isNotFoundPost(c) ||
        AppBskyFeedDefs.isBlockedPost(c)
    );
    const hasConnectedChild = childReplies.length > 0;

    entries.push({
      kind: 'post',
      item: { post: tvp.post },
      isFocus: false,
      showThreadLineTop: connectFromParent,
      showThreadLineBottom: hasConnectedChild,
    });

    if (childReplies.length === 0) {
      if ((tvp.post.replyCount ?? 0) > 0) {
        entries.push({
          kind: 'more_replies',
          targetUri: tvp.post.uri,
          extraCount: tvp.post.replyCount,
        });
      }
      return;
    }

    childReplies.forEach((child, idx) => {
      appendReplySubtree(child, idx === 0);
    });
  };

  for (const r of rootThread.replies) {
    appendReplySubtree(r, false);
  }

  return entries;
}
