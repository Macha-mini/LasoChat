import type { AppBskyRichtextFacet } from '@atproto/api';

export type TalkFolderTab = 'all' | 'feed' | 'friend' | 'group' | 'spaces';

export type TalkRoomKind = 'feed' | 'friend' | 'group' | 'spaces';

export interface TalkRoomAuthor {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

export interface TalkRoomSummary {
  id: string;
  kind: TalkRoomKind;
  title: string;
  subtitle: string;
  avatar?: string;
  memberAvatars?: string[];
  memberCount?: number;
  updatedAt?: string;
  unreadCount: number;
  isPinned: boolean;
  isMuted?: boolean;
  /** Feed room: AT-URI of feed generator, or 'following' for home timeline */
  feedUri?: string;
  feedType?: 'timeline' | 'feed' | 'list';
  /** DM room: conversation ID */
  convoId?: string;
  /** Bluelines Spaces chat / 1:1 DM peer DID */
  peerDid?: string;
  /** Preserves Bluesky feed list order */
  sortOrder?: number;
}

export interface ChatImageAttachment {
  thumb: string;
  fullsize: string;
  alt?: string;
  aspectRatio?: { width: number; height: number };
}

export interface ChatVideoAttachment {
  playlist: string;
  thumbnail?: string;
  alt?: string;
  aspectRatio?: { width: number; height: number };
}

export interface ChatExternalEmbed {
  uri: string;
  title: string;
  description: string;
  thumb?: string;
}

export interface ChatQuoteEmbed {
  uri: string;
  cid: string;
  author: TalkRoomAuthor;
  text: string;
  indexedAt?: string;
  images?: ChatImageAttachment[];
}

export interface ChatReplyPreview {
  uri?: string;
  cid?: string;
  messageId?: string;
  author: TalkRoomAuthor;
  text: string;
}

export interface ChatReactionItem {
  value: string;
  senderDid: string;
}

export interface ChatMessageItem {
  id: string;
  source: 'feed' | 'dm';
  /** Feed post URI & CID (only for feed source) */
  uri?: string;
  cid?: string;
  /** Feed reply root reference */
  replyRootUri?: string;
  replyRootCid?: string;
  /** DM convo ID */
  convoId?: string;
  author: TalkRoomAuthor;
  isSelf: boolean;
  text: string;
  facets?: AppBskyRichtextFacet.Main[];
  createdAt: string;
  replyTo?: ChatReplyPreview;
  quote?: ChatQuoteEmbed;
  images?: ChatImageAttachment[];
  video?: ChatVideoAttachment;
  external?: ChatExternalEmbed;
  /** ATProto moderation / content labels on this post */
  labels?: string[];
  /** Feed repost attribution */
  repostedBy?: string;
  repostedByDid?: string;
  /** Feed engagement */
  likeCount?: number;
  repostCount?: number;
  replyCount?: number;
  quoteCount?: number;
  viewCount?: number;
  viewerLikeUri?: string;
  viewerRepostUri?: string;
  viewerBookmarked?: boolean;
  /** DM reactions */
  reactions?: ChatReactionItem[];
  isSystem?: boolean;
}
