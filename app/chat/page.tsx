"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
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
import { ChatApiError, cancelChatStream, createChat, requestChatStream } from "@/lib/chat-api";
import { persistCodeExecutionEnabled, persistPreferredModel, persistSearchEnabled } from "@/lib/chat-client";
import type { DisplayMessage } from "@/lib/chat-messages";
import { filterLegacyModels, isLegacyModel } from "@/lib/model-visibility";

interface Message extends Omit<DisplayMessage, "attachments"> {
  attachments?: Attachment[];
}

export default function NewChatPage() {
  const router = useRouter();
  const { status } = useSession();
  const { config: appConfig } = useAppConfig();
  const { refreshSidebar } = useChatShell();
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [currentChatTitle, setCurrentChatTitle] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactData | null>(null);
  const [isStreamingArtifact, setIsStreamingArtifact] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastStreamingArtifactRef = useRef<string | null>(null);
  const assistantMessageIdRef = useRef<string | null>(null);
  const streamingMessageRef = useRef<{
    chatId: string | null;
    content: string;
    thinking: string;
    model?: string;
  } | null>(null);
  const isAuthenticated = status === "authenticated";
  const isGuest = status === "unauthenticated";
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
  const {
    limitError,
    resetDate,
    setLimitError,
    refresh: refreshAuthMe,
  } = useAuthMe(isAuthenticated);
  const handleSidebarTitleUpdate = useCallback(() => {
    refreshSidebar();
  }, [refreshSidebar]);
  const { consumeAssistantStream } = useAssistantStream<Message>({
    chatId: currentChatId,
    setMessages,
    setChatTitle: setCurrentChatTitle,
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
    title: currentChatTitle,
  });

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
  const hasGuestModels = visibleModels.some((model) => model.model.noAuth);
  const searchAvailable = appConfig?.features?.search === true;
  const codeExecutionAvailable = appConfig?.features?.codeExecution === true;
  const uploadsAvailable = appConfig?.features?.uploads === true;

  useEffect(() => {
    if (!appConfig) {
      return;
    }

    if (!isGuest) {
      if (!searchAvailable && searchEnabled) {
        setSearchEnabled(false);
        persistSearchEnabled(false);
      }
      if (!codeExecutionAvailable && codeExecutionEnabled) {
        setCodeExecutionEnabled(false);
        persistCodeExecutionEnabled(false);
      }
      return;
    }

    if (searchEnabled || !searchAvailable) {
      setSearchEnabled(false);
      persistSearchEnabled(false);
    }
    if (codeExecutionEnabled || !codeExecutionAvailable) {
      setCodeExecutionEnabled(false);
      persistCodeExecutionEnabled(false);
    }
  }, [appConfig, codeExecutionAvailable, codeExecutionEnabled, isGuest, searchAvailable, searchEnabled, setCodeExecutionEnabled, setSearchEnabled]);

  useEffect(() => {
    if (isModelsLoading) {
      return;
    }

    if (visibleModels.length === 0) {
      return;
    }

    if (isGuest) {
      const selectedGuestModel = visibleModels.find(
        (model) => model.model.id === selectedModel && model.model.noAuth
      );

      if (selectedGuestModel) {
        return;
      }

      const fallbackGuestModel = visibleModels.find((model) => model.model.noAuth);
      if (fallbackGuestModel) {
        setSelectedModel(fallbackGuestModel.model.id);
        persistPreferredModel(fallbackGuestModel.model.id);
      } else if (selectedModel) {
        setSelectedModel("");
        persistPreferredModel(null);
      }
      return;
    }

    if (selectedModelInfo && !isLegacyModel(selectedModelInfo.model)) {
      return;
    }

    const fallbackModel = visibleModels[0];
    if (fallbackModel) {
      setSelectedModel(fallbackModel.model.id);
      persistPreferredModel(fallbackModel.model.id);
    }
  }, [isGuest, isModelsLoading, selectedModel, selectedModelInfo, setSelectedModel, visibleModels]);

  // Handle model change - save to localStorage when no chat exists yet (new chat)
  const handleModelChange = useCallback((model: string) => {
    setSelectedModel(model, { persist: !currentChatId });
  }, [currentChatId, setSelectedModel]);

  const handleThinkingEffortChange = useCallback((effort: ThinkingEffort) => {
    setThinkingEffort(effort);
  }, [setThinkingEffort]);

  const handleSearchEnabledChange = useCallback((enabled: boolean) => {
    setSearchEnabled(enabled);
  }, [setSearchEnabled]);

  const handleCodeExecutionEnabledChange = useCallback((enabled: boolean) => {
    setCodeExecutionEnabled(enabled);
  }, [setCodeExecutionEnabled]);

  const handleStopGeneration = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setIsStreamingArtifact(false);

    // Cancel the backend stream
    if (currentChatId) {
      try {
        await cancelChatStream(currentChatId);
      } catch (error) {
        console.error("Failed to cancel stream:", error);
      }
    }
  };

  const handleSendMessage = async (content: string, attachments?: Attachment[]) => {
    if (status === "loading") {
      toast.error("Still checking your session. Please try again in a moment.");
      return;
    }

    if (!selectedModel) {
      toast.error("Please select a model first");
      return;
    }

    if (limitError) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content,
      attachments,
    };

    // Reset scroll tracking when user sends a new message
    resetAutoScroll();

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);
    let chatId: string | null = currentChatId;
    let shouldNavigateToPersistedChat = false;

    try {
      const shouldAttemptPersistence = isAuthenticated;
      let createdNewChat = false;

      if (shouldAttemptPersistence && !chatId) {
        try {
          createdNewChat = true;
          const { chat } = await createChat(
            content.slice(0, 50) + (content.length > 50 ? "..." : "")
          );
          chatId = chat.id;
          setCurrentChatId(chatId);
          setCurrentChatTitle(chat.title || "New Chat");

          // Update URL without triggering navigation (keeps component mounted)
          window.history.replaceState(null, "", `/chat/${chatId}`);

          // Refresh sidebar to show new chat
          refreshSidebar();
        } catch (error) {
          createdNewChat = false;
          if (!(error instanceof ChatApiError && error.status === 401)) {
            throw error;
          }

          chatId = null;
        }
      }

      // Send message to AI
      const allMessages = [...messages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Create abort controller for this request
      abortControllerRef.current = new AbortController();

      const response = await requestChatStream({
        messages: allMessages,
        model: selectedModel,
        chatId,
        thinkingEffort,
        searchEnabled,
        codeExecutionEnabled,
        attachments: attachments?.map((attachment) => attachment.id),
      }, abortControllerRef.current.signal);

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        if (response.status === 429) {
          // Weekly token limit reached
          setLimitError(true);
          await refreshAuthMe();

          // Remove the user message we just added
          setMessages((prev) => prev.slice(0, -1));
          setIsLoading(false);
          return;
        }
        throw new Error(errorData?.error || "Failed to get response");
      }

      if (createdNewChat && chatId) {
        shouldNavigateToPersistedChat = true;
      }

      const assistantMessageId = (Date.now() + 1).toString();
      const thinkingStartTime = Date.now();
      lastStreamingArtifactRef.current = null;
      streamingMessageRef.current = {
        chatId,
        content: "",
        thinking: "",
        model: selectedModel,
      };

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMessageId,
          role: "assistant",
          content: "",
          model: selectedModel,
          thinking: [],
          timeline: [],
          thinkingStartTime,
        },
      ]);

      await consumeAssistantStream({
        response,
        messageId: assistantMessageId,
        modelId: selectedModel,
        chatIdOverride: chatId,
        rollback: () => {
          setMessages((prev) => prev.filter((m) => m.id !== assistantMessageId));
          setIsLoading(false);
        },
        thinkingStartTime,
      });

      // Ensure streaming state is cleared when done
      setIsStreamingArtifact(false);
      streamingMessageRef.current = null;
      assistantMessageIdRef.current = null;

      // Clear thinkingStartTime to indicate thinking is complete
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMessageId
            ? { ...m, thinkingStartTime: undefined }
            : m
        )
      );

    } catch (error) {
      // Don't show error if request was aborted by user or page is unloading
      if (isPageUnloadingRef.current) {
        // Page is refreshing/closing - backend continues generation, no error to show
        return;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        console.log("Request aborted by user");
      } else {
        console.error("Failed to send message:", error);
        toast.error(error instanceof Error ? error.message : "Failed to send message. Please try again.");
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
      assistantMessageIdRef.current = null;

      if (shouldNavigateToPersistedChat && chatId && !isPageUnloadingRef.current) {
        router.replace(`/chat/${chatId}`);
      }
    }
  };

  return (
    <div className="flex-1 flex overflow-hidden min-h-0">
      <div className="flex-1 flex flex-col min-w-0 min-h-0 transition-all duration-300 ease-out">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-4">
            <div className="max-w-2xl w-full text-center animate-fade-in">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-semibold text-foreground mb-8 tracking-tight">
                How can I help you?
              </h1>
              {isGuest && appConfig && (
                <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                  {hasGuestModels
                    ? "Guest chats are temporary. Sign in to save history, upload files, use search, and run code in a sandbox."
                    : "Guest mode is enabled, but no models are marked with noAuth: true in the config yet."}
                </p>
              )}
            </div>

            <div className="w-full max-w-3xl mt-8 px-2 sm:px-0">
              <ChatInput
                onSend={handleSendMessage}
                disabled={isLoading}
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
              isAuthenticated={isAuthenticated}
              uploadsEnabled={uploadsAvailable}
            />
            </div>
          </div>
        ) : (
          <>
            <div ref={messagesContainerRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden chat-messages-container">
              <div className="max-w-3xl mx-auto overflow-hidden px-2 sm:px-0">
                {messages.map((message, index) => {
                  const { displayName, companyLogo } = getModelPresentation(availableModels, message.model);
                  return (
                    <ChatMessage
                      key={message.id}
                      role={message.role}
                      content={message.content}
                      model={message.model}
                      modelDisplayName={displayName}
                      companyLogo={companyLogo}
                      isLast={index === messages.length - 1}
                      onArtifactSelect={setSelectedArtifact}
                      thinking={message.thinking}
                      thinkingStartTime={message.thinkingStartTime}
                      nerdStats={message.nerdStats}
                      showNerdStats={nerdStatsEnabled}
                      toolCalls={message.toolCalls}
                      timeline={message.timeline}
                      attachments={message.attachments}
                    />
                  );
                })}
                {isLoading && messages[messages.length - 1]?.role === "user" && (
                  <div className="py-6 px-4 animate-fade-in">
                    <div className="flex items-start gap-3 sm:gap-4">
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
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <div className="flex gap-1">
                          <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "0ms" }} />
                          <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "150ms" }} />
                          <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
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
                  disabled={isLoading}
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
                isAuthenticated={isAuthenticated}
                uploadsEnabled={uploadsAvailable}
              />
              </div>
            </div>
          </>
        )}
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
