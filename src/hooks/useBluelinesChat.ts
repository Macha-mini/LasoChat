import {
  BluelinesError,
  type ChatMessage,
  countGraphemes,
  LIMITS,
} from '@bluelines-stream/sdk';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  ensureProfilesForDids,
  getBluelinesClient,
  setOpenBluelinesChatPeer,
} from '@/src/services/bluelines/bluelinesManager';
import { getBluelinesErrorText } from '@/src/services/bluelines/locales';
import { useAuthStore } from '@/src/store/authStore';
import {
  type BluelinesProfile,
  useBluelinesStore,
} from '@/src/store/useBluelinesStore';
import type { ChatMessageItem } from '@/src/types/domain';

function mapBluelinesMessageToItem(
  msg: ChatMessage,
  selfDid: string,
  selfProfile: BluelinesProfile | undefined,
  peerProfile: BluelinesProfile | undefined
): ChatMessageItem {
  const isSelf = msg.direction === 'outgoing' || msg.from === selfDid;
  const authorProfile = isSelf ? selfProfile : peerProfile;

  return {
    id: `${msg.from}-${msg.id}`,
    source: 'dm',
    author: {
      did: msg.from,
      handle: authorProfile?.handle ?? msg.from,
      displayName: authorProfile?.displayName,
      avatar: authorProfile?.avatar,
    },
    isSelf,
    text: msg.text,
    createdAt: new Date(msg.at).toISOString(),
  };
}

export function useBluelinesChat(peerDid: string) {
  const selfDid = useAuthStore((s) => s.did) ?? '';
  const selfHandle = useAuthStore((s) => s.handle) ?? selfDid;
  const profiles = useBluelinesStore((s) => s.profiles);
  const typingPeers = useBluelinesStore((s) => s.typingPeers);
  const capabilities = useBluelinesStore((s) => s.capabilities);

  const [rawMessages, setRawMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    const client = getBluelinesClient();
    if (!client || !peerDid) {
      return [] as ChatMessage[];
    }
    await ensureProfilesForDids([selfDid, peerDid]);
    const history = await client.chat.history(peerDid);
    useBluelinesStore.getState().addChatPeer(peerDid);
    const latest = history[history.length - 1];
    if (latest) {
      useBluelinesStore.getState().setChatPreview(peerDid, {
        text: latest.text,
        at: latest.at,
        direction: latest.direction,
      });
    }
    return history;
  }, [peerDid, selfDid]);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const history = await fetchHistory();
      setRawMessages(history);
    } catch (err) {
      if (err instanceof BluelinesError) {
        setError(getBluelinesErrorText(err.code));
      } else {
        setError('チャット履歴を読み込めませんでした。');
      }
    } finally {
      setIsLoading(false);
    }
  }, [fetchHistory]);

  useEffect(() => {
    let cancelled = false;
    setOpenBluelinesChatPeer(peerDid || null);

    void fetchHistory()
      .then((history) => {
        if (!cancelled) {
          setRawMessages(history);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof BluelinesError
              ? getBluelinesErrorText(err.code)
              : 'チャット履歴を読み込めませんでした。'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    const client = getBluelinesClient();
    const offMsg = client?.chat.on('message', (msg) => {
      if (msg.peer !== peerDid) return;
      setRawMessages((prev) => {
        if (prev.some((m) => m.id === msg.id && m.from === msg.from)) {
          return prev;
        }
        return [...prev, msg];
      });
    });

    return () => {
      cancelled = true;
      offMsg?.();
      setOpenBluelinesChatPeer(null);
    };
  }, [peerDid, fetchHistory]);

  const messages = useMemo<ChatMessageItem[]>(() => {
    const selfProfile: BluelinesProfile = profiles[selfDid] ?? {
      did: selfDid,
      handle: selfHandle,
    };
    const peerProfile = profiles[peerDid];
    // FlatList is inverted, so newest message comes first
    return [...rawMessages]
      .sort((a, b) => b.at - a.at)
      .map((m) => mapBluelinesMessageToItem(m, selfDid, selfProfile, peerProfile));
  }, [rawMessages, profiles, selfDid, selfHandle, peerDid]);

  const sendMessage = async (text: string) => {
    const client = getBluelinesClient();
    if (!client) {
      throw new Error('Bluelines に接続されていません。');
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    if (countGraphemes(trimmed) > LIMITS.chatMaxGraphemes) {
      throw new Error(getBluelinesErrorText('message_too_long'));
    }

    setIsSending(true);
    try {
      const sent = await client.chat.send(peerDid, trimmed);
      useBluelinesStore.getState().addChatPeer(peerDid);
      useBluelinesStore.getState().setChatPreview(peerDid, {
        text: sent.text,
        at: sent.at,
        direction: sent.direction,
      });
      setRawMessages((prev) => {
        if (prev.some((m) => m.id === sent.id && m.from === sent.from)) {
          return prev;
        }
        return [...prev, sent];
      });
    } finally {
      setIsSending(false);
    }
  };

  const notifyTyping = () => {
    const client = getBluelinesClient();
    if (!client || !peerDid) return;
    client.chat.typing(peerDid);
  };

  const clearOwnMessages = async () => {
    const client = getBluelinesClient();
    if (!client || !peerDid) return;
    await client.chat.clear(peerDid);
    await reload();
  };

  return {
    messages,
    isLoading,
    isSending,
    error,
    isPeerTyping: Boolean(typingPeers[peerDid]),
    chatAvailable: capabilities.chat,
    reload,
    sendMessage,
    notifyTyping,
    clearOwnMessages,
  };
}
