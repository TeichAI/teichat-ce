import type { ThinkingEffort } from "@/components/chat/ModelSelector";

interface ChatApiErrorPayload {
  error?: string;
}

export class ChatApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
  }
}

export interface ChatTransportMessage {
  role: string;
  content: string;
}

export interface RequestChatStreamPayload {
  messages?: ChatTransportMessage[];
  model?: string;
  chatId?: string | null;
  thinkingEffort?: ThinkingEffort;
  searchEnabled?: boolean;
  codeExecutionEnabled?: boolean;
  attachments?: string[];
  resumeStream?: boolean;
  regenerateFromMessageId?: string;
  editMessageId?: string;
  editedContent?: string;
}

export interface ChatSnapshotResponse {
  chat: {
    id?: string;
    title?: string;
    activeLeafMessageId?: string | null;
    messages: unknown[];
  };
}

async function getErrorMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => null) as ChatApiErrorPayload | null;
  return data?.error || fallback;
}

export async function requestChatStream(
  payload: RequestChatStreamPayload,
  signal?: AbortSignal
) {
  return fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
}

export async function createChat(title: string) {
  const response = await fetch("/api/chats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });

  if (!response.ok) {
    throw new ChatApiError(
      await getErrorMessage(response, "Failed to create chat"),
      response.status
    );
  }

  return response.json() as Promise<{ chat: { id: string; title?: string } }>;
}

export async function cancelChatStream(chatId: string) {
  await fetch("/api/chat/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chatId }),
  });
}

export async function fetchChatSnapshot(chatId: string) {
  const response = await fetch(`/api/chats/${chatId}`, {
    cache: "no-store",
  });

  if (response.status === 404) {
    return { found: false as const, data: null };
  }

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Failed to load chat"));
  }

  return {
    found: true as const,
    data: await response.json() as ChatSnapshotResponse,
  };
}

export async function updateActiveChatMessage(chatId: string, activeMessageId: string) {
  const response = await fetch(`/api/chats/${chatId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activeMessageId }),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Failed to switch branch"));
  }

  return response.json() as Promise<ChatSnapshotResponse>;
}

export async function forkChatFromMessage(chatId: string, messageId: string) {
  const response = await fetch(`/api/chats/${chatId}/fork`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messageId }),
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response, "Failed to fork chat"));
  }

  return response.json() as Promise<{ chat: { id: string } }>;
}
