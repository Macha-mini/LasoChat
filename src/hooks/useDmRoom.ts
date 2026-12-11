import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  deleteDmMessageForSelf,
  getDmConvo,
  getDmMessages,
  markDmRead,
  sendDmMessage,
  toggleDmReaction,
} from '@/src/services/atproto/chat';
import { mapDmMessageToChatMessage } from '@/src/services/atproto/mappers';
import { useAuthStore } from '@/src/store/authStore';
import type { ChatMessageItem } from '@/src/types/domain';

export function useDmRoom(convoId: string) {
  const did = useAuthStore((s) => s.did) ?? '';
  const queryClient = useQueryClient();
  const [isActive, setIsActive] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setIsActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const convoQuery = useQuery({
    queryKey: ['dm-convo', convoId],
    queryFn: () => getDmConvo(convoId),
    enabled: Boolean(did && convoId),
    staleTime: 60_000,
    gcTime: 1000 * 60 * 30,
  });

  const messagesQuery = useInfiniteQuery({
    queryKey: ['dm-messages', convoId],
    queryFn: ({ pageParam }) =>
      getDmMessages({
        convoId,
        cursor: pageParam,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.cursor,
    enabled: Boolean(did && convoId),
    staleTime: 10_000,
    gcTime: 1000 * 60 * 30,
    refetchInterval: isActive ? 15_000 : false,
  });

  useEffect(() => {
    if (!convoId || !messagesQuery.data?.pages[0]) return;
    markDmRead(convoId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['talk-dms', did] });
      })
      .catch(() => undefined);
  }, [convoId, messagesQuery.data, did, queryClient]);

  const messages = useMemo<ChatMessageItem[]>(() => {
    const members = convoQuery.data?.members ?? [];
    const raw =
      messagesQuery.data?.pages.flatMap((page) =>
        page.messages.map((m) => mapDmMessageToChatMessage(m, convoId, members, did))
      ) ?? [];

    const seen = new Set<string>();
    return raw.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [messagesQuery.data, convoQuery.data?.members, convoId, did]);

  const sendMessageMutation = useMutation({
    mutationFn: (params: { text: string; replyToMessageId?: string }) =>
      sendDmMessage({
        convoId,
        text: params.text,
        replyToMessageId: params.replyToMessageId,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dm-messages', convoId] });
      queryClient.invalidateQueries({ queryKey: ['talk-dms', did] });
    },
  });

  const reactionMutation = useMutation({
    mutationFn: (params: { msg: ChatMessageItem; emoji: string }) => {
      const alreadyReacted = Boolean(
        params.msg.reactions?.some(
          (r) => r.value === params.emoji && r.senderDid === did
        )
      );
      return toggleDmReaction({
        convoId,
        messageId: params.msg.id,
        value: params.emoji,
        alreadyReacted,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dm-messages', convoId] });
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: (messageId: string) => deleteDmMessageForSelf(convoId, messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dm-messages', convoId] });
    },
  });

  return {
    convo: convoQuery.data,
    messages,
    isLoading: convoQuery.isLoading || messagesQuery.isLoading,
    isRefetching: messagesQuery.isRefetching,
    isFetchingNextPage: messagesQuery.isFetchingNextPage,
    hasNextPage: messagesQuery.hasNextPage,
    error: messagesQuery.error || convoQuery.error,
    fetchNextPage: messagesQuery.fetchNextPage,
    refetch: messagesQuery.refetch,
    sendMessage: sendMessageMutation.mutateAsync,
    isSending: sendMessageMutation.isPending,
    toggleReaction: reactionMutation.mutateAsync,
    deleteMessage: deleteMessageMutation.mutateAsync,
  };
}
