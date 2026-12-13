import { buildThreadEntries } from '@/src/services/atproto/threadUtils';

function makePost(uri: string, replyCount = 0) {
  return {
    uri,
    cid: `cid-${uri}`,
    author: {
      did: 'did:plc:user',
      handle: 'user.bsky.social',
    },
    record: {
      $type: 'app.bsky.feed.post',
      text: `post ${uri}`,
      createdAt: '2026-12-11T00:00:00.000Z',
    },
    indexedAt: '2026-12-11T00:00:00.000Z',
    replyCount,
  };
}

function makeThreadNode(
  uri: string,
  opts?: {
    parent?: unknown;
    replies?: unknown[];
    replyCount?: number;
  }
) {
  return {
    $type: 'app.bsky.feed.defs#threadViewPost',
    post: makePost(uri, opts?.replyCount ?? 0),
    parent: opts?.parent,
    replies: opts?.replies,
  };
}

describe('buildThreadEntries', () => {
  it('renders full ancestor chain and 4+ levels of nested replies', () => {
    const p1 = makeThreadNode('at://p1');
    const p2 = makeThreadNode('at://p2', { parent: p1 });

    const r4 = makeThreadNode('at://r4');
    const r3 = makeThreadNode('at://r3', { replies: [r4] });
    const r2 = makeThreadNode('at://r2', { replies: [r3] });
    const r1 = makeThreadNode('at://r1', { replies: [r2] });

    const focus = makeThreadNode('at://focus', {
      parent: p2,
      replies: [r1],
    });

    const entries = buildThreadEntries(focus);
    const uris = entries.map((e) => (e.kind === 'post' ? e.item.post.uri : e.kind));

    expect(uris).toEqual([
      'at://p1',
      'at://p2',
      'at://focus',
      'at://r1',
      'at://r2',
      'at://r3',
      'at://r4',
    ]);

    const r3Entry = entries.find((e) => e.kind === 'post' && e.item.post.uri === 'at://r3');
    expect(r3Entry).toMatchObject({
      kind: 'post',
      showThreadLineTop: true,
      showThreadLineBottom: true,
    });
  });

  it('emits placeholder for deleted parent and expands all reply branches at once', () => {
    const deletedParent = {
      $type: 'app.bsky.feed.defs#notFoundPost',
      uri: 'at://deleted',
      notFound: true,
    };

    const r1a = makeThreadNode('at://r1a');
    const r1b = makeThreadNode('at://r1b', { replyCount: 2 });
    const r1 = makeThreadNode('at://r1', { replies: [r1a, r1b], replyCount: 2 });

    const focus = makeThreadNode('at://focus', {
      parent: deletedParent,
      replies: [r1],
    });

    const entries = buildThreadEntries(focus);
    expect(entries[0]).toMatchObject({
      kind: 'placeholder',
      reason: 'not_found',
      showThreadLineBottom: true,
    });

    const uris = entries
      .filter((e): e is Extract<typeof e, { kind: 'post' }> => e.kind === 'post')
      .map((e) => e.item.post.uri);
    expect(uris).toEqual(['at://focus', 'at://r1', 'at://r1a', 'at://r1b']);

    expect(entries[entries.length - 1]).toMatchObject({
      kind: 'more_replies',
      targetUri: 'at://r1b',
      extraCount: 2,
    });
  });
});
