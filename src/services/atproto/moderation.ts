import { type AppBskyActorDefs, AtUri, ComAtprotoModerationDefs } from '@atproto/api';

import { getAgent } from '@/src/services/atproto/client';

export type MutedWordItem = AppBskyActorDefs.MutedWord;

export type ReportReasonKey =
  | 'spam'
  | 'violation'
  | 'misleading'
  | 'sexual'
  | 'rude'
  | 'other';

export const REPORT_REASON_OPTIONS: {
  key: ReportReasonKey;
  label: string;
  reasonType: string;
}[] = [
  {
    key: 'spam',
    label: 'スパム・迷惑行為',
    reasonType: ComAtprotoModerationDefs.REASONSPAM,
  },
  {
    key: 'rude',
    label: '嫌がらせ・攻撃的な内容',
    reasonType: ComAtprotoModerationDefs.REASONRUDE,
  },
  {
    key: 'misleading',
    label: '誤解を招く内容・なりすまし',
    reasonType: ComAtprotoModerationDefs.REASONMISLEADING,
  },
  {
    key: 'sexual',
    label: '不適切な性的コンテンツ',
    reasonType: ComAtprotoModerationDefs.REASONSEXUAL,
  },
  {
    key: 'violation',
    label: 'ルール違反・違法コンテンツ',
    reasonType: ComAtprotoModerationDefs.REASONVIOLATION,
  },
  {
    key: 'other',
    label: 'その他',
    reasonType: ComAtprotoModerationDefs.REASONOTHER,
  },
];

export async function muteActor(did: string): Promise<void> {
  await getAgent().mute(did);
}

export async function unmuteActor(did: string): Promise<void> {
  await getAgent().unmute(did);
}

export async function blockActor(did: string): Promise<string> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const res = await agent.app.bsky.graph.block.create(
    { repo },
    { subject: did, createdAt: new Date().toISOString() },
  );
  return res.uri;
}

export async function unblockActor(blockUri: string): Promise<void> {
  const agent = getAgent();
  const repo = agent.did;
  if (!repo) throw new Error('ログインが必要です');
  const rkey = new AtUri(blockUri).rkey;
  await agent.app.bsky.graph.block.delete({ repo, rkey });
}

export async function fetchMutedActors(cursor?: string): Promise<{
  mutes: AppBskyActorDefs.ProfileView[];
  cursor?: string;
}> {
  const res = await getAgent().app.bsky.graph.getMutes({ limit: 50, cursor });
  return { mutes: res.data.mutes, cursor: res.data.cursor };
}

export async function fetchBlockedActors(cursor?: string): Promise<{
  blocks: AppBskyActorDefs.ProfileView[];
  cursor?: string;
}> {
  const res = await getAgent().app.bsky.graph.getBlocks({ limit: 50, cursor });
  return { blocks: res.data.blocks, cursor: res.data.cursor };
}

export async function fetchMutedWords(): Promise<MutedWordItem[]> {
  const prefs = await getAgent().getPreferences();
  return prefs.moderationPrefs?.mutedWords ?? [];
}

export async function addMutedWord(params: {
  value: string;
  targets?: ('content' | 'tag')[];
  actorTarget?: 'all' | 'exclude-following';
}): Promise<void> {
  const trimmed = params.value.trim();
  if (!trimmed) throw new Error('ワードを入力してください');
  await getAgent().addMutedWord({
    value: trimmed,
    targets: params.targets ?? ['content', 'tag'],
    actorTarget: params.actorTarget ?? 'all',
  });
}

export async function removeMutedWord(word: MutedWordItem): Promise<void> {
  await getAgent().removeMutedWord(word);
}

export async function reportPost(params: {
  uri: string;
  cid: string;
  reasonType: string;
  reason?: string;
}): Promise<void> {
  await getAgent().createModerationReport({
    reasonType: params.reasonType,
    reason: params.reason?.trim() || undefined,
    subject: {
      $type: 'com.atproto.repo.strongRef',
      uri: params.uri,
      cid: params.cid,
    },
  });
}

export async function reportActor(params: {
  did: string;
  reasonType: string;
  reason?: string;
}): Promise<void> {
  await getAgent().createModerationReport({
    reasonType: params.reasonType,
    reason: params.reason?.trim() || undefined,
    subject: {
      $type: 'com.atproto.admin.defs#repoRef',
      did: params.did,
    },
  });
}
