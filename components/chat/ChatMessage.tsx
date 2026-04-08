"use client";

import { cn } from "@/lib/utils";
import {
  User,
  Sparkles,
  Copy,
  Check,
  ImageOff,
  ChevronDown,
  Brain,
  Globe,
  Terminal,
  FileText,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  GitBranch,
  Pencil,
  X,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { ArtifactCard, parseArtifacts, ArtifactData } from "./Artifact";
import { ThinkingBlock, parseThinkingFromContent } from "./ThinkingBlock";
import { ToolCallBlock, getToolCallDisplay } from "./ToolCallBlock";
import { MarkdownRenderer } from "./MarkdownRenderer";
import type { Attachment } from "./ChatInput";
import type { MessageNerdStats } from "@/lib/chat-messages";

interface ToolCall {
  id: string;
  name: string;
  arguments: string;
  result?: string;
  isSearching?: boolean;
  batch?: number;
}

interface TimelineItem {
  id: string;
  type: "reasoning" | "content" | "tool_call";
  content?: string;
  toolCall?: ToolCall;
}

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  model?: string;
  modelDisplayName?: string;
  companyLogo?: string;
  isLast?: boolean;
  onArtifactSelect?: (artifact: ArtifactData) => void;
  thinking?: string | string[];
  thinkingStartTime?: number;
  nerdStats?: MessageNerdStats;
  showNerdStats?: boolean;
  toolCalls?: ToolCall[];
  timeline?: TimelineItem[];
  attachments?: Attachment[];
  attachmentUrlPrefix?: string;
  branchIndex?: number;
  branchCount?: number;
  onPreviousBranch?: () => void;
  onNextBranch?: () => void;
  onRegenerate?: () => void;
  onFork?: () => void;
  onEditSubmit?: (content: string) => Promise<void> | void;
  actionsDisabled?: boolean;
}

function MessageActionButton({
  icon,
  label,
  onClick,
  disabled = false,
  ariaLabel,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel || label}
      className={cn(
        "group/action inline-flex h-8 items-center gap-2 overflow-hidden rounded-md px-2 text-xs text-muted-foreground transition-all duration-200",
        "hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
        "disabled:opacity-50",
        active && "text-foreground"
      )}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="max-w-0 whitespace-nowrap opacity-0 transition-all duration-200 group-hover/action:max-w-20 group-hover/action:opacity-100 group-focus-visible/action:max-w-20 group-focus-visible/action:opacity-100">
        {label}
      </span>
    </button>
  );
}

function InterleavedBlocks({
  parsedThinking,
  toolCalls,
  isThinkingStreaming,
}: {
  parsedThinking: string[] | null;
  toolCalls?: ToolCall[];
  isThinkingStreaming: boolean;
}) {
  const [isCollapsed, setIsCollapsed] = useState(true);

  const thinkingCount = parsedThinking?.length ?? 0;
  const searchCalls = toolCalls?.filter((tc) => tc.name === "search").length ?? 0;
  const codeCalls = toolCalls?.filter((tc) => tc.name === "run_code").length ?? 0;
  const maxBatch = toolCalls && toolCalls.length > 0
    ? Math.max(...toolCalls.map(tc => tc.batch ?? 0))
    : -1;
  const phases = Math.max(thinkingCount, maxBatch + 1);
  const totalBlocks = thinkingCount + (toolCalls ? new Set(toolCalls.map(tc => tc.batch ?? 0)).size : 0);

  const buildElements = () => {
    const elements: React.ReactNode[] = [];

    for (let i = 0; i < phases; i++) {
      if (parsedThinking && i < parsedThinking.length) {
        elements.push(
          <ThinkingBlock
            key={`thinking-${i}`}
            thinking={parsedThinking[i]}
            isStreaming={isThinkingStreaming && i === parsedThinking.length - 1}
          />
        );
      }
      if (toolCalls) {
        const batchCalls = toolCalls.filter(tc => (tc.batch ?? 0) === i);
        if (batchCalls.length > 0) {
          elements.push(
            <div key={`tool-batch-${i}`} className="space-y-2">
              {batchCalls.map((tc) => {
                const { query, subtitle } = getToolCallDisplay(tc.name, tc.arguments);
                return (
                  <ToolCallBlock
                    key={tc.id}
                    name={tc.name}
                    query={query}
                    subtitle={subtitle}
                    result={tc.result}
                    isSearching={tc.isSearching}
                  />
                );
              })}
            </div>
          );
        }
      }
    }

    if (parsedThinking && parsedThinking.length > phases) {
      for (let i = phases; i < parsedThinking.length; i++) {
        elements.push(
          <ThinkingBlock
            key={`thinking-${i}`}
            thinking={parsedThinking[i]}
            isStreaming={isThinkingStreaming && i === parsedThinking.length - 1}
          />
        );
      }
    }

    return elements;
  };

  // If 2 or fewer blocks, render inline without collapsible wrapper
  if (totalBlocks <= 2) {
    return <>{buildElements()}</>;
  }

  // Build summary text
  const parts: string[] = [];
  if (thinkingCount > 0) parts.push(`${thinkingCount} thinking step${thinkingCount > 1 ? "s" : ""}`);
  if (searchCalls > 0) parts.push(`${searchCalls} search${searchCalls > 1 ? "es" : ""}`);
  if (codeCalls > 0) parts.push(`${codeCalls} code run${codeCalls > 1 ? "s" : ""}`);
  const summary = parts.join(" and ");

  // While actively streaming, show expanded
  const effectiveCollapsed = isThinkingStreaming ? false : isCollapsed;

  return (
    <div className="my-3 rounded-lg border border-border/50 bg-secondary/30 overflow-hidden">
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-secondary/50 transition-colors"
      >
        <div className="flex items-center gap-1.5">
          {thinkingCount > 0 && <Brain className="w-3.5 h-3.5 text-purple-400" />}
          {searchCalls > 0 && <Globe className="w-3.5 h-3.5 text-blue-400" />}
          {codeCalls > 0 && <Terminal className="w-3.5 h-3.5 text-amber-400" />}
        </div>
        <span className="text-muted-foreground font-medium">
          {summary}
        </span>
        <ChevronDown
          className={cn(
            "w-4 h-4 text-muted-foreground ml-auto transition-transform duration-200",
            !effectiveCollapsed && "rotate-180"
          )}
        />
      </button>

      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          effectiveCollapsed ? "max-h-0 opacity-0" : "opacity-100"
        )}
        style={effectiveCollapsed ? undefined : { maxHeight: "none" }}
      >
        <div className="px-2 pb-2 border-t border-border/50">
          {buildElements()}
        </div>
      </div>
    </div>
  );
}

