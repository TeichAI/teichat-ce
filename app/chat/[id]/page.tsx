"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import { useChatShell } from "@/components/chat/ChatShell";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import type { Attachment } from "@/components/chat/ChatInput";
import { ResizableArtifactPanel, ArtifactData } from "@/components/chat/Artifact";
import { ThinkingEffort } from "@/components/chat/ModelSelector";
import { Sparkles } from "lucide-react";
import toast from "react-hot-toast";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useModels, getModelPresentation } from "@/hooks/useModels";
import { useChatPreferences } from "@/hooks/useChatPreferences";
import { useAuthMe } from "@/hooks/useAuthMe";
import { useAssistantStream } from "@/hooks/useAssistantStream";
import { useChatViewport } from "@/hooks/useChatViewport";
import {
  cancelChatStream,
  fetchChatSnapshot,
  forkChatFromMessage,
  requestChatStream,
  updateActiveChatMessage,
} from "@/lib/chat-api";
import { readStoredChatPreferences } from "@/lib/chat-client";
import { toDisplayMessages, type DisplayMessage } from "@/lib/chat-messages";
import type { ChatAttachment } from "@/lib/chat";
import { filterLegacyModels, isLegacyModel } from "@/lib/model-visibility";

type MessageAttachment = Attachment | ChatAttachment;

interface Message extends Omit<DisplayMessage, "attachments"> {
  attachments?: MessageAttachment[];
}

