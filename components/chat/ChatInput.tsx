"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ModelSelector, ThinkingEffort } from "./ModelSelector";
import { AuthRequiredModal } from "@/components/auth/AuthRequiredModal";
import type { ModelInfo } from "@/hooks/useModels";
import { Send, Paperclip, Square, X, AlertTriangle, FileText } from "lucide-react";
import toast from "react-hot-toast";

const MAX_ATTACHMENTS_PER_MESSAGE = 5;

export interface Attachment {
  id: string;
  kind: "image" | "text";
  filename?: string | null;
  mimeType?: string | null;
  size?: number | null;
}

interface ChatInputProps {
  onSend: (message: string, attachments?: Attachment[]) => void;
  disabled?: boolean;
  selectedModel?: string;
  selectedModelStealth?: boolean;
  selectedModelPrivacyWarning?: boolean;
  onModelChange?: (modelId: string) => void;
  isGenerating?: boolean;
  onStop?: () => void;
  limitError?: boolean;
  resetDate?: string | null;
  thinkingEffort?: ThinkingEffort;
  onThinkingEffortChange?: (effort: ThinkingEffort) => void;
  searchEnabled?: boolean;
  onSearchEnabledChange?: (enabled: boolean) => void;
  codeExecutionEnabled?: boolean;
  onCodeExecutionEnabledChange?: (enabled: boolean) => void;
  showLegacyModels?: boolean;
  supportsVision?: boolean;
  hasImagesInConversation?: boolean;
  isAuthenticated?: boolean;
  uploadsEnabled?: boolean;
  availableModels?: ModelInfo[];
  companyOrder?: string[];
  modelsLoading?: boolean;
}

