/// <reference types="jest" />
import { render } from '@testing-library/react-native';
import React from 'react';

import { MessageBubble } from '../MessageBubble';
import type { ChatMessageItem } from '@/src/types/domain';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
}));

jest.mock('expo-image', () => ({
  Image: 'Image',
}));

describe('MessageBubble', () => {
  it('renders reply header and nested quote card inside the bubble', async () => {
    const msg: ChatMessageItem = {
      id: 'm1',
      source: 'feed',
      author: {
        did: 'did:plc:u1',
        handle: 'alice.bsky.social',
        displayName: 'Alice',
      },
      isSelf: false,
      text: 'これは返信付きの引用投稿です',
      createdAt: '2026-12-10T07:30:00.000Z',
      replyTo: {
        author: {
          did: 'did:plc:u2',
          handle: 'bob.bsky.social',
          displayName: 'Bob',
        },
        text: '元メッセージ',
      },
      quote: {
        uri: 'at://did:plc:u3/app.bsky.feed.post/1',
        cid: 'cid1',
        author: {
          did: 'did:plc:u3',
          handle: 'carol.bsky.social',
          displayName: 'Carol',
        },
        text: 'バブル内に包含される引用メッセージ',
      },
    };

    const { getByText } = await render(<MessageBubble message={msg} />);

    expect(getByText('Alice')).toBeTruthy();
    expect(getByText('Bob')).toBeTruthy();
    expect(getByText('元メッセージ')).toBeTruthy();
    expect(getByText('これは返信付きの引用投稿です')).toBeTruthy();
    expect(getByText('Carol')).toBeTruthy();
    expect(getByText('バブル内に包含される引用メッセージ')).toBeTruthy();
  });
});
