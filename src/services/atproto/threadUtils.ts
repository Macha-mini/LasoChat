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

  for (const r of rootThread.replies) {
    if (AppBskyFeedDefs.isNotFoundPost(r)) {
      const nf = r as AppBskyFeedDefs.NotFoundPost;
      entries.push({
        kind: 'placeholder',
        uri: nf.uri,
        reason: 'not_found',
        showThreadLineTop: false,
        showThreadLineBottom: false,
      });
      continue;
    }
    if (AppBskyFeedDefs.isBlockedPost(r)) {
      const bp = r as AppBskyFeedDefs.BlockedPost;
      entries.push({
        kind: 'placeholder',
        uri: bp.uri,
        reason: 'blocked',
        showThreadLineTop: false,
        showThreadLineBottom: false,
      });
      continue;
    }
    if (!AppBskyFeedDefs.isThreadViewPost(r)) continue;

    const branch: AppBskyFeedDefs.ThreadViewPost[] = [];
    const seenReplyUris = new Set<string>([rootThread.post.uri]);
    let curr: AppBskyFeedDefs.ThreadViewPost | null =
      r as AppBskyFeedDefs.ThreadViewPost;
    let branchMoreTarget: { uri: string; extraCount?: number } | null = null;

    while (curr && !seenReplyUris.has(curr.post.uri)) {
      seenReplyUris.add(curr.post.uri);
      branch.push(curr);

      const childReplies = curr.replies ?? [];
      const firstValidChild = childReplies.find((c) =>
        AppBskyFeedDefs.isThreadViewPost(c)
      ) as AppBskyFeedDefs.ThreadViewPost | undefined;

      if (childReplies.length > 1 && !branchMoreTarget) {
        branchMoreTarget = {
          uri: curr.post.uri,
          extraCount: childReplies.length - 1,
        };
      }

      if (firstValidChild) {
        curr = firstValidChild;
      } else {
        if ((curr.post.replyCount ?? 0) > 0 && childReplies.length === 0) {
          branchMoreTarget = {
            uri: curr.post.uri,
            extraCount: curr.post.replyCount,
          };
        }
        curr = null;
      }
    }

    for (let i = 0; i < branch.length; i++) {
      const nodeItem = branch[i];
      entries.push({
        kind: 'post',
        item: { post: nodeItem.post },
        isFocus: false,
        showThreadLineTop: i > 0,
        showThreadLineBottom: i < branch.length - 1,
      });
    }

    if (branchMoreTarget) {
      entries.push({
        kind: 'more_replies',
        targetUri: branchMoreTarget.uri,
        extraCount: branchMoreTarget.extraCount,
      });
    }
  }

  return entries;
}
