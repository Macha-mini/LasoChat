import { AppBskyGraphDefs, AtUri } from '@atproto/api';

import { getAgent } from './client';

export async function fetchProfile(actor: string) {
  const agent = getAgent();
  const res = await agent.getProfile({ actor });
  return res.data;
}

export async function fetchFollows(actor: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.getFollows({ actor, cursor, limit: 40 });
  return {
    follows: res.data.follows,
    cursor: res.data.cursor,
  };
}

export async function fetchFollowers(actor: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.getFollowers({ actor, cursor, limit: 40 });
  return {
    followers: res.data.followers,
    cursor: res.data.cursor,
  };
}

export async function searchActors(query: string) {
  const agent = getAgent();
  const res = await agent.searchActors({ q: query, limit: 20 });
  return res.data.actors;
}

export async function fetchSuggestedFeeds() {
  const agent = getAgent();
  const res = await agent.app.bsky.feed.getSuggestedFeeds({ limit: 20 });
  return res.data.feeds;
}

export async function fetchPopularFeeds(query?: string, cursor?: string) {
  const agent = getAgent();
  const res = await agent.app.bsky.unspecced.getPopularFeedGenerators({
    query: query?.trim() || undefined,
    cursor,
    limit: 30,
  });
  return {
    feeds: res.data.feeds,
    cursor: res.data.cursor,
  };
}

export async function fetchAuthorFeed(params: {
  actor: string;
  filter?: 'posts_with_replies' | 'posts_no_replies' | 'posts_with_media';
  cursor?: string;
}) {
  const agent = getAgent();
  const res = await agent.getAuthorFeed({
    actor: params.actor,
    filter: params.filter ?? 'posts_no_replies',
    cursor: params.cursor,
    limit: 30,
  });
  return {
    feed: res.data.feed,
    cursor: res.data.cursor,
  };
}

export async function fetchActorLikes(params: {
  actor: string;
  cursor?: string;
}) {
  const agent = getAgent();
  const res = await agent.app.bsky.feed.getActorLikes({
    actor: params.actor,
    cursor: params.cursor,
    limit: 30,
  });
  return {
    feed: res.data.feed,
    cursor: res.data.cursor,
  };
}

export async function fetchActorFeeds(params: {
  actor: string;
  cursor?: string;
}) {
  const agent = getAgent();
  const res = await agent.app.bsky.feed.getActorFeeds({
    actor: params.actor,
    cursor: params.cursor,
    limit: 30,
  });
  return {
    feeds: res.data.feeds,
    cursor: res.data.cursor,
  };
}

export async function fetchActorLists(params: {
  actor: string;
  cursor?: string;
}) {
  const agent = getAgent();
  const res = await agent.app.bsky.graph.getLists({
    actor: params.actor,
    cursor: params.cursor,
    limit: 30,
  });
  return {
    lists: res.data.lists,
    cursor: res.data.cursor,
  };
}

export async function toggleFollowUser(params: {
  targetDid: string;
  currentFollowUri?: string;
}): Promise<string | undefined> {
  const agent = getAgent();
  if (params.currentFollowUri) {
    await agent.deleteFollow(params.currentFollowUri);
    return undefined;
  }
  const res = await agent.follow(params.targetDid);
  return res.uri;
}

export interface ProfileImageInput {
  uri: string;
  mimeType?: string;
}

export async function updateMyProfile(params: {
  displayName?: string;
  description?: string;
  pronouns?: string;
  avatar?: ProfileImageInput | null;
  banner?: ProfileImageInput | null;
}): Promise<void> {
  const agent = getAgent();

  let uploadedAvatar: Awaited<ReturnType<typeof agent.uploadBlob>>['data']['blob'] | undefined;
  if (params.avatar) {
    const res = await fetch(params.avatar.uri);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const uploaded = await agent.uploadBlob(bytes, {
      encoding: params.avatar.mimeType || 'image/jpeg',
    });
    uploadedAvatar = uploaded.data.blob;
  }

  let uploadedBanner: Awaited<ReturnType<typeof agent.uploadBlob>>['data']['blob'] | undefined;
  if (params.banner) {
    const res = await fetch(params.banner.uri);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const uploaded = await agent.uploadBlob(bytes, {
      encoding: params.banner.mimeType || 'image/jpeg',
    });
    uploadedBanner = uploaded.data.blob;
  }

  await agent.upsertProfile((existing) => {
    const next = { ...(existing ?? {}) };

    if (params.displayName !== undefined) {
      next.displayName = params.displayName.trim();
    }
    if (params.description !== undefined) {
      next.description = params.description.trim();
    }
    if (params.pronouns !== undefined) {
      const p = params.pronouns.trim();
      if (p) {
        next.pronouns = p;
      } else {
        delete next.pronouns;
      }
    }
    if (params.avatar === null) {
      delete next.avatar;
    } else if (uploadedAvatar) {
      next.avatar = uploadedAvatar;
    }
    if (params.banner === null) {
      delete next.banner;
    } else if (uploadedBanner) {
      next.banner = uploadedBanner;
    }

    return next;
  });
}

export async function createUserList(params: {
  name: string;
  description?: string;
  purpose?: 'curatelist' | 'modlist';
}): Promise<string> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const purpose =
    params.purpose === 'modlist'
      ? AppBskyGraphDefs.MODLIST
      : AppBskyGraphDefs.CURATELIST;
  const res = await agent.app.bsky.graph.list.create(
    { repo },
    {
      name: params.name.trim(),
      purpose,
      description: params.description?.trim() || undefined,
      createdAt: new Date().toISOString(),
    }
  );
  return res.uri;
}

export async function updateUserList(params: {
  listUri: string;
  name: string;
  description?: string;
}): Promise<void> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const rkey = new AtUri(params.listUri).rkey;
  const existing = await agent.app.bsky.graph.list.get({ repo, rkey });
  await agent.com.atproto.repo.putRecord({
    repo,
    collection: 'app.bsky.graph.list',
    rkey,
    record: {
      ...existing.value,
      name: params.name.trim(),
      description: params.description?.trim() || undefined,
    },
  });
}

export async function deleteUserList(listUri: string): Promise<void> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const rkey = new AtUri(listUri).rkey;
  await agent.app.bsky.graph.list.delete({ repo, rkey });
}

export async function fetchListDetail(listUri: string) {
  const res = await getAgent().app.bsky.graph.getList({
    list: listUri,
    limit: 50,
  });
  return {
    list: res.data.list,
    items: res.data.items,
  };
}

export async function addListMember(listUri: string, subjectDid: string): Promise<string> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const res = await agent.app.bsky.graph.listitem.create(
    { repo },
    {
      list: listUri,
      subject: subjectDid,
      createdAt: new Date().toISOString(),
    }
  );
  return res.uri;
}

export async function removeListMember(listitemUri: string): Promise<void> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const rkey = new AtUri(listitemUri).rkey;
  await agent.app.bsky.graph.listitem.delete({ repo, rkey });
}
