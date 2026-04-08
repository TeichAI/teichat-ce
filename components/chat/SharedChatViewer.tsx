"use client";

import Link from "next/link";
import { useState } from "react";
import { ResizableArtifactPanel, type ArtifactData } from "@/components/chat/Artifact";
import { ChatMessage } from "@/components/chat/ChatMessage";
import type { DisplayMessage } from "@/lib/chat-messages";
import { ExternalLink } from "lucide-react";

interface SharedChatViewerProps {
  chatId: string;
  title: string;
  messages: DisplayMessage[];
  modelInfoById: Record<string, { displayName?: string; companyLogo?: string }>;
}

export function SharedChatViewer({ chatId, title, messages, modelInfoById }: SharedChatViewerProps) {
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactData | null>(null);

  return (
    <div className="flex h-screen bg-background">
      <div className="flex-1 flex flex-col overflow-hidden min-h-0">
        <div className="border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary/70">
                Shared Chat
              </div>
              <h1 className="truncate text-lg font-semibold text-foreground sm:text-xl">
                {title || "Shared Chat"}
              </h1>
              <p className="text-sm text-muted-foreground">
                View-only snapshot. Sending messages is disabled.
              </p>
            </div>

            <Link
              href="/chat/new"
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground transition-colors hover:bg-secondary"
            >
              Open Teichat CE
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden min-h-0">
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            <div className="mx-auto max-w-3xl overflow-hidden px-2 py-6 sm:px-0">
              {messages.length === 0 ? (
                <div className="px-4 py-12 text-center text-muted-foreground">
                  This shared chat does not have any viewable messages yet.
                </div>
              ) : (
                messages.map((message, index) => {
                  const modelInfo = message.model ? modelInfoById[message.model] : undefined;

                  return (
                    <ChatMessage
                      key={message.id}
                      role={message.role}
                      content={message.content}
                      model={message.model}
                      modelDisplayName={modelInfo?.displayName || message.model || undefined}
                      companyLogo={modelInfo?.companyLogo}
                      isLast={index === messages.length - 1}
                      onArtifactSelect={setSelectedArtifact}
                      thinking={message.thinking}
                      thinkingStartTime={message.thinkingStartTime}
                      toolCalls={message.toolCalls}
                      timeline={message.timeline}
                      attachments={message.attachments}
                      attachmentUrlPrefix={`/api/share/${chatId}/uploads`}
                    />
                  );
                })
              )}
            </div>
          </div>

          <ResizableArtifactPanel
            artifact={selectedArtifact}
            isOpen={selectedArtifact !== null}
            onClose={() => setSelectedArtifact(null)}
          />
        </div>
      </div>
    </div>
  );
}
