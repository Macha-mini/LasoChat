import {
  AppBskyEmbedExternal,
  AppBskyEmbedGallery,
  AppBskyEmbedImages,
  AppBskyEmbedRecord,
  AppBskyEmbedRecordWithMedia,
  AppBskyEmbedVideo,
  AppBskyFeedDefs,
  AppBskyFeedPost,
  ChatBskyConvoDefs,
} from '@atproto/api';

import type {
  ChatExternalEmbed,
  ChatImageAttachment,
  ChatMessageItem,
  ChatQuoteEmbed,
  ChatReplyPreview,
  ChatVideoAttachment,
  TalkFolderTab,
  TalkRoomAuthor,
  TalkRoomSummary,
} from '@/src/types/domain';

const SENSITIVE_LABEL_VALUES = new Set([
  'porn',
  'sexual',
  'nudity',
  'graphic-media',
  'gore',
  'nsfw',
  '!warn',
]);

export function isSensitiveLabels(labels?: string[]): boolean {
  if (!labels || labels.length === 0) return false;
  return labels.some((l) => SENSITIVE_LABEL_VALUES.has(l.toLowerCase()));
}

function toAuthor(actor?: {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}): TalkRoomAuthor {
  return {
    did: actor?.did ?? 'unknown',
    handle: actor?.handle ?? 'unknown',
    displayName: actor?.displayName,
    avatar: actor?.avatar,
  };
}

function extractImages(embed: unknown): ChatImageAttachment[] | undefined {
  if (!embed) return undefined;
  const target = AppBskyEmbedRecordWithMedia.isView(embed)
    ? (embed as AppBskyEmbedRecordWithMedia.View).media
    : embed;

  if (AppBskyEmbedImages.isView(target)) {
    const view = target as AppBskyEmbedImages.View;
    return view.images.map((img) => ({
      thumb: img.thumb,
      fullsize: img.fullsize,
      alt: img.alt,
      aspectRatio: img.aspectRatio,
    }));
  }
  if (AppBskyEmbedGallery.isView(target)) {
    const gallery = target as AppBskyEmbedGallery.View;
    const mapped: ChatImageAttachment[] = [];
    for (const item of gallery.items) {
      if (AppBskyEmbedGallery.isViewImage(item)) {
        mapped.push({
          thumb: item.thumbnail,
          fullsize: item.fullsize,
          alt: item.alt,
          aspectRatio: item.aspectRatio,
        });
      }
    }
    return mapped.length > 0 ? mapped : undefined;
  }
  return undefined;
}

function extractVideo(embed: unknown): ChatVideoAttachment | undefined {
  if (!embed) return undefined;
  const target = AppBskyEmbedRecordWithMedia.isView(embed)
    ? (embed as AppBskyEmbedRecordWithMedia.View).media
    : embed;
  if (AppBskyEmbedVideo.isView(target)) {
    const v = target as AppBskyEmbedVideo.View;
    return {
      playlist: v.playlist,
      thumbnail: v.thumbnail,
      alt: v.alt,
      aspectRatio: v.aspectRatio,
    };
  }
  return undefined;
}

function extractExternal(embed: unknown): ChatExternalEmbed | undefined {
  if (!embed) return undefined;
  const target = AppBskyEmbedRecordWithMedia.isView(embed)
    ? (embed as AppBskyEmbedRecordWithMedia.View).media
    : embed;
  if (AppBskyEmbedExternal.isView(target)) {
    const extView = target as AppBskyEmbedExternal.View;
    return {
      uri: extView.external.uri,
      title: extView.external.title,
      description: extView.external.description,
      thumb: extView.external.thumb,
    };
  }
  return undefined;
}

function extractQuote(embed: unknown): ChatQuoteEmbed | undefined {
  if (!embed) return undefined;
  let recordView: unknown = null;

  if (AppBskyEmbedRecord.isView(embed)) {
    recordView = (embed as AppBskyEmbedRecord.View).record;
  } else if (AppBskyEmbedRecordWithMedia.isView(embed)) {
    recordView = (embed as AppBskyEmbedRecordWithMedia.View).record.record;
  }

  if (!recordView || !AppBskyEmbedRecord.isViewRecord(recordView)) {
    return undefined;
  }

  const viewRec = recordView as AppBskyEmbedRecord.ViewRecord;
  const recordValue = viewRec.value as { text?: string; createdAt?: string } | undefined;
  const nestedImages = viewRec.embeds?.flatMap((e) => extractImages(e) ?? []);

  return {
    uri: viewRec.uri,
    cid: viewRec.cid,
    author: toAuthor(viewRec.author),
    text: recordValue?.text ?? '',
    indexedAt: viewRec.indexedAt,
    images: nestedImages && nestedImages.length > 0 ? nestedImages : undefined,
  };
}