export function ChatMessage({
  role,
  content,
  model,
  modelDisplayName,
  companyLogo,
  isLast,
  onArtifactSelect,
  thinking,
  thinkingStartTime,
  nerdStats,
  showNerdStats = false,
  toolCalls,
  timeline,
  attachments,
  attachmentUrlPrefix = "/api/upload/serve",
  branchIndex = 0,
  branchCount = 1,
  onPreviousBranch,
  onNextBranch,
  onRegenerate,
  onFork,
  onEditSubmit,
  actionsDisabled = false,
}: ChatMessageProps) {
  const [copied, setCopied] = useState(false);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [isEditing, setIsEditing] = useState(false);
  const [draftContent, setDraftContent] = useState(content);

  // Parse thinking content from stored messages (if no explicit thinking prop)
  const { parsedThinking, mainContent } = useMemo(() => {
    if (role === "assistant" && !thinking) {
      // Try to extract thinking from <think> tags in stored content
      const { thinking: parsed, mainContent: main } = parseThinkingFromContent(content);
      return { parsedThinking: parsed, mainContent: main };
    }
    // Normalize thinking to string[] | null
    if (thinking) {
      const thinkingArray = Array.isArray(thinking) ? thinking : [thinking];
      const nonEmpty = thinkingArray.filter(t => t.trim());
      return { parsedThinking: nonEmpty.length > 0 ? nonEmpty : null, mainContent: content };
    }
    return { parsedThinking: null, mainContent: content };
  }, [content, role, thinking]);

  // Determine if thinking is currently streaming
  const isThinkingStreaming = Boolean(thinkingStartTime);

  const hasTimeline = role === "assistant" && Array.isArray(timeline) && timeline.length > 0;
  const lastReasoningIndex = hasTimeline
    ? timeline.reduce((last, item, index) => (item.type === "reasoning" ? index : last), -1)
    : -1;

  // Parse content into segments (text and artifacts inline)
  const { segments, hasStreamingArtifact } = useMemo(() => {
    if (role === "assistant") {
      return parseArtifacts(mainContent);
    }
    return { segments: [{ type: "text" as const, content: mainContent }], artifacts: [], hasStreamingArtifact: false };
  }, [mainContent, role]);

  // Count artifact segments to identify the last one (which is streaming if hasStreamingArtifact)
  const artifactCount = segments.filter(s => s.type === "artifact").length;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    if (!isEditing) {
      setDraftContent(content);
    }
  }, [content, isEditing]);

  const handleSaveEdit = async () => {
    const trimmed = draftContent.trim();
    if (!trimmed || !onEditSubmit) {
      return;
    }

    await onEditSubmit(trimmed);
    setIsEditing(false);
  };

  const getAttachmentUrl = (attachmentId: string) => `${attachmentUrlPrefix}/${attachmentId}`;
  const showBranchControls = branchCount > 1;
  const showCopyAction = Boolean(content);
  const showRetryAction = Boolean(onRegenerate);
  const hasVisibleNerdStats = Boolean(
    showNerdStats &&
    role === "assistant" &&
    (typeof nerdStats?.ttftMs === "number" || typeof nerdStats?.tokensPerSecond === "number")
  );
  const showActions =
    showBranchControls ||
    showCopyAction ||
    showRetryAction ||
    Boolean(onFork) ||
    Boolean(onEditSubmit) ||
    hasVisibleNerdStats;

  const formatTtft = (value: number) => {
    if (value >= 1000) {
      return `${(value / 1000).toFixed(value >= 10_000 ? 1 : 2)}s`;
    }

    return `${Math.round(value)}ms`;
  };

  const formatTps = (value: number) => {
    if (value >= 100) {
      return value.toFixed(0);
    }

    if (value >= 10) {
      return value.toFixed(1);
    }

    return value.toFixed(2);
  };

  return (
    <div
      className={cn(
        "py-4 sm:py-6 px-3 sm:px-4 animate-fade-in group",
        role === "assistant" ? "message-assistant" : ""
      )}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        {/* Avatar */}
        <div
          className={cn(
            "w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center flex-shrink-0",
            role === "assistant"
              ? "bg-primary/20"
              : "bg-secondary"
          )}
        >
          {role === "assistant" ? (
            companyLogo ? (
              <img
                src={companyLogo}
                alt=""
                className="w-4 h-4 sm:w-5 sm:h-5 rounded-sm object-contain"
              />
            ) : (
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary" />
            )
          ) : (
            <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-muted-foreground" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Header with role label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-foreground">
              {role === "assistant" ? (modelDisplayName || "Assistant") : "You"}
            </span>
          </div>

          {/* Timeline (preferred for new streams) or legacy separated blocks */}
          {hasTimeline ? (
            <div className="space-y-0 overflow-hidden">
              {timeline!.map((item, index) => {
                if (item.type === "reasoning") {
                  return (
                    <ThinkingBlock
                      key={item.id}
                      thinking={item.content || ""}
                      isStreaming={isThinkingStreaming && index === lastReasoningIndex}
                    />
                  );
                }

                if (item.type === "tool_call" && item.toolCall) {
                  const { query, subtitle } = getToolCallDisplay(
                    item.toolCall.name,
                    item.toolCall.arguments
                  );

                  return (
                    <ToolCallBlock
                      key={item.id}
                      name={item.toolCall.name}
                      query={query}
                      subtitle={subtitle}
                      result={item.toolCall.result}
                      isSearching={item.toolCall.isSearching}
                    />
                  );
                }

                const { segments: timelineSegments, hasStreamingArtifact: timelineHasStreamingArtifact } = parseArtifacts(item.content || "");
                const timelineArtifactCount = timelineSegments.filter((s) => s.type === "artifact").length;

                return (
                  <div key={item.id} className="space-y-0 overflow-hidden">
                    {timelineSegments.map((segment, segmentIndex) => {
                      if (segment.type === "text") {
                        return (
                          <MarkdownRenderer key={segmentIndex} content={segment.content} />
                        );
                      }

                      const artifactIndex = timelineSegments.slice(0, segmentIndex + 1).filter((s) => s.type === "artifact").length;
                      const isLastArtifact = artifactIndex === timelineArtifactCount;
                      const isStreamingArtifact = timelineHasStreamingArtifact && isLastArtifact;

                      return (
                        <ArtifactCard
                          key={`timeline-artifact-${item.id}-${segmentIndex}-${segment.artifact.name}`}
                          artifact={segment.artifact}
                          onClick={() => onArtifactSelect?.(segment.artifact)}
                          isStreaming={isStreamingArtifact}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <InterleavedBlocks
              parsedThinking={parsedThinking}
              toolCalls={toolCalls}
              isThinkingStreaming={isThinkingStreaming}
            />
          )}

          {/* Attachments - shown for user messages with attached files */}
          {role === "user" && attachments && attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((attachment, index) =>
                attachment.kind === "image" ? (
                  failedImages.has(attachment.id) ? (
                    <div
                      key={attachment.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-secondary text-muted-foreground text-sm"
                    >
                      <ImageOff className="w-4 h-4" />
                      <span>Image unavailable</span>
                    </div>
                  ) : (
                    <a
                      key={attachment.id}
                      href={getAttachmentUrl(attachment.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <img
                        src={getAttachmentUrl(attachment.id)}
                        alt={attachment.filename || `Attached image ${index + 1}`}
                        className="max-h-48 rounded-lg border border-border object-contain hover:opacity-90 transition-opacity"
                        onError={() =>
                          setFailedImages((prev) => new Set(prev).add(attachment.id))
                        }
                      />
                    </a>
                  )
                ) : (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-secondary text-muted-foreground text-sm"
                  >
                    <FileText className="w-4 h-4" />
                    <a
                      href={getAttachmentUrl(attachment.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {attachment.filename || "Text file"}
                    </a>
                  </div>
                )
              )}
            </div>
          )}

          {role === "user" && isEditing ? (
            <div className="space-y-2">
              <textarea
                value={draftContent}
                onChange={(event) => setDraftContent(event.target.value)}
                disabled={actionsDisabled}
                className="min-h-28 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveEdit}
                  disabled={actionsDisabled || !draftContent.trim() || draftContent.trim() === content.trim()}
                  className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground transition-colors disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
                <button
                  onClick={() => {
                    setDraftContent(content);
                    setIsEditing(false);
                  }}
                  disabled={actionsDisabled}
                  className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          ) : (
            /* Message Content - legacy path (timeline mode renders inline above) */
            !hasTimeline && <div className="space-y-0 overflow-hidden">
              {segments.map((segment, index) => {
                if (segment.type === "text") {
                  return (
                    <MarkdownRenderer key={index} content={segment.content} />
                  );
                } else {
                  const artifactIndex = segments.slice(0, index + 1).filter(s => s.type === "artifact").length;
                  const isLastArtifact = artifactIndex === artifactCount;
                  const isStreamingArtifact = hasStreamingArtifact && isLastArtifact;

                  return (
                    <ArtifactCard
                      key={`artifact-${index}-${segment.artifact.name}`}
                      artifact={segment.artifact}
                      onClick={() => onArtifactSelect?.(segment.artifact)}
                      isStreaming={isStreamingArtifact}
                    />
                  );
                }
              })}
            </div>
          )}

          {showActions && !isEditing && (
            <div
              className={cn(
                "flex items-center gap-2 pt-2 transition-opacity",
                hasVisibleNerdStats ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              )}
            >
              {hasVisibleNerdStats && (
                <div className="mr-1 flex items-center gap-2 rounded-md border border-border/60 bg-secondary/30 px-2 py-1 text-[11px] text-muted-foreground">
                  {typeof nerdStats?.ttftMs === "number" && (
                    <span className="font-mono">TTFT {formatTtft(nerdStats.ttftMs)}</span>
                  )}
                  {typeof nerdStats?.tokensPerSecond === "number" && (
                    <span className="font-mono">TPS {formatTps(nerdStats.tokensPerSecond)}</span>
                  )}
                </div>
              )}

              {showBranchControls && (
                <div className="flex items-center gap-1 rounded-md border border-border/60 bg-secondary/40 px-1 py-1 text-xs text-muted-foreground">
                  <MessageActionButton
                    icon={<ChevronLeft className="w-3.5 h-3.5" />}
                    label="Previous"
                    onClick={onPreviousBranch}
                    disabled={actionsDisabled}
                    ariaLabel="Previous branch"
                  />
                  <span className="min-w-12 text-center">
                    {branchIndex + 1} / {branchCount}
                  </span>
                  <MessageActionButton
                    icon={<ChevronRight className="w-3.5 h-3.5" />}
                    label="Next"
                    onClick={onNextBranch}
                    disabled={actionsDisabled}
                    ariaLabel="Next branch"
                  />
                </div>
              )}

              {showCopyAction && (
                <MessageActionButton
                  onClick={handleCopy}
                  icon={
                    copied ? (
                      <Check className="w-3.5 h-3.5 text-green-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )
                  }
                  label={copied ? "Copied" : "Copy"}
                  ariaLabel="Copy message"
                  active={copied}
                />
              )}

              {showRetryAction && (
                <MessageActionButton
                  onClick={onRegenerate}
                  disabled={actionsDisabled}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                  label="Retry"
                />
              )}

              {onFork && (
                <MessageActionButton
                  onClick={onFork}
                  disabled={actionsDisabled}
                  icon={<GitBranch className="w-3.5 h-3.5" />}
                  label="Fork"
                />
              )}

              {role === "user" && onEditSubmit && (
                <MessageActionButton
                  onClick={() => {
                    setDraftContent(content);
                    setIsEditing(true);
                  }}
                  disabled={actionsDisabled}
                  icon={<Pencil className="w-3.5 h-3.5" />}
                  label="Edit"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