export default function ChatPage() {
  const router = useRouter();
  const params = useParams();
  const { config: appConfig } = useAppConfig();
  const { refreshSidebar } = useChatShell();
  const chatId = params.id as string;
  const chatIdRef = useRef(chatId);
  chatIdRef.current = chatId;

  const [chatTitle, setChatTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeLeafMessageId, setActiveLeafMessageId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdatingConversation, setIsUpdatingConversation] = useState(false);
  const [isLoadingChat, setIsLoadingChat] = useState(true);
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactData | null>(null);
  const [isStreamingArtifact, setIsStreamingArtifact] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastStreamingArtifactRef = useRef<string | null>(null);
  const assistantMessageIdRef = useRef<string | null>(null);
  const streamingMessageRef = useRef<{
    chatId: string;
    content: string;
    thinking: string;
    model?: string;
  } | null>(null);
  const resumingMessageIdRef = useRef<string | null>(null);
  const scheduledResumeMessageIdRef = useRef<string | null>(null);
  const resumeTimeoutRef = useRef<number | null>(null);
  const {
    selectedModel,
    thinkingEffort,
    searchEnabled,
    codeExecutionEnabled,
    nerdStatsEnabled,
    showLegacyModels,
    setSelectedModel,
    setThinkingEffort,
    setSearchEnabled,
    setCodeExecutionEnabled,
  } = useChatPreferences();
  const selectedModelRef = useRef(selectedModel);
  selectedModelRef.current = selectedModel;
  const {
    limitError,
    resetDate,
    setLimitError,
    refresh: refreshAuthMe,
  } = useAuthMe();
  const handleSidebarTitleUpdate = useCallback(() => {
    refreshSidebar();
  }, [refreshSidebar]);
  const { consumeAssistantStream } = useAssistantStream<Message>({
    chatId,
    setMessages,
    setChatTitle,
    onTitleUpdate: handleSidebarTitleUpdate,
    setIsStreamingArtifact,
    setSelectedArtifact,
    lastStreamingArtifactRef,
    assistantMessageIdRef,
    streamingMessageRef,
  });
  const { messagesContainerRef, isPageUnloadingRef, resetAutoScroll } = useChatViewport({
    isLoading,
    messageCount: messages.length,
    title: chatTitle,
  });
  const searchAvailable = appConfig?.features?.search === true;
  const codeExecutionAvailable = appConfig?.features?.codeExecution === true;
  const uploadsAvailable = appConfig?.features?.uploads === true;

  useEffect(() => {
    if (!appConfig) {
      return;
    }

    if (!searchAvailable && searchEnabled) {
      setSearchEnabled(false);
    }

    if (!codeExecutionAvailable && codeExecutionEnabled) {
      setCodeExecutionEnabled(false);
    }
  }, [appConfig, codeExecutionAvailable, codeExecutionEnabled, searchAvailable, searchEnabled, setCodeExecutionEnabled, setSearchEnabled]);

  // Resume streaming for an incomplete message
  const resumeStream = useCallback(async (messageId: string, existingContent: string, existingThinking: string) => {
    if (resumingMessageIdRef.current === messageId) {
      return;
    }

    resumingMessageIdRef.current = messageId;
    if (scheduledResumeMessageIdRef.current === messageId) {
      scheduledResumeMessageIdRef.current = null;
    }

    setIsLoading(true);
    abortControllerRef.current = new AbortController();

    try {
      const response = await requestChatStream({
        chatId: chatIdRef.current,
        resumeStream: true,
      }, abortControllerRef.current.signal);

      if (!response.ok) {
        setIsLoading(false);
        return;
      }

      const thinkingStartTime = existingThinking ? undefined : Date.now();

      // Update message to show it's streaming
      setMessages((prev: Message[]) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, thinkingStartTime }
            : m
        )
      );

      await consumeAssistantStream({
        response,
        messageId,
        modelId: selectedModelRef.current,
        replayMode: true,
        initialContent: existingContent,
        initialThinking: existingThinking ? [existingThinking] : [],
        thinkingStartTime,
      });

      // Clear thinkingStartTime to indicate thinking is complete
      setMessages((prev: Message[]) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, thinkingStartTime: undefined, isComplete: true }
            : m
        )
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.log("Resume request aborted");
      } else {
        console.error("Failed to resume stream:", error);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
      if (resumingMessageIdRef.current === messageId) {
        resumingMessageIdRef.current = null;
      }
    }
  }, [consumeAssistantStream]);

  const applyChatSnapshot = useCallback((
    data: { chat: { title?: string; activeLeafMessageId?: string | null; messages: unknown[] } },
    options?: {
      updateSelectedModel?: boolean;
      resumeIncomplete?: boolean;
    }
  ) => {
    setChatTitle(data.chat.title || "Chat");
    setActiveLeafMessageId(data.chat.activeLeafMessageId || null);

    const displayMessages = toDisplayMessages(data.chat.messages as never[]) as Message[];
    setMessages(displayMessages);

    if (options?.updateSelectedModel !== false) {
      const assistantMessages = displayMessages.filter(
        (message) => message.role === "assistant" && message.model
      );

      if (assistantMessages.length > 0) {
        const lastModel = assistantMessages[assistantMessages.length - 1].model;
        if (lastModel) {
          setSelectedModel(lastModel);
        }
      } else {
        const savedModel = readStoredChatPreferences().selectedModel;
        if (savedModel) {
          setSelectedModel(savedModel);
        }
      }
    }

    if (options?.resumeIncomplete === false) {
      return;
    }

    const lastMessage = displayMessages[displayMessages.length - 1];
    if (lastMessage && lastMessage.role === "assistant" && lastMessage.isComplete === false) {
      let existingThinking = "";
      let existingContent = lastMessage.content;
      const thinkBlocks: string[] = [];
      existingContent = existingContent.replace(/<think>([\s\S]*?)<\/think>\s*\n*/g, (_: string, block: string) => {
        if (block.trim()) thinkBlocks.push(block.trim());
        return "";
      }).trim();
      if (thinkBlocks.length > 0) {
        existingThinking = thinkBlocks[thinkBlocks.length - 1];
      }
      if (
        resumingMessageIdRef.current !== lastMessage.id &&
        scheduledResumeMessageIdRef.current !== lastMessage.id
      ) {
        scheduledResumeMessageIdRef.current = lastMessage.id;
        if (resumeTimeoutRef.current !== null) {
          window.clearTimeout(resumeTimeoutRef.current);
        }
        resumeTimeoutRef.current = window.setTimeout(() => {
          resumeTimeoutRef.current = null;
          if (scheduledResumeMessageIdRef.current === lastMessage.id) {
            resumeStream(lastMessage.id, existingContent, existingThinking);
          }
        }, 100);
      }
    } else {
      scheduledResumeMessageIdRef.current = null;
    }
  }, [resumeStream, setSelectedModel]);

  useEffect(() => {
    return () => {
      if (resumeTimeoutRef.current !== null) {
        window.clearTimeout(resumeTimeoutRef.current);
      }
    };
  }, []);

  const loadChat = useCallback(async (options?: {
    updateSelectedModel?: boolean;
    resumeIncomplete?: boolean;
    showLoading?: boolean;
  }) => {
    if (!chatId) {
      return;
    }

    if (options?.showLoading !== false) {
      setIsLoadingChat(true);
    }

    try {
      const result = await fetchChatSnapshot(chatId);
      if (result.found) {
        applyChatSnapshot(result.data, options);
      } else {
        router.replace("/chat/new");
      }
    } catch (error) {
      console.error("Failed to load chat:", error);
    } finally {
      if (options?.showLoading !== false) {
        setIsLoadingChat(false);
      }
    }
  }, [applyChatSnapshot, chatId, router]);

  useEffect(() => {
    if (chatId) {
      loadChat();
    }
  }, [chatId, loadChat]);

  const {
    availableModels,
    companyOrder,
    isLoading: isModelsLoading,
    supportsVision,
  } = useModels(selectedModel);
  const selectedModelInfo = availableModels.find((model) => model.model.id === selectedModel);
  const selectedModelStealth = selectedModelInfo?.model.stealth === true;
  const selectedModelPrivacyWarning = selectedModelInfo?.model.privacyWarning === true;
  const visibleModels = filterLegacyModels(availableModels, showLegacyModels);

  useEffect(() => {
    if (isModelsLoading) {
      return;
    }

    if (visibleModels.length === 0) {
      return;
    }

    if (selectedModelInfo && !isLegacyModel(selectedModelInfo.model)) {
      return;
    }

    const fallbackModel = visibleModels[0];
    if (fallbackModel) {
      setSelectedModel(fallbackModel.model.id);
    }
  }, [isModelsLoading, selectedModelInfo, setSelectedModel, visibleModels]);

  const handleModelChange = useCallback((modelId: string) => {
    setSelectedModel(modelId);
  }, [setSelectedModel]);

  const handleStopGeneration = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setIsStreamingArtifact(false);

    // Cancel the backend stream
    try {
      await cancelChatStream(chatId);
    } catch (error) {
      console.error("Failed to cancel stream:", error);
    }
  };

  // Handle thinking effort change - save to localStorage
  const handleThinkingEffortChange = useCallback((effort: ThinkingEffort) => {
    setThinkingEffort(effort);
  }, [setThinkingEffort]);

  // Handle search enabled change - save to localStorage
  const handleSearchEnabledChange = useCallback((enabled: boolean) => {
    setSearchEnabled(enabled);
  }, [setSearchEnabled]);

  const handleCodeExecutionEnabledChange = useCallback((enabled: boolean) => {
    setCodeExecutionEnabled(enabled);
  }, [setCodeExecutionEnabled]);

  const refreshChatAfterStream = useCallback(async () => {
    await loadChat({
      updateSelectedModel: false,
      resumeIncomplete: false,
      showLoading: false,
    });
  }, [loadChat]);

  const activateBranch = useCallback(async (messageId: string) => {
    if (isLoading || isUpdatingConversation) {
      return;
    }

    setIsUpdatingConversation(true);
    try {
      const data = await updateActiveChatMessage(chatId, messageId);
      applyChatSnapshot(data, {
        updateSelectedModel: false,
      });
      setSelectedArtifact(null);
      setIsStreamingArtifact(false);
    } catch (error) {
      console.error("Failed to switch branch:", error);
      toast.error(error instanceof Error ? error.message : "Failed to switch branch");
    } finally {
      setIsUpdatingConversation(false);
    }
  }, [applyChatSnapshot, chatId, isLoading, isUpdatingConversation]);

  const handleBranchCycle = useCallback((messageId: string, direction: "previous" | "next") => {
    const currentMessage = messages.find((message) => message.id === messageId);
    if (!currentMessage || !currentMessage.siblingMessageIds || currentMessage.siblingMessageIds.length <= 1) {
      return;
    }

    const currentIndex = currentMessage.branchIndex || 0;
    const siblingCount = currentMessage.siblingMessageIds.length;
    const nextIndex = direction === "previous"
      ? (currentIndex - 1 + siblingCount) % siblingCount
      : (currentIndex + 1) % siblingCount;

    const nextMessageId = currentMessage.siblingMessageIds[nextIndex];
    if (nextMessageId) {
      activateBranch(nextMessageId);
    }
  }, [activateBranch, messages]);

  const handleForkConversation = useCallback(async (messageId: string) => {
    if (isLoading || isUpdatingConversation) {
      return;
    }

    setIsUpdatingConversation(true);
    try {
      const data = await forkChatFromMessage(chatId, messageId);
      refreshSidebar();
      router.push(`/chat/${data.chat.id}`);
    } catch (error) {
      console.error("Failed to fork chat:", error);
      toast.error(error instanceof Error ? error.message : "Failed to fork chat");
    } finally {
      setIsUpdatingConversation(false);
    }
  }, [chatId, isLoading, isUpdatingConversation, refreshSidebar, router]);

  const handleRegenerate = useCallback(async (messageId: string) => {
    if (!selectedModel) {
      toast.error("Please select a model first");
      return;
    }

    if (limitError || isLoading || isUpdatingConversation) {
      return;
    }

    const targetIndex = messages.findIndex((message) => message.id === messageId);
    if (targetIndex === -1) {
      return;
    }

    const targetMessage = messages[targetIndex];
    const baseMessages = targetMessage.role === "assistant"
      ? messages.slice(0, targetIndex)
      : messages.slice(0, targetIndex + 1);
    const previousMessages = messages;
    const temporaryAssistantId = `${Date.now()}-regen`;
    const thinkingStartTime = Date.now();

    resetAutoScroll();
    lastStreamingArtifactRef.current = null;
    streamingMessageRef.current = {
      chatId,
      content: "",
      thinking: "",
      model: selectedModel,
    };
    setActiveLeafMessageId(temporaryAssistantId);
    setMessages([
      ...baseMessages,
      {
        id: temporaryAssistantId,
        role: "assistant",
        content: "",
        model: selectedModel,
        thinking: [],
        timeline: [],
        thinkingStartTime,
      },
    ]);
    setIsLoading(true);

    try {
      abortControllerRef.current = new AbortController();

      const response = await requestChatStream({
        chatId,
        model: selectedModel,
        thinkingEffort,
        searchEnabled,
        codeExecutionEnabled,
        regenerateFromMessageId: messageId,
        messages: previousMessages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      }, abortControllerRef.current.signal);

      if (!response.ok) {
        if (response.status === 429) {
          setLimitError(true);
        }
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to regenerate response");
      }

      const { streamFailed } = await consumeAssistantStream({
        response,
        messageId: temporaryAssistantId,
        modelId: selectedModel,
        rollback: () => {
          setMessages(previousMessages);
          setActiveLeafMessageId(activeLeafMessageId);
        },
        onMessageId: (nextMessageId) => {
          setActiveLeafMessageId(nextMessageId);
        },
      });

      setMessages((prev: Message[]) =>
        prev.map((message) =>
          message.id === temporaryAssistantId
            ? { ...message, thinkingStartTime: undefined }
            : message
        )
      );

      if (!streamFailed) {
        await refreshChatAfterStream();
      }
    } catch (error) {
      if (isPageUnloadingRef.current) {
        return;
      }
      if (error instanceof Error && error.name === "AbortError") {
        console.log("Regeneration aborted by user");
      } else {
        console.error("Failed to regenerate response:", error);
        toast.error(error instanceof Error ? error.message : "Failed to regenerate response");
        setMessages(previousMessages);
        setActiveLeafMessageId(activeLeafMessageId);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
      assistantMessageIdRef.current = null;
    }
  }, [
    activeLeafMessageId,
    chatId,
    consumeAssistantStream,
    isLoading,
    isUpdatingConversation,
    limitError,
    messages,
    searchEnabled,
    codeExecutionEnabled,
    selectedModel,
    setLimitError,
    thinkingEffort,
    refreshChatAfterStream,
    isPageUnloadingRef,
    resetAutoScroll,
  ]);

  const handleEditMessage = useCallback(async (messageId: string, nextContent: string) => {
    if (!selectedModel) {
      toast.error("Please select a model first");
      return;
    }

    if (limitError || isLoading || isUpdatingConversation) {
      return;
    }

    const targetIndex = messages.findIndex((message) => message.id === messageId);
    if (targetIndex === -1) {
      return;
    }

    const targetMessage = messages[targetIndex];
    if (targetMessage.role !== "user") {
      return;
    }

    const trimmedContent = nextContent.trim();
    if (!trimmedContent || trimmedContent === targetMessage.content.trim()) {
      return;
    }

    const baseMessages = messages.slice(0, targetIndex);
    const previousMessages = messages;
    const previousActiveLeafMessageId = activeLeafMessageId;
    const temporaryUserId = `${Date.now()}-edited-user`;
    const temporaryAssistantId = `${Date.now()}-edited-assistant`;
    const thinkingStartTime = Date.now();

    resetAutoScroll();
    lastStreamingArtifactRef.current = null;
    streamingMessageRef.current = {
      chatId,
      content: "",
      thinking: "",
      model: selectedModel,
    };
    setActiveLeafMessageId(temporaryAssistantId);
    setMessages([
      ...baseMessages,
      {
        ...targetMessage,
        id: temporaryUserId,
        content: trimmedContent,
      },
      {
        id: temporaryAssistantId,
        role: "assistant",
        content: "",
        model: selectedModel,
        thinking: [],
        timeline: [],
        thinkingStartTime,
      },
    ]);
    setIsLoading(true);

    try {
      abortControllerRef.current = new AbortController();

      const response = await requestChatStream({
        chatId,
        model: selectedModel,
        thinkingEffort,
        searchEnabled,
        codeExecutionEnabled,
        editMessageId: messageId,
        editedContent: trimmedContent,
        messages: previousMessages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      }, abortControllerRef.current.signal);

      if (!response.ok) {
        if (response.status === 429) {
          setLimitError(true);
        }
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to edit message");
      }

      const { streamFailed } = await consumeAssistantStream({
        response,
        messageId: temporaryAssistantId,
        modelId: selectedModel,
        rollback: () => {
          setMessages(previousMessages);
          setActiveLeafMessageId(previousActiveLeafMessageId);
        },
        onMessageId: (nextMessageId) => {
          setActiveLeafMessageId(nextMessageId);
        },
      });

      setMessages((prev: Message[]) =>
        prev.map((message) =>
          message.id === temporaryAssistantId
            ? { ...message, thinkingStartTime: undefined }
            : message
        )
      );

      if (!streamFailed) {
        await refreshChatAfterStream();
      }
    } catch (error) {
      if (isPageUnloadingRef.current) {
        return;
      }
      if (error instanceof Error && error.name === "AbortError") {
        console.log("Edit request aborted by user");
      } else {
        console.error("Failed to edit message:", error);
        toast.error(error instanceof Error ? error.message : "Failed to edit message");
        setMessages(previousMessages);
        setActiveLeafMessageId(previousActiveLeafMessageId);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
      assistantMessageIdRef.current = null;
    }
  }, [
    activeLeafMessageId,
    chatId,
    consumeAssistantStream,
    isLoading,
    isUpdatingConversation,
    limitError,
    messages,
    searchEnabled,
    codeExecutionEnabled,
    selectedModel,
    setLimitError,
    thinkingEffort,
    refreshChatAfterStream,
    isPageUnloadingRef,
    resetAutoScroll,
  ]);

  const handleSendMessage = async (content: string, attachments?: Attachment[]) => {
    if (!selectedModel) {
      toast.error("Please select a model first");
      return;
    }

    if (limitError || isUpdatingConversation) return;

    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === "user") {
      toast.error("Regenerate the last user message to continue from this branch.");
      return;
    }

    const previousMessages = messages;
    const userMessage: Message = {
      id: `${Date.now()}-user`,
      role: "user",
      content,
      attachments,
    };
    const temporaryAssistantId = `${Date.now()}-assistant`;
    const thinkingStartTime = Date.now();

    resetAutoScroll();
    lastStreamingArtifactRef.current = null;
    streamingMessageRef.current = {
      chatId,
      content: "",
      thinking: "",
      model: selectedModel,
    };
    setMessages([
      ...previousMessages,
      userMessage,
      {
        id: temporaryAssistantId,
        role: "assistant",
        content: "",
        model: selectedModel,
        thinking: [],
        timeline: [],
        thinkingStartTime,
      },
    ]);
    setIsLoading(true);

    try {
      abortControllerRef.current = new AbortController();

      const response = await requestChatStream({
        messages: [...previousMessages, userMessage].map((message) => ({
          role: message.role,
          content: message.content,
        })),
        model: selectedModel,
        chatId,
        thinkingEffort,
        searchEnabled,
        codeExecutionEnabled,
        attachments: attachments?.map((attachment) => attachment.id),
      }, abortControllerRef.current.signal);

      if (!response.ok) {
        if (response.status === 429) {
          setLimitError(true);
          await refreshAuthMe();
        }
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to get response");
      }

      const { streamFailed } = await consumeAssistantStream({
        response,
        messageId: temporaryAssistantId,
        modelId: selectedModel,
        rollback: () => setMessages(previousMessages),
        onMessageId: (nextMessageId) => {
          setActiveLeafMessageId(nextMessageId);
        },
      });

      setMessages((prev: Message[]) =>
        prev.map((message) =>
          message.id === temporaryAssistantId
            ? { ...message, thinkingStartTime: undefined }
            : message
        )
      );

      if (!streamFailed) {
        await refreshChatAfterStream();
      }
    } catch (error) {
      if (isPageUnloadingRef.current) {
        return;
      }
      if (error instanceof Error && error.name === "AbortError") {
        console.log("Request aborted by user");
      } else {
        console.error("Failed to send message:", error);
        toast.error(error instanceof Error ? error.message : "Failed to send message. Please try again.");
        setMessages(previousMessages);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
      assistantMessageIdRef.current = null;
    }
  };

  if (isLoadingChat) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground">
          <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          <span>Loading chat...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex overflow-hidden min-h-0">
      <div className="flex-1 flex flex-col min-w-0 min-h-0 transition-all duration-300 ease-out">
        <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden chat-messages-container">
          <div className="max-w-3xl mx-auto overflow-hidden px-2 sm:px-0">
            {messages.map((message, index) => {
              const presentation = getModelPresentation(availableModels, message.model);
              return (
                <ChatMessage
                  key={message.id}
                  role={message.role}
                  content={message.content}
                  model={message.model}
                  modelDisplayName={presentation.displayName}
                  companyLogo={presentation.companyLogo}
                  isLast={index === messages.length - 1}
                  onArtifactSelect={setSelectedArtifact}
                  thinking={message.thinking}
                  thinkingStartTime={message.thinkingStartTime}
                  nerdStats={message.nerdStats}
                  showNerdStats={nerdStatsEnabled}
                  toolCalls={message.toolCalls}
                  timeline={message.timeline}
                  attachments={message.attachments}
                  branchIndex={message.branchIndex}
                  branchCount={message.branchCount}
                  onPreviousBranch={() => handleBranchCycle(message.id, "previous")}
                  onNextBranch={() => handleBranchCycle(message.id, "next")}
                  onRegenerate={() => handleRegenerate(message.id)}
                  onFork={() => handleForkConversation(message.id)}
                  onEditSubmit={message.role === "user"
                    ? (nextContent) => handleEditMessage(message.id, nextContent)
                    : undefined}
                  actionsDisabled={isLoading || isUpdatingConversation}
                />
              );
            })}
            {isLoading && messages[messages.length - 1]?.role === "user" && (
              <div className="py-6 px-4 animate-fade-in">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
                    {getModelPresentation(availableModels, selectedModel).companyLogo ? (
                      <img
                        src={getModelPresentation(availableModels, selectedModel).companyLogo}
                        alt=""
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded-sm object-contain"
                      />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary" />
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce [animation-delay:0ms]" />
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce [animation-delay:150ms]" />
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-border bg-background/80 backdrop-blur-sm safe-area-bottom">
          <div className="max-w-3xl mx-auto px-2 sm:px-0">
            <ChatInput
              onSend={handleSendMessage}
              disabled={isLoading || isUpdatingConversation}
              selectedModel={selectedModel}
              onModelChange={handleModelChange}
              isGenerating={isLoading}
              onStop={handleStopGeneration}
              limitError={limitError}
              resetDate={resetDate}
              thinkingEffort={thinkingEffort}
              onThinkingEffortChange={handleThinkingEffortChange}
              searchEnabled={searchAvailable ? searchEnabled : undefined}
              onSearchEnabledChange={searchAvailable ? handleSearchEnabledChange : undefined}
              codeExecutionEnabled={codeExecutionAvailable ? codeExecutionEnabled : undefined}
              onCodeExecutionEnabledChange={codeExecutionAvailable ? handleCodeExecutionEnabledChange : undefined}
              showLegacyModels={showLegacyModels}
              availableModels={availableModels}
              companyOrder={companyOrder}
              modelsLoading={isModelsLoading}
              selectedModelStealth={selectedModelStealth}
              selectedModelPrivacyWarning={selectedModelPrivacyWarning}
              supportsVision={supportsVision}
              hasImagesInConversation={messages.some((m) => m.attachments?.some((attachment) => attachment.kind === "image"))}
              isAuthenticated
              uploadsEnabled={uploadsAvailable}
            />
          </div>
        </div>
      </div>

      <ResizableArtifactPanel
        artifact={selectedArtifact}
        isOpen={selectedArtifact !== null}
        onClose={() => {
          setSelectedArtifact(null);
          setIsStreamingArtifact(false);
        }}
        isStreaming={isStreamingArtifact}
      />
    </div>
  );
}