function extractFeedReplyPreview(reply?: AppBskyFeedDefs.ReplyRef): {
  replyTo?: ChatReplyPreview;
  replyRootUri?: string;
  replyRootCid?: string;
} {
  if (!reply) return {};

  let replyRootUri: string | undefined;
  let replyRootCid: string | undefined;

  if (AppBskyFeedDefs.isPostView(reply.root)) {
    replyRootUri = reply.root.uri;
    replyRootCid = reply.root.cid;
  }

  if (AppBskyFeedDefs.isPostView(reply.parent)) {
    const parentRec = reply.parent.record as { text?: string } | undefined;
    return {
      replyRootUri,
      replyRootCid,
      replyTo: {
        uri: reply.parent.uri,
        cid: reply.parent.cid,
        author: toAuthor(reply.parent.author),
        text: parentRec?.text ?? '',
      },
    };
  }

  return { replyRootUri, replyRootCid };
}

export function mapFeedViewPostToChatMessage(
  item: AppBskyFeedDefs.FeedViewPost,
  selfDid: string
): ChatMessageItem {
  const post = item.post;
  const record = (
    AppBskyFeedPost.isRecord(post.record)
      ? post.record
      : post.record
  ) as Partial<AppBskyFeedPost.Record> | undefined;

  const { replyTo, replyRootUri, replyRootCid } = extractFeedReplyPreview(item.reply);
  const recordRootUri = record?.reply?.root?.uri;
  const recordRootCid = record?.reply?.root?.cid;
  const repostReason = AppBskyFeedDefs.isReasonRepost(item.reason)
    ? (item.reason as AppBskyFeedDefs.ReasonRepost)
    : undefined;
  const repostedBy = repostReason
    ? repostReason.by.displayName || repostReason.by.handle
    : undefined;
  const repostedByDid = repostReason?.by.did;

  return {
    id: repostReason ? `${post.uri}:${post.cid}:rp:${repostReason.indexedAt}` : `${post.uri}:${post.cid}`,
    source: 'feed',
    uri: post.uri,
    cid: post.cid,
    replyRootUri: replyRootUri ?? recordRootUri ?? post.uri,
    replyRootCid: replyRootCid ?? recordRootCid ?? post.cid,
    author: toAuthor(post.author),
    isSelf: post.author.did === selfDid,
    repostedBy,
    repostedByDid,
    text: record?.text ?? '',
    facets: record?.facets,
    createdAt: record?.createdAt ?? post.indexedAt,
    replyTo,
    quote: extractQuote(post.embed),
    images: extractImages(post.embed),
    video: extractVideo(post.embed),
    external: extractExternal(post.embed),
    labels: post.labels?.map((l) => l.val),
    likeCount: post.likeCount ?? 0,
    repostCount: post.repostCount ?? 0,
    replyCount: post.replyCount ?? 0,
    quoteCount: post.quoteCount ?? 0,
    viewCount:
      typeof (post as { viewCount?: number }).viewCount === 'number'
        ? (post as { viewCount?: number }).viewCount
        : undefined,
    viewerLikeUri: post.viewer?.like,
    viewerRepostUri: post.viewer?.repost,
    viewerBookmarked: post.viewer?.bookmarked,
  };
}

export function isGroupConvo(convo: ChatBskyConvoDefs.ConvoView): boolean {
  if (ChatBskyConvoDefs.isGroupConvo(convo.kind)) {
    return true;
  }
  return convo.members.length > 2;
}

export function mapConvoToTalkRoomSummary(
  convo: ChatBskyConvoDefs.ConvoView,
  selfDid: string,
  pinnedRoomIds: string[]
): TalkRoomSummary {
  const group = isGroupConvo(convo);
  const others = convo.members.filter((m) => m.did !== selfDid);
  const primaryOther = others[0] ?? convo.members[0];

  let title = primaryOther?.displayName || primaryOther?.handle || 'ダイレクトメッセージ';
  let memberCount: number | undefined;
  let memberAvatars: string[] | undefined;

  if (group) {
    if (ChatBskyConvoDefs.isGroupConvo(convo.kind)) {
      title = convo.kind.name || others.map((m) => m.displayName || m.handle).join(', ') || 'グループ';
      memberCount = convo.kind.memberCount;
    } else {
      title = others.map((m) => m.displayName || m.handle).join(', ') || 'グループ';
      memberCount = convo.members.length;
    }
    memberAvatars = others
      .map((m) => m.avatar)
      .filter((a): a is string => Boolean(a))
      .slice(0, 4);
  }

  let subtitle = 'メッセージはまだありません';
  let updatedAt: string | undefined;

  if (convo.lastMessage) {
    if (ChatBskyConvoDefs.isMessageView(convo.lastMessage)) {
      const lastMsg = convo.lastMessage as ChatBskyConvoDefs.MessageView;
      const sender = convo.members.find((m) => m.did === lastMsg.sender?.did);
      const prefix =
        group && sender && sender.did !== selfDid
          ? `${sender.displayName || sender.handle}: `
          : lastMsg.sender.did === selfDid
            ? 'あなた: '
            : '';
      subtitle = `${prefix}${lastMsg.text || '(添付あり)'}`;
      updatedAt = lastMsg.sentAt;
    } else if (ChatBskyConvoDefs.isDeletedMessageView(convo.lastMessage)) {
      subtitle = 'メッセージが削除されました';
      updatedAt = convo.lastMessage.sentAt;
    } else if (ChatBskyConvoDefs.isSystemMessageView(convo.lastMessage)) {
      subtitle = 'グループ設定が更新されました';
      updatedAt = convo.lastMessage.sentAt;
    }
  }

  const roomId = `dm:${convo.id}`;

  return {
    id: roomId,
    kind: group ? 'group' : 'friend',
    title,
    subtitle,
    avatar: group ? undefined : primaryOther?.avatar,
    memberAvatars,
    memberCount,
    updatedAt,
    unreadCount: convo.unreadCount ?? 0,
    isPinned: pinnedRoomIds.includes(roomId),
    isMuted: convo.muted,
    convoId: convo.id,
    peerDid: group ? undefined : primaryOther?.did,
  };
}

