import type { AppBskyDraftDefs } from '@atproto/api';
import { Platform } from 'react-native';

import { getAgent } from '@/src/services/atproto/client';
import type { PendingMediaAttachment } from '@/src/services/atproto/feeds';

export interface OfficialDraftPostItem {
  text: string;
  media: PendingMediaAttachment[];
}

export interface OfficialDraftItem {
  id: string;
  text: string;
  posts: OfficialDraftPostItem[];
  media: PendingMediaAttachment[];
  createdAt: string;
  updatedAt: string;
}

function extractMediaFromDraftPost(
  post: AppBskyDraftDefs.DraftPost
): PendingMediaAttachment[] {
  const media: PendingMediaAttachment[] = [];

  if (post.embedImages) {
    for (const img of post.embedImages) {
      if (img.localRef?.path) {
        media.push({
          uri: img.localRef.path,
          kind: 'image',
          mimeType: 'image/jpeg',
          alt: img.alt,
        });
      }
    }
  }

  if (post.embedGallery?.items) {
    for (const item of post.embedGallery.items) {
      if ('localRef' in item && item.localRef?.path) {
        media.push({
          uri: item.localRef.path,
          kind: 'image',
          mimeType: 'image/jpeg',
          alt: 'alt' in item && typeof item.alt === 'string' ? item.alt : undefined,
        });
      }
    }
  }

  if (post.embedVideos) {
    for (const vid of post.embedVideos) {
      if (vid.localRef?.path) {
        media.push({
          uri: vid.localRef.path,
          kind: 'video',
          mimeType: 'video/mp4',
          alt: vid.alt,
        });
      }
    }
  }

  return media;
}

function toDraftPosts(posts: OfficialDraftPostItem[]): AppBskyDraftDefs.DraftPost[] {
  return posts.map((p) => {
    const images = p.media.filter((m) => m.kind === 'image');
    const videos = p.media.filter((m) => m.kind === 'video');
    const draftPost: AppBskyDraftDefs.DraftPost = {
      $type: 'app.bsky.draft.defs#draftPost',
      text: p.text,
    };

    if (images.length > 0) {
      draftPost.embedImages = images.map((img) => ({
        $type: 'app.bsky.draft.defs#draftEmbedImage',
        localRef: {
          $type: 'app.bsky.draft.defs#draftEmbedLocalRef',
          path: img.uri,
        },
        ...(img.alt ? { alt: img.alt } : {}),
      }));
    }

    if (videos.length > 0) {
      draftPost.embedVideos = videos.map((vid) => ({
        $type: 'app.bsky.draft.defs#draftEmbedVideo',
        localRef: {
          $type: 'app.bsky.draft.defs#draftEmbedLocalRef',
          path: vid.uri,
        },
        ...(vid.alt ? { alt: vid.alt } : {}),
      }));
    }

    return draftPost;
  });
}

function mapDraftView(view: AppBskyDraftDefs.DraftView): OfficialDraftItem {
  const posts: OfficialDraftPostItem[] = (view.draft.posts ?? []).map((p) => ({
    text: p.text ?? '',
    media: extractMediaFromDraftPost(p),
  }));
  const first = posts[0] ?? { text: '', media: [] };
  return {
    id: view.id,
    text: first.text,
    posts: posts.length > 0 ? posts : [{ text: '', media: [] }],
    media: first.media,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  };
}

export async function fetchDrafts(params?: {
  cursor?: string;
  limit?: number;
}): Promise<{ drafts: OfficialDraftItem[]; cursor?: string }> {
  const agent = getAgent();
  const res = await agent.app.bsky.draft.getDrafts({
    cursor: params?.cursor,
    limit: params?.limit ?? 50,
  });

  return {
    drafts: res.data.drafts.map(mapDraftView),
    cursor: res.data.cursor,
  };
}

export async function createOfficialDraft(
  posts: OfficialDraftPostItem[]
): Promise<string> {
  const agent = getAgent();
  const res = await agent.app.bsky.draft.createDraft({
    draft: {
      $type: 'app.bsky.draft.defs#draft',
      deviceName: Platform.OS === 'ios' ? 'iOS (LasoChat)' : 'Android (LasoChat)',
      posts: toDraftPosts(posts),
    },
  });
  return res.data.id;
}

export async function updateOfficialDraft(params: {
  id: string;
  posts: OfficialDraftPostItem[];
}): Promise<void> {
  const agent = getAgent();
  await agent.app.bsky.draft.updateDraft({
    draft: {
      $type: 'app.bsky.draft.defs#draftWithId',
      id: params.id,
      draft: {
        $type: 'app.bsky.draft.defs#draft',
        deviceName: Platform.OS === 'ios' ? 'iOS (LasoChat)' : 'Android (LasoChat)',
        posts: toDraftPosts(params.posts),
      },
    },
  });
}

export async function deleteOfficialDraft(id: string): Promise<void> {
  const agent = getAgent();
  await agent.app.bsky.draft.deleteDraft({ id });
}