export function ChatInput({
  onSend,
  disabled,
  selectedModel,
  selectedModelStealth,
  selectedModelPrivacyWarning,
  onModelChange,
  isGenerating,
  onStop,
  limitError,
  resetDate,
  thinkingEffort,
  onThinkingEffortChange,
  searchEnabled,
  onSearchEnabledChange,
  codeExecutionEnabled,
  onCodeExecutionEnabledChange,
  showLegacyModels,
  supportsVision,
  hasImagesInConversation,
  isAuthenticated = false,
  uploadsEnabled = false,
  availableModels = [],
  companyOrder = [],
  modelsLoading = false,
}: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [imageWarningDismissed, setImageWarningDismissed] = useState(false);
  const [stealthWarningDismissed, setStealthWarningDismissed] = useState(false);
  const [authModalFeature, setAuthModalFeature] = useState<"search" | "upload" | "code" | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (limitError) return;
    if ((message.trim() || attachments.length > 0) && !disabled && !isGenerating) {
      onSend(message, attachments.length > 0 ? attachments : undefined);
      setMessage("");
      setAttachments([]);
      // Reset to minimum height immediately after clearing
      if (textareaRef.current) {
        textareaRef.current.style.height = "52px";
      }
    }
  };

  const handleStop = () => {
    if (onStop) {
      onStop();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAuthenticated) {
      setAuthModalFeature("upload");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const files = e.target.files;
    if (!files || files.length === 0) return;

    const totalAfterUpload = attachments.length + files.length;
    if (totalAfterUpload > MAX_ATTACHMENTS_PER_MESSAGE) {
      toast.error(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments per message`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);
    try {
      const results = await Promise.allSettled(
        Array.from(files).map(async (file) => {
          const formData = new FormData();
          formData.append("file", file);

          const response = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });

          if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error || "Failed to upload file");
          }

          const data = await response.json();
          return (data.attachment || {
            id: data.id as string,
            kind: file.type.startsWith("image/") ? "image" : "text",
            filename: file.name,
            mimeType: file.type,
            size: file.size,
          }) as Attachment;
        })
      );

      const uploadedAttachments: Attachment[] = [];
      for (const result of results) {
        if (result.status === "fulfilled") {
          uploadedAttachments.push(result.value);
        } else {
          toast.error(result.reason?.message || "Failed to upload file");
        }
      }
      if (uploadedAttachments.length > 0) {
        setAttachments((prev) => [...prev, ...uploadedAttachments]);
      }
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Failed to upload file");
    } finally {
      setIsUploading(false);
      // Reset input so same file can be selected again
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    if (textareaRef.current) {
      // Only resize if there's content, otherwise keep minimum height
      if (message) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
      } else {
        textareaRef.current.style.height = "52px";
      }
    }
  }, [message]);

  // Reset dismissed state when model changes
  useEffect(() => {
    setImageWarningDismissed(false);
    setStealthWarningDismissed(false);
  }, [selectedModel]);

  return (
    <div className="p-3 sm:p-4">
      {(selectedModelStealth || selectedModelPrivacyWarning) && !stealthWarningDismissed && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-yellow-500/10 border border-yellow-500/30 px-3 py-2 text-xs text-yellow-400">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="flex-1">This provider may use this model&apos;s inputs and outputs for training or research purposes.</span>
          <button
            type="button"
            onClick={() => setStealthWarningDismissed(true)}
            className="flex-shrink-0 rounded p-0.5 hover:bg-yellow-500/20 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Warning when conversation has images but model doesn't support vision */}
      {hasImagesInConversation && !supportsVision && !imageWarningDismissed && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-yellow-500/10 border border-yellow-500/30 px-3 py-2 text-xs text-yellow-400">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="flex-1">The selected model does not support images. Images in this conversation will not be visible to the model.</span>
          <button
            type="button"
            onClick={() => setImageWarningDismissed(true)}
            className="flex-shrink-0 rounded p-0.5 hover:bg-yellow-500/20 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="flex flex-col bg-card border border-border rounded-xl sm:rounded-2xl input-glow transition-all duration-200">
          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3 sm:px-4 pt-3">
              {attachments.map((attachment, index) => (
                <div key={`${attachment.id}-${index}`} className="relative group/img">
                  {attachment.kind === "image" ? (
                    <img
                      src={`/api/upload/serve/${attachment.id}`}
                      alt={attachment.filename || `Attached ${index + 1}`}
                      className="h-16 w-16 object-cover rounded-lg border border-border"
                    />
                  ) : (
                    <div className="h-16 min-w-32 max-w-48 rounded-lg border border-border bg-secondary/40 px-3 py-2 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <span className="text-xs text-muted-foreground truncate">
                        {attachment.filename || "Text file"}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removeAttachment(index)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {isUploading && (
                <div className="h-16 w-16 rounded-lg border border-border flex items-center justify-center bg-secondary">
                  <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                </div>
              )}
            </div>
          )}

          {/* Textarea */}
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message here..."
            disabled={disabled}
            className="w-full resize-none bg-transparent px-3 sm:px-4 pt-3 sm:pt-4 pb-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 overflow-y-auto"
            rows={1}
            style={{ height: "52px", maxHeight: "200px" }}
          />

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/gif,image/webp,text/*,.md,.markdown,.txt,.csv,.json,.xml,.yaml,.yml,.js,.mjs,.cjs,.ts,.tsx,.jsx,.py,.java,.c,.h,.cpp,.cc,.cxx,.hpp,.rs,.go,.rb,.php,.sh,.bash,.zsh,.css,.html,.htm,.sql"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Bottom Bar */}
          <div className="px-2 sm:px-3 py-2 flex items-center justify-between">
            <div className="flex items-center min-w-0 overflow-x-auto scrollbar-none gap-1.5">
              {/* Model Selector */}
              {selectedModel !== undefined && onModelChange && (
                <ModelSelector
                  models={availableModels}
                  companyOrder={companyOrder}
                  isLoading={modelsLoading}
                  selectedModel={selectedModel}
                  onModelChange={onModelChange}
                  thinkingEffort={thinkingEffort}
                  onThinkingEffortChange={onThinkingEffortChange}
                  searchEnabled={searchEnabled}
                  onSearchEnabledChange={onSearchEnabledChange}
                  codeExecutionEnabled={codeExecutionEnabled}
                  onCodeExecutionEnabledChange={onCodeExecutionEnabledChange}
                  showLegacyModels={showLegacyModels}
                  isAuthenticated={isAuthenticated}
                  onAuthRequired={setAuthModalFeature}
                />
              )}

              {uploadsEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      setAuthModalFeature("upload");
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  disabled={isUploading || disabled || attachments.length >= MAX_ATTACHMENTS_PER_MESSAGE}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-all duration-200 border bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10 hover:border-white/20 disabled:opacity-50"
                  title="Attach file"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {attachments.length > 0 && (
                    <span className="text-xs">{attachments.length}/{MAX_ATTACHMENTS_PER_MESSAGE}</span>
                  )}
                </button>
              )}
            </div>

            {/* Send/Stop Button */}
            {isGenerating ? (
              <Button
                type="button"
                onClick={handleStop}
                size="icon"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-destructive hover:bg-destructive/90 text-destructive-foreground transition-all duration-200 flex-shrink-0"
              >
                <Square className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={disabled || (!message.trim() && attachments.length === 0) || limitError}
                size="icon"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground disabled:opacity-30 transition-all duration-200 flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </form>

      {/* Helper Text or Error */}
      {limitError ? (
        <p className="text-xs text-destructive text-center mt-2 font-medium px-2">
          Weekly token limit has been reached and it will be reset on{" "}
          {resetDate ? new Date(resetDate).toLocaleDateString() : "a later date"}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground text-center mt-2 hidden sm:block">
          Press Enter to send, Shift+Enter for new line
        </p>
      )}

      <AuthRequiredModal
        isOpen={authModalFeature !== null}
        onClose={() => setAuthModalFeature(null)}
        title={
          authModalFeature === "search"
            ? "Login to use search"
            : authModalFeature === "code"
              ? "Login to run code"
              : "Login to upload files"
        }
        description={
          authModalFeature === "search"
            ? "Search is only available for signed-in users. Login or register to use web search."
            : authModalFeature === "code"
              ? "Sandbox code execution is only available for signed-in users. Login or register to enable it."
              : "File uploads are only available for signed-in users. Login or register to attach files."
        }
        callbackUrl={pathname || "/chat"}
      />
    </div>
  );
}