export function mapDmMessageToChatMessage(
  msg:
    | ChatBskyConvoDefs.MessageView
    | ChatBskyConvoDefs.DeletedMessageView
    | ChatBskyConvoDefs.SystemMessageView
    | { $type: string; id?: string; sentAt?: string },
  convoId: string,
  members: ChatBskyConvoDefs.ConvoView['members'],
  selfDid: string
): ChatMessageItem {
  const findAuthor = (did?: string): TalkRoomAuthor => {
    const found = members.find((m) => m.did === did);
    return toAuthor(found ?? (did ? { did, handle: did } : undefined));
  };

  if (ChatBskyConvoDefs.isSystemMessageView(msg)) {
    return {
      id: msg.id,
      source: 'dm',
      convoId,
      author: { did: 'system', handle: 'system', displayName: 'システム' },
      isSelf: false,
      text: 'グループの変更が行われました',
      createdAt: msg.sentAt,
      isSystem: true,
    };
  }

  if (ChatBskyConvoDefs.isDeletedMessageView(msg)) {
    return {
      id: msg.id,
      source: 'dm',
      convoId,
      author: findAuthor(msg.sender.did),
      isSelf: msg.sender.did === selfDid,
      text: 'メッセージの送信を取り消しました',
      createdAt: msg.sentAt,
      isSystem: true,
    };
  }

  if (!ChatBskyConvoDefs.isMessageView(msg)) {
    return {
      id: msg.id ?? `unknown-${Date.now()}`,
      source: 'dm',
      convoId,
      author: { did: 'unknown', handle: 'unknown' },
      isSelf: false,
      text: '',
      createdAt: msg.sentAt ?? new Date().toISOString(),
    };
  }

  let replyTo: ChatReplyPreview | undefined;
  if (msg.replyTo && ChatBskyConvoDefs.isMessageView(msg.replyTo)) {
    replyTo = {
      messageId: msg.replyTo.id,
      author: findAuthor(msg.replyTo.sender.did),
      text: msg.replyTo.text,
    };
  }

  return {
    id: msg.id,
    source: 'dm',
    convoId,
    author: findAuthor(msg.sender.did),
    isSelf: msg.sender.did === selfDid,
    text: msg.text,
    facets: msg.facets,
    createdAt: msg.sentAt,
    replyTo,
    quote: extractQuote(msg.embed),
    reactions: msg.reactions?.map((r) => ({
      value: r.value,
      senderDid: r.sender.did,
    })),
  };
}

export function filterAndSortTalkRooms(
  rooms: TalkRoomSummary[],
  tab: TalkFolderTab,
  query: string
): TalkRoomSummary[] {
  const q = query.trim().toLowerCase();

  const filtered = rooms.filter((room) => {
    if (tab !== 'all' && room.kind !== tab) {
      return false;
    }
    if (!q) return true;
    return (
      room.title.toLowerCase().includes(q) ||
      room.subtitle.toLowerCase().includes(q)
    );
  });

  return filtered.sort((a, b) => {
    if (a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    const aIsFeed = a.kind === 'feed';
    const bIsFeed = b.kind === 'feed';
    if (aIsFeed !== bIsFeed) {
      return aIsFeed ? -1 : 1;
    }
    if (aIsFeed && bIsFeed) {
      const orderA = a.sortOrder ?? 9999;
      const orderB = b.sortOrder ?? 9999;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
    }
    const timeA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const timeB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    if (timeA !== timeB) {
      return timeB - timeA;
    }
    return a.title.localeCompare(b.title);
  });
}
