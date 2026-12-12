/// <reference types="jest" />
import type { AppBskyFeedDefs, ChatBskyConvoDefs } from '@atproto/api';

import {
  filterAndSortTalkRooms,
  isGroupConvo,
  isSensitiveLabels,
  mapConvoToTalkRoomSummary,
  mapDmMessageToChatMessage,
  mapFeedViewPostToChatMessage,
} from '../mappers';
import type { TalkRoomSummary } from '@/src/types/domain';

describe('ATProto mappers', () => {
  const selfDid = 'did:plc:self123';

  it('maps a FeedViewPost with reply and quote embed into ChatMessageItem', () => {
    const feedItem = {
      post: {
        uri: 'at://did:plc:self123/app.bsky.feed.post/3abc',
        cid: 'bafyreiself',
        author: {
          did: selfDid,
          handle: 'me.bsky.social',
          displayName: 'Me',
        },
        record: {
          $type: 'app.bsky.feed.post',
          text: 'これは返信と引用のテストです',
          createdAt: '2026-12-10T07:00:00.000Z',
        },
        indexedAt: '2026-12-10T07:00:00.000Z',
        likeCount: 5,
        repostCount: 2,
        replyCount: 1,
        embed: {
          $type: 'app.bsky.embed.record#view',
          record: {
            $type: 'app.bsky.embed.record#viewRecord',
            uri: 'at://did:plc:other/app.bsky.feed.post/quoted1',
            cid: 'bafyquote',
            author: {
              did: 'did:plc:other',
              handle: 'quoted.bsky.social',
              displayName: 'Quoted User',
            },
            value: {
              text: '引用元の投稿テキスト',
            },
            indexedAt: '2026-12-10T06:00:00.000Z',
          },
        },
      },
      reply: {
        root: {
          $type: 'app.bsky.feed.defs#postView',
          uri: 'at://did:plc:root/app.bsky.feed.post/root1',
          cid: 'bafyroot',
          author: { did: 'did:plc:root', handle: 'root.bsky.social' },
          record: { text: 'ルート投稿' },
          indexedAt: '2026-12-10T05:00:00.000Z',
        },
        parent: {
          $type: 'app.bsky.feed.defs#postView',
          uri: 'at://did:plc:parent/app.bsky.feed.post/parent1',
          cid: 'bafyparent',
          author: {
            did: 'did:plc:parent',
            handle: 'parent.bsky.social',
            displayName: 'Parent',
          },
          record: { text: '返信元のメッセージ' },
          indexedAt: '2026-12-10T06:30:00.000Z',
        },
      },
    } as unknown as AppBskyFeedDefs.FeedViewPost;

    const mapped = mapFeedViewPostToChatMessage(feedItem, selfDid);

    expect(mapped.isSelf).toBe(true);
    expect(mapped.text).toBe('これは返信と引用のテストです');
    expect(mapped.replyTo?.author.displayName).toBe('Parent');
    expect(mapped.replyTo?.text).toBe('返信元のメッセージ');
    expect(mapped.quote?.author.handle).toBe('quoted.bsky.social');
    expect(mapped.quote?.text).toBe('引用元の投稿テキスト');
    expect(mapped.likeCount).toBe(5);
    expect(mapped.viewCount).toBeUndefined();

    const withViewCount = mapFeedViewPostToChatMessage(
      {
        ...feedItem,
        post: { ...feedItem.post, viewCount: 256 } as unknown as AppBskyFeedDefs.PostView,
      },
      selfDid
    );
    expect(withViewCount.viewCount).toBe(256);

    const threadReplyWithoutItemReply = mapFeedViewPostToChatMessage(
      {
        post: {
          uri: 'at://did:plc:child/app.bsky.feed.post/child1',
          cid: 'bafychild1',
          author: { did: 'did:plc:child', handle: 'child.bsky.social' },
          record: {
            $type: 'app.bsky.feed.post',
            text: 'スレッド内の返信',
            createdAt: '2026-12-10T07:05:00.000Z',
            reply: {
              root: {
                uri: 'at://did:plc:root/app.bsky.feed.post/root1',
                cid: 'bafyroot1',
              },
              parent: {
                uri: 'at://did:plc:parent/app.bsky.feed.post/parent1',
                cid: 'bafyparent1',
              },
            },
          },
          indexedAt: '2026-12-10T07:05:00.000Z',
        },
      } as unknown as AppBskyFeedDefs.FeedViewPost,
      selfDid
    );
    expect(threadReplyWithoutItemReply.replyRootUri).toBe(
      'at://did:plc:root/app.bsky.feed.post/root1'
    );
    expect(threadReplyWithoutItemReply.replyRootCid).toBe('bafyroot1');
  });

  it('classifies direct DM vs group DM accurately', () => {
    const directConvo = {
      id: 'convo-1',
      rev: '1',
      muted: false,
      unreadCount: 2,
      kind: { $type: 'chat.bsky.convo.defs#directConvo' },
      members: [
        { did: selfDid, handle: 'me.bsky.social' },
        { did: 'did:plc:friend', handle: 'friend.bsky.social', displayName: 'Alice' },
      ],
    } as unknown as ChatBskyConvoDefs.ConvoView;

    const groupConvo = {
      id: 'convo-2',
      rev: '2',
      muted: false,
      unreadCount: 4,
      kind: {
        $type: 'chat.bsky.convo.defs#groupConvo',
        name: 'Bluesky開発部',
        memberCount: 5,
        memberLimit: 100,
        createdAt: '2026-12-10T00:00:00.000Z',
        lockStatus: 'unlocked',
        lockStatusModerationOverride: false,
      },
      members: [
        { did: selfDid, handle: 'me.bsky.social' },
        { did: 'did:plc:u1', handle: 'u1.bsky.social' },
        { did: 'did:plc:u2', handle: 'u2.bsky.social' },
      ],
    } as unknown as ChatBskyConvoDefs.ConvoView;

    expect(isGroupConvo(directConvo)).toBe(false);
    expect(isGroupConvo(groupConvo)).toBe(true);

    const directSummary = mapConvoToTalkRoomSummary(directConvo, selfDid, []);
    const groupSummary = mapConvoToTalkRoomSummary(groupConvo, selfDid, ['dm:convo-2']);

    expect(directSummary.kind).toBe('friend');
    expect(directSummary.title).toBe('Alice');
    expect(groupSummary.kind).toBe('group');
    expect(groupSummary.title).toBe('Bluesky開発部');
    expect(groupSummary.memberCount).toBe(5);
    expect(groupSummary.isPinned).toBe(true);
  });

  it('maps DM message with replyTo and reactions', () => {
    const msg = {
      $type: 'chat.bsky.convo.defs#messageView',
      id: 'msg-2',
      rev: '2',
      text: '了解です！',
      sentAt: '2026-12-10T07:10:00.000Z',
      sender: { did: 'did:plc:friend' },
      reactions: [{ value: '👍', sender: { did: selfDid }, createdAt: '2026-12-10T07:11:00.000Z' }],
      replyTo: {
        $type: 'chat.bsky.convo.defs#messageView',
        id: 'msg-1',
        rev: '1',
        text: '18時に集合でいい？',
        sentAt: '2026-12-10T07:09:00.000Z',
        sender: { did: selfDid },
      },
    } as unknown as ChatBskyConvoDefs.MessageView;

    const mapped = mapDmMessageToChatMessage(
      msg,
      'convo-1',
      [
        { did: selfDid, handle: 'me.bsky.social', displayName: 'Me' },
        { did: 'did:plc:friend', handle: 'friend.bsky.social', displayName: 'Alice' },
      ],
      selfDid
    );

    expect(mapped.isSelf).toBe(false);
    expect(mapped.replyTo?.text).toBe('18時に集合でいい？');
    expect(mapped.reactions).toEqual([{ value: '👍', senderDid: selfDid }]);
  });

  it('filters by tab & query and sorts pinned rooms first', () => {
    const rooms: TalkRoomSummary[] = [
      {
        id: 'feed:1',
        kind: 'feed',
        title: 'Tech Feed',
        subtitle: 'React Native',
        unreadCount: 0,
        isPinned: false,
        updatedAt: '2026-12-10T07:10:00.000Z',
      },
      {
        id: 'dm:1',
        kind: 'friend',
        title: 'Bob',
        subtitle: 'Hello',
        unreadCount: 1,
        isPinned: true,
        updatedAt: '2026-12-09T07:00:00.000Z',
      },
      {
        id: 'dm:2',
        kind: 'group',
        title: 'Dev Group',
        subtitle: 'Meeting',
        unreadCount: 0,
        isPinned: false,
        updatedAt: '2026-12-10T08:00:00.000Z',
      },
    ];

    const allSorted = filterAndSortTalkRooms(rooms, 'all', '');
    expect(allSorted.map((r) => r.id)).toEqual(['dm:1', 'feed:1', 'dm:2']);

    const orderedFeeds = filterAndSortTalkRooms(
      [
        {
          id: 'feed:b',
          kind: 'feed',
          title: 'Second Feed',
          subtitle: 'new',
          unreadCount: 0,
          isPinned: false,
          updatedAt: '2026-12-10T09:00:00.000Z',
          sortOrder: 1,
        },
        {
          id: 'feed:a',
          kind: 'feed',
          title: 'First Feed',
          subtitle: 'older',
          unreadCount: 0,
          isPinned: false,
          updatedAt: '2026-12-10T07:00:00.000Z',
          sortOrder: 0,
        },
      ],
      'feed',
      ''
    );
    expect(orderedFeeds.map((r) => r.id)).toEqual(['feed:a', 'feed:b']);

    const groupOnly = filterAndSortTalkRooms(rooms, 'group', '');
    expect(groupOnly.map((r) => r.id)).toEqual(['dm:2']);

    const searched = filterAndSortTalkRooms(rooms, 'all', 'react');
    expect(searched.map((r) => r.id)).toEqual(['feed:1']);
  });

  it('extracts video embed and sensitive content labels', () => {
    const videoPost = {
      post: {
        uri: 'at://did:plc:u1/app.bsky.feed.post/vid1',
        cid: 'cidvid1',
        author: { did: 'did:plc:u1', handle: 'vid.bsky.social' },
        record: { text: '動画テスト', createdAt: '2026-12-10T09:00:00.000Z' },
        indexedAt: '2026-12-10T09:00:00.000Z',
        labels: [{ val: 'sexual' }],
        embed: {
          $type: 'app.bsky.embed.video#view',
          cid: 'bafyvid',
          playlist: 'https://video.bsky.app/watch/vid1/playlist.m3u8',
          thumbnail: 'https://video.bsky.app/watch/vid1/thumb.jpg',
          alt: 'sample video',
        },
      },
    } as unknown as AppBskyFeedDefs.FeedViewPost;

    const mapped = mapFeedViewPostToChatMessage(videoPost, selfDid);
    expect(mapped.video?.playlist).toBe('https://video.bsky.app/watch/vid1/playlist.m3u8');
    expect(mapped.video?.alt).toBe('sample video');
    expect(isSensitiveLabels(mapped.labels)).toBe(true);
    expect(isSensitiveLabels(['safe'])).toBe(false);
  });
});
