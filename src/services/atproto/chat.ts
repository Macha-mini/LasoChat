import { RichText } from '@atproto/api';

import { getAgent, getChatAgent } from './client';

export async function listDmConvos(cursor?: string) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.convo.listConvos({
    cursor,
    limit: 50,
  });
  return {
    convos: res.data.convos,
    cursor: res.data.cursor,
  };
}

export async function getDmConvo(convoId: string) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.convo.getConvo({ convoId });
  return res.data.convo;
}

export async function getDmMessages(params: {
  convoId: string;
  cursor?: string;
  limit?: number;
}) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.convo.getMessages({
    convoId: params.convoId,
    cursor: params.cursor,
    limit: params.limit ?? 50,
  });
  return {
    messages: res.data.messages,
    cursor: res.data.cursor,
  };
}

export async function sendDmMessage(params: {
  convoId: string;
  text: string;
  replyToMessageId?: string;
}) {
  const agent = getAgent();
  const chatAgent = getChatAgent();
  const rt = new RichText({ text: params.text });
  await rt.detectFacets(agent);

  const res = await chatAgent.chat.bsky.convo.sendMessage({
    convoId: params.convoId,
    message: {
      text: rt.text,
      facets: rt.facets,
      ...(params.replyToMessageId
        ? { replyTo: { messageId: params.replyToMessageId } }
        : {}),
    },
  });
  return res.data;
}

export async function markDmRead(convoId: string) {
  const chatAgent = getChatAgent();
  return chatAgent.chat.bsky.convo.updateRead({
    convoId,
  });
}

export async function toggleDmReaction(params: {
  convoId: string;
  messageId: string;
  value: string;
  alreadyReacted: boolean;
}) {
  const chatAgent = getChatAgent();
  if (params.alreadyReacted) {
    return chatAgent.chat.bsky.convo.removeReaction({
      convoId: params.convoId,
      messageId: params.messageId,
      value: params.value,
    });
  }
  return chatAgent.chat.bsky.convo.addReaction({
    convoId: params.convoId,
    messageId: params.messageId,
    value: params.value,
  });
}

export async function deleteDmMessageForSelf(convoId: string, messageId: string) {
  const chatAgent = getChatAgent();
  return chatAgent.chat.bsky.convo.deleteMessageForSelf({
    convoId,
    messageId,
  });
}

export async function getOrCreateDirectConvo(memberDid: string) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.convo.getConvoForMembers({
    members: [memberDid],
  });
  return res.data.convo;
}

export async function createGroupConvo(params: {
  name: string;
  members: string[];
}) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.group.createGroup({
    name: params.name,
    members: params.members,
  });
  return res.data.convo;
}

export async function muteDmConvo(convoId: string, muted: boolean) {
  const chatAgent = getChatAgent();
  if (muted) {
    return chatAgent.chat.bsky.convo.muteConvo({ convoId });
  }
  return chatAgent.chat.bsky.convo.unmuteConvo({ convoId });
}

export async function getConvoMembers(convoId: string) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.convo.getConvoMembers({
    convoId,
    limit: 100,
  });
  return res.data.members;
}

export async function editGroupName(convoId: string, name: string) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.group.editGroup({
    convoId,
    name,
  });
  return res.data.convo;
}

export async function addGroupMembers(convoId: string, members: string[]) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.group.addMembers({
    convoId,
    members,
  });
  return res.data.convo;
}

export async function removeGroupMembers(convoId: string, members: string[]) {
  const chatAgent = getChatAgent();
  const res = await chatAgent.chat.bsky.group.removeMembers({
    convoId,
    members,
  });
  return res.data.convo;
}

export async function leaveDmConvo(convoId: string) {
  const chatAgent = getChatAgent();
  return chatAgent.chat.bsky.convo.leaveConvo({ convoId });
}
