"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import {
  Code,
  FileText,
  Globe,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  ExternalLink,
  X,
  GripVertical,
  Terminal,
  AlertCircle,
  AlertTriangle,
  Info,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "./MarkdownRenderer";

// Custom dark theme for code
const customTheme: { [key: string]: React.CSSProperties } = {
  'code[class*="language-"]': {
    color: "#e0e0e0",
    background: "none",
    fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace",
    fontSize: "0.875rem",
    lineHeight: "1.6",
  },
  'pre[class*="language-"]': {
    color: "#e0e0e0",
    background: "transparent",
    fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace",
    fontSize: "0.875rem",
    lineHeight: "1.6",
    padding: "1rem",
    margin: 0,
    overflow: "auto",
  },
  comment: { color: "#6a737d" },
  punctuation: { color: "#9ca3af" },
  property: { color: "#79c0ff" },
  tag: { color: "#7ee787" },
  boolean: { color: "#ff7b72" },
  number: { color: "#ff9f68" },
  constant: { color: "#79c0ff" },
  string: { color: "#a5d6ff" },
  operator: { color: "#ff7b72" },
  function: { color: "#d2a8ff" },
  keyword: { color: "#ff7b72" },
  "class-name": { color: "#ffa657" },
};

export interface ArtifactData {
  name: string;
  type: string;
  content: string;
  language?: string;
}

interface ArtifactProps {
  artifact: ArtifactData;
  onExpand?: () => void;
  isExpanded?: boolean;
}

function getArtifactIcon(type: string) {
  if (type === "html") return Globe;
  if (type.startsWith("code:")) return Code;
  if (type === "markdown") return FileText;
  return FileText;
}

function getArtifactTypeLabel(type: string) {
  if (type === "html") return "HTML";
  if (type.startsWith("code:")) {
    const lang = type.split(":")[1];
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  }
  if (type === "markdown") return "Markdown";
  return "Document";
}

export function Artifact({ artifact, onExpand, isExpanded }: ArtifactProps) {
  const [copied, setCopied] = useState(false);
  const Icon = getArtifactIcon(artifact.type);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={cn(
        "artifact-card my-4 rounded-xl border border-[#222226] bg-gradient-to-b from-[#151518] to-[#0d0d0f] overflow-hidden",
        "transition-all duration-300 hover:border-[#3a3a3e]",
        isExpanded && "fixed inset-4 z-50 m-0"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#1A1A1E]/50 border-b border-[#222226]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Icon className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground">
              {artifact.name}
            </h4>
            <span className="text-xs text-muted-foreground">
              {getArtifactTypeLabel(artifact.type)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleCopy}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
            title="Copy content"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
          {onExpand && (
            <button
              onClick={onExpand}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
              title={isExpanded ? "Minimize" : "Expand"}
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div
        className={cn(
          "overflow-auto",
          isExpanded ? "h-[calc(100%-60px)]" : "max-h-[400px]"
        )}
      >
        <ArtifactContent artifact={artifact} />
      </div>
    </div>
  );
}

function ArtifactContent({ artifact, isStreaming }: { artifact: ArtifactData; fillHeight?: boolean; isStreaming?: boolean }) {
  if (artifact.type === "html") {
    return (
      <div className="h-full">
        <HTMLPreview content={artifact.content} isStreaming={isStreaming} />
      </div>
    );
  }

  if (artifact.type.startsWith("code:")) {
    const language = artifact.type.split(":")[1];
    return (
      <div className="p-0">
        <SyntaxHighlighter
          language={language}
          style={customTheme}
          showLineNumbers
          lineNumberStyle={{
            minWidth: "2.5em",
            paddingRight: "1em",
            color: "#4a4a4e",
            textAlign: "right",
            userSelect: "none",
            borderRight: "1px solid #222226",
            marginRight: "1em",
          }}
          customStyle={{
            margin: 0,
            background: "transparent",
            padding: "1rem",
          }}
        >
          {artifact.content}
        </SyntaxHighlighter>
      </div>
    );
  }

  if (artifact.type === "markdown") {
    return (
      <MarkdownRenderer content={artifact.content} className="p-4" />
    );
  }

  // Fallback: render as plain text
  return (
    <pre className="p-4 text-sm text-foreground/80 whitespace-pre-wrap">
      {artifact.content}
    </pre>
  );
}

interface ConsoleMessage {
  id: number;
  type: 'log' | 'error' | 'warn' | 'info';
  args: string[];
  timestamp: Date;
}

function HTMLPreview({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  const [showCode, setShowCode] = useState(isStreaming ?? false);
  const [showConsole, setShowConsole] = useState(false);
  const [consoleMessages, setConsoleMessages] = useState<ConsoleMessage[]>([]);
  const [messageId, setMessageId] = useState(0);
  const prevIsStreaming = useRef(isStreaming);
  const iframeId = useRef(`iframe-${Math.random().toString(36).substr(2, 9)}`);
  
  useEffect(() => {
    if (prevIsStreaming.current && !isStreaming) {
      setShowCode(false);
    }
    prevIsStreaming.current = isStreaming;
  }, [isStreaming]);
  
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'console' && event.data.iframeId === iframeId.current) {
        setConsoleMessages(prev => [...prev, {
          id: messageId,
          type: event.data.method || 'log',
          args: event.data.args || [],
          timestamp: new Date(),
        }]);
        setMessageId(id => id + 1);
      }
    };
    
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [messageId]);

  const clearConsole = () => setConsoleMessages([]);
  
  const effectiveShowCode = isStreaming ? true : showCode;

  const consoleInterceptor = `<script>
(function() {
  const iframeId = '${iframeId.current}';
  const sendToParent = (method, args) => {
    try {
      parent.postMessage({
        type: 'console',
        iframeId: iframeId,
        method: method,
        args: args.map(arg => {
          if (arg === undefined) return 'undefined';
          if (arg === null) return 'null';
          if (typeof arg === 'object') {
            try { return JSON.stringify(arg, null, 2); } catch(e) { return String(arg); }
          }
          return String(arg);
        })
      }, '*');
    } catch(e) {}
  };
  const originalConsole = {
    log: console.log.bind(console),
    error: console.error.bind(console),
    warn: console.warn.bind(console),
    info: console.info.bind(console)
  };
  console.log = function() { sendToParent('log', Array.from(arguments)); originalConsole.log.apply(console, arguments); };
  console.error = function() { sendToParent('error', Array.from(arguments)); originalConsole.error.apply(console, arguments); };
  console.warn = function() { sendToParent('warn', Array.from(arguments)); originalConsole.warn.apply(console, arguments); };
  console.info = function() { sendToParent('info', Array.from(arguments)); originalConsole.info.apply(console, arguments); };
  window.onerror = function(msg, url, line, col, error) {
    sendToParent('error', [msg + ' (line ' + line + ')']);
    return false;
  };
})();
</script>`;

  const htmlContent = content.includes("<!DOCTYPE") || content.includes("<html")
    ? content.replace(/<head>/i, `<head>${consoleInterceptor}`)
    : `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${consoleInterceptor}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { 
      font-family: system-ui, -apple-system, sans-serif;
      padding: 1rem;
      background: white;
      color: #1a1a1a;
      min-height: 100vh;
    }
  </style>
</head>
<body>
${content}
</body>
</html>`;

  const srcDoc = htmlContent;

  return (
    <div className="relative h-full flex flex-col">
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-[#1A1A1E]/90 backdrop-blur-sm rounded-lg p-1 shadow-lg">
        <button
          onClick={() => !isStreaming && setShowCode(false)}
          disabled={isStreaming}
          className={cn(
            "px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
            !effectiveShowCode
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
            isStreaming && "opacity-50 cursor-not-allowed"
          )}
        >
          Preview
        </button>
        <button
          onClick={() => setShowCode(true)}
          className={cn(
            "px-3 py-1.5 text-xs font-medium rounded-md transition-colors",
            effectiveShowCode
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Code
        </button>
        {!effectiveShowCode && (
          <button
            onClick={() => setShowConsole(!showConsole)}
            className={cn(
              "relative p-1.5 rounded-md transition-colors",
              showConsole
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
              consoleMessages.length > 0 && !showConsole && "text-yellow-400"
            )}
            title="Toggle Console"
          >
            <Terminal className="w-4 h-4" />
            {consoleMessages.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 text-[10px] font-bold bg-yellow-500 text-black rounded-full flex items-center justify-center">
                {consoleMessages.length > 99 ? '99+' : consoleMessages.length}
              </span>
            )}
          </button>
        )}
      </div>

      {effectiveShowCode ? (
        <SyntaxHighlighter
          language="html"
          style={customTheme}
          showLineNumbers
          lineNumberStyle={{
            minWidth: "2.5em",
            paddingRight: "1em",
            color: "#4a4a4e",
            textAlign: "right",
            userSelect: "none",
          }}
          customStyle={{
            margin: 0,
            background: "transparent",
            padding: "1rem",
            paddingTop: "3rem",
            height: "100%",
          }}
        >
          {content}
        </SyntaxHighlighter>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 p-3 gap-2">
          <div className={cn("flex-1 min-h-0", showConsole && "flex-[2]")}>
            <iframe
              srcDoc={srcDoc}
              className="w-full h-full rounded-lg border-0 bg-white"
              sandbox="allow-scripts allow-same-origin"
              title="HTML Preview"
            />
          </div>
          {showConsole && (
            <div className="flex-[1] min-h-[120px] max-h-[200px] flex flex-col bg-[#0d0d0f] rounded-lg border border-[#222226] overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#151518] border-b border-[#222226]">
                <span className="text-xs font-medium text-muted-foreground">Console</span>
                <button
                  onClick={clearConsole}
                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
                  title="Clear console"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-auto font-mono text-xs">
                {consoleMessages.length === 0 ? (
                  <div className="px-3 py-2 text-muted-foreground/50 italic">No console output</div>
                ) : (
                  consoleMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "px-3 py-1.5 border-b border-[#1a1a1e] flex gap-2",
                        msg.type === 'error' && "bg-red-500/10 text-red-400",
                        msg.type === 'warn' && "bg-yellow-500/10 text-yellow-400",
                        msg.type === 'info' && "text-blue-400"
                      )}
                    >
                      <span className="flex-shrink-0 mt-0.5">
                        {msg.type === 'error' && <AlertCircle className="w-3.5 h-3.5" />}
                        {msg.type === 'warn' && <AlertTriangle className="w-3.5 h-3.5" />}
                        {msg.type === 'info' && <Info className="w-3.5 h-3.5" />}
                        {msg.type === 'log' && <span className="w-3.5 h-3.5 flex items-center justify-center text-muted-foreground">›</span>}
                      </span>
                      <span className="whitespace-pre-wrap break-all flex-1">{msg.args.join(' ')}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Artifact Panel for side-by-side view
interface ArtifactPanelProps {
  artifact: ArtifactData | null;
  onClose: () => void;
  isStreaming?: boolean;
}

export function ArtifactPanel({ artifact, onClose, isResizing, isStreaming }: ArtifactPanelProps & { isResizing?: boolean }) {
  const [copied, setCopied] = useState(false);

  if (!artifact) return null;

  const Icon = getArtifactIcon(artifact.type);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenInNewTab = () => {
    if (artifact.type === "html") {
      const blob = new Blob([artifact.content], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
    }
  };

  return (
    <div className={cn("h-full flex flex-col bg-[#0d0d0f]", isResizing && "select-none")}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#151518] border-b border-[#222226]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Icon className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {artifact.name}
              </h3>
              {isStreaming && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/20">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  <span className="text-xs text-primary font-medium">Generating</span>
                </div>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {getArtifactTypeLabel(artifact.type)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={handleCopy}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
            title="Copy content"
            disabled={isStreaming}
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className={cn("w-4 h-4", isStreaming && "opacity-50")} />
            )}
          </button>
          {artifact.type === "html" && (
            <button
              onClick={handleOpenInNewTab}
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
              title="Open in new tab"
              disabled={isStreaming}
            >
              <ExternalLink className={cn("w-4 h-4", isStreaming && "opacity-50")} />
            </button>
          )}
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-[#222226] transition-colors"
            title="Close panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className={cn("flex-1 overflow-auto min-h-0", isResizing && "pointer-events-none")}>
        <div className="h-full">
          <ArtifactContent artifact={artifact} isStreaming={isStreaming} />
        </div>
      </div>
    </div>
  );
}

// Resizable wrapper for artifact panel
interface ResizableArtifactPanelProps {
  artifact: ArtifactData | null;
  isOpen: boolean;
  onClose: () => void;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  isStreaming?: boolean;
}

export function ResizableArtifactPanel({
  artifact,
  isOpen,
  onClose,
  defaultWidth = 500,
  minWidth = 350,
  maxWidth = 900,
  isStreaming = false,
}: ResizableArtifactPanelProps) {
  const [width, setWidth] = useState(defaultWidth);
  const [isResizing, setIsResizing] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Check for mobile viewport
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Handle open/close with animation
  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 300); // Match animation duration
      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRender]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isMobile) return; // No resize on mobile
    e.preventDefault();
    setIsResizing(true);
  }, [isMobile]);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing || isMobile) return;
      
      const newWidth = window.innerWidth - e.clientX;
      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setWidth(newWidth);
      }
    },
    [isResizing, minWidth, maxWidth, isMobile]
  );

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    } else {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  if (!shouldRender) return null;

  // Mobile: full-screen overlay
  if (isMobile) {
    return (
      <>
        {/* Backdrop */}
        <div 
          className={cn(
            "fixed inset-0 bg-black/60 z-40 backdrop-blur-sm",
            isClosing ? "animate-fade-out" : "animate-fade-in"
          )}
          onClick={onClose}
        />
        
        {/* Full-screen panel */}
        <div
          ref={panelRef}
          className={cn(
            "fixed inset-0 z-50 bg-[#0d0d0f]",
            isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
          )}
        >
          <ArtifactPanel artifact={artifact} onClose={onClose} isResizing={false} isStreaming={isStreaming} />
        </div>
      </>
    );
  }

  // Desktop: resizable side panel
  return (
    <>
      {/* Full-screen overlay during resize to capture all mouse events */}
      {isResizing && (
        <div className="fixed inset-0 z-50 cursor-col-resize" />
      )}
      
      <div
        ref={panelRef}
        className={cn(
          "h-full flex-shrink-0 relative border-l border-[#222226]",
          isClosing ? "artifact-panel-exit" : "artifact-panel-enter"
        )}
        style={{ 
          width: `${width}px`,
          transition: isResizing ? "none" : undefined
        }}
      >
        {/* Resize handle */}
        <div
          onMouseDown={handleMouseDown}
          className={cn(
            "absolute left-0 top-0 bottom-0 w-2 cursor-col-resize z-20",
            "hover:bg-primary/50 active:bg-primary/70 transition-colors",
            "group flex items-center justify-center",
            isResizing && "bg-primary/70"
          )}
        >
          <div className={cn(
            "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
            "opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none",
            isResizing && "opacity-100"
          )}>
            <GripVertical className="w-4 h-4 text-primary" />
          </div>
        </div>
        
        {/* Panel content */}
        <ArtifactPanel artifact={artifact} onClose={onClose} isResizing={isResizing} isStreaming={isStreaming} />
      </div>
    </>
  );
}

// Segment types for inline rendering
export type ContentSegment = 
  | { type: "text"; content: string }
  | { type: "artifact"; artifact: ArtifactData };

// Utility function to parse artifacts from message content
// Returns segments in order for inline rendering
// Handles both complete and streaming (incomplete) artifacts
export function parseArtifacts(content: string): {
  segments: ContentSegment[];
  artifacts: ArtifactData[];
  hasStreamingArtifact: boolean;
} {
  const artifacts: ArtifactData[] = [];
  const segments: ContentSegment[] = [];
  let hasStreamingArtifact = false;
  
  // First, find all complete artifacts
  const completeArtifactRegex =
    /<artifact\s+name="([^"]+)"\s+type="([^"]+)">([\s\S]*?)<\/artifact>/g;
  
  // Find incomplete (streaming) artifact - an opening tag without a closing tag
  const openTagRegex = /<artifact\s+name="([^"]+)"\s+type="([^"]+)">/g;
  
  // Collect all artifact positions (complete and incomplete)
  interface ArtifactPosition {
    start: number;
    end: number;
    name: string;
    type: string;
    content: string;
    isComplete: boolean;
  }
  
  const artifactPositions: ArtifactPosition[] = [];
  
  // Find complete artifacts
  let match;
  while ((match = completeArtifactRegex.exec(content)) !== null) {
    artifactPositions.push({
      start: match.index,
      end: match.index + match[0].length,
      name: match[1],
      type: match[2],
      content: match[3].trim(),
      isComplete: true,
    });
  }
  
  // Find incomplete artifacts (opening tag without closing)
  while ((match = openTagRegex.exec(content)) !== null) {
    const openTagEnd = match.index + match[0].length;
    
    // Check if this opening tag is part of a complete artifact we already found
    const isPartOfComplete = artifactPositions.some(
      pos => pos.isComplete && match!.index >= pos.start && match!.index < pos.end
    );
    
    if (!isPartOfComplete) {
      // Check if there's a closing tag after this opening tag
      const remainingContent = content.slice(openTagEnd);
      const hasClosingTag = remainingContent.includes('</artifact>');
      
      if (!hasClosingTag) {
        // This is a streaming artifact
        hasStreamingArtifact = true;
        artifactPositions.push({
          start: match.index,
          end: content.length, // Goes to end of content
          name: match[1],
          type: match[2],
          content: remainingContent.trim(),
          isComplete: false,
        });
      }
    }
  }
  
  // Sort by start position
  artifactPositions.sort((a, b) => a.start - b.start);
  
  // Build segments
  let lastIndex = 0;
  
  for (const pos of artifactPositions) {
    // Add text before this artifact
    if (pos.start > lastIndex) {
      const textBefore = content.slice(lastIndex, pos.start).trim();
      if (textBefore) {
        segments.push({ type: "text", content: textBefore });
      }
    }
    
    // Create artifact data
    const artifact: ArtifactData = {
      name: pos.name,
      type: pos.type,
      content: pos.content,
      language: pos.type.startsWith("code:") ? pos.type.split(":")[1] : undefined,
    };
    
    artifacts.push(artifact);
    segments.push({ type: "artifact", artifact });
    
    lastIndex = pos.end;
  }

  // Add remaining text after last artifact (only if no streaming artifact)
  if (lastIndex < content.length && !hasStreamingArtifact) {
    const remainingText = content.slice(lastIndex).trim();
    if (remainingText) {
      segments.push({ type: "text", content: remainingText });
    }
  }

  // If no artifacts found, return original content as single text segment
  if (segments.length === 0) {
    segments.push({ type: "text", content });
  }

  return { segments, artifacts, hasStreamingArtifact };
}

// Streaming artifact detection - detects partial artifacts during generation
export interface StreamingArtifact {
  name: string;
  type: string;
  content: string;
  isComplete: boolean;
}

export function parseStreamingArtifact(content: string): StreamingArtifact | null {
  // Look for an opening artifact tag
  const openTagMatch = content.match(/<artifact\s+name="([^"]+)"\s+type="([^"]+)">/);
  
  if (!openTagMatch) {
    return null;
  }
  
  const name = openTagMatch[1];
  const type = openTagMatch[2];
  const openTagEnd = openTagMatch.index! + openTagMatch[0].length;
  
  // Check if there's a closing tag
  const closeTagIndex = content.indexOf('</artifact>', openTagEnd);
  const isComplete = closeTagIndex !== -1;
  
  // Extract content (everything after the opening tag, before closing tag or end of string)
  const artifactContent = isComplete 
    ? content.slice(openTagEnd, closeTagIndex).trim()
    : content.slice(openTagEnd).trim();
  
  return {
    name,
    type,
    content: artifactContent,
    isComplete,
  };
}

// Get the last streaming artifact from content (for detecting during generation)
export function getLastStreamingArtifact(content: string): StreamingArtifact | null {
  // Find all artifact opening tags
  const openTagRegex = /<artifact\s+name="([^"]+)"\s+type="([^"]+)">/g;
  let lastMatch: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  
  while ((match = openTagRegex.exec(content)) !== null) {
    lastMatch = match;
  }
  
  if (!lastMatch) {
    return null;
  }
  
  const name = lastMatch[1];
  const type = lastMatch[2];
  const openTagEnd = lastMatch.index + lastMatch[0].length;
  
  // Check if this specific artifact has a closing tag
  const remainingContent = content.slice(openTagEnd);
  const closeTagIndex = remainingContent.indexOf('</artifact>');
  const isComplete = closeTagIndex !== -1;
  
  // Extract content
  const artifactContent = isComplete 
    ? remainingContent.slice(0, closeTagIndex).trim()
    : remainingContent.trim();
  
  return {
    name,
    type,
    content: artifactContent,
    isComplete,
  };
}

// Compact inline artifact card that opens sidebar on click
interface ArtifactCardProps {
  artifact: ArtifactData;
  onClick: () => void;
  isStreaming?: boolean;
}

export function ArtifactCard({ artifact, onClick, isStreaming }: ArtifactCardProps) {
  const Icon = getArtifactIcon(artifact.type);

  return (
    <button
      onClick={onClick}
      className={cn(
        "my-3 sm:my-4 w-full max-w-md flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-xl border bg-gradient-to-r from-[#1A1A1E] to-[#151518] transition-all duration-200 text-left group active:scale-[0.98]",
        isStreaming 
          ? "border-primary/40 animate-pulse" 
          : "border-[#222226] hover:border-primary/40 hover:bg-[#19191D]"
      )}
    >
      <div className={cn(
        "p-2 sm:p-2.5 rounded-lg transition-colors flex-shrink-0",
        isStreaming ? "bg-primary/20" : "bg-primary/10 group-hover:bg-primary/20"
      )}>
        <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="text-sm font-semibold text-foreground truncate max-w-[180px] sm:max-w-none">
            {artifact.name}
          </h4>
          {isStreaming && (
            <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 rounded-full bg-primary/20">
              <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[10px] sm:text-xs text-primary font-medium">Generating</span>
            </div>
          )}
        </div>
        <span className="text-[10px] sm:text-xs text-muted-foreground">
          {getArtifactTypeLabel(artifact.type)} · {isStreaming ? "Tap to view" : "Tap to view"}
        </span>
      </div>
      <ExternalLink className={cn(
        "w-4 h-4 transition-colors flex-shrink-0",
        isStreaming ? "text-primary" : "text-muted-foreground group-hover:text-primary"
      )} />
    </button>
  );
}
