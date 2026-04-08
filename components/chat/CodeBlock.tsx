"use client";

import { useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Custom dark theme matching the app's aesthetic
const customTheme: { [key: string]: React.CSSProperties } = {
  'code[class*="language-"]': {
    color: "#e0e0e0",
    background: "none",
    fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, Monaco, Consolas, monospace",
    fontSize: "0.875rem",
    textAlign: "left",
    whiteSpace: "pre",
    wordSpacing: "normal",
    wordBreak: "normal",
    wordWrap: "normal",
    lineHeight: "1.6",
    tabSize: 2,
    hyphens: "none",
  },
  'pre[class*="language-"]': {
    color: "#e0e0e0",
    background: "#0d0d0f",
    fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, Monaco, Consolas, monospace",
    fontSize: "0.875rem",
    textAlign: "left",
    whiteSpace: "pre",
    wordSpacing: "normal",
    wordBreak: "normal",
    wordWrap: "normal",
    lineHeight: "1.6",
    tabSize: 2,
    hyphens: "none",
    padding: "1rem",
    margin: 0,
    overflow: "auto",
    borderRadius: 0,
  },
  comment: { color: "#6a737d" },
  prolog: { color: "#6a737d" },
  doctype: { color: "#6a737d" },
  cdata: { color: "#6a737d" },
  punctuation: { color: "#9ca3af" },
  namespace: { opacity: 0.7 },
  property: { color: "#79c0ff" },
  tag: { color: "#7ee787" },
  boolean: { color: "#ff7b72" },
  number: { color: "#ff9f68" },
  constant: { color: "#79c0ff" },
  symbol: { color: "#ff7b72" },
  deleted: { color: "#ffa198" },
  selector: { color: "#7ee787" },
  "attr-name": { color: "#79c0ff" },
  string: { color: "#a5d6ff" },
  char: { color: "#a5d6ff" },
  builtin: { color: "#ffa657" },
  inserted: { color: "#7ee787" },
  operator: { color: "#ff7b72" },
  entity: { color: "#ffa657", cursor: "help" },
  url: { color: "#a5d6ff" },
  variable: { color: "#ffa657" },
  atrule: { color: "#ff7b72" },
  "attr-value": { color: "#a5d6ff" },
  function: { color: "#d2a8ff" },
  "class-name": { color: "#ffa657" },
  keyword: { color: "#ff7b72" },
  regex: { color: "#a5d6ff" },
  important: { color: "#ff7b72", fontWeight: "bold" },
  bold: { fontWeight: "bold" },
  italic: { fontStyle: "italic" },
};

interface CodeBlockProps {
  language?: string;
  children: string;
  /** Merged onto the outer wrapper (e.g. `my-0` when nested inside a tight layout). */
  className?: string;
}

// Language display name mapping
const languageDisplayNames: Record<string, string> = {
  js: "javascript",
  javascript: "javascript",
  ts: "typescript",
  typescript: "typescript",
  tsx: "tsx",
  jsx: "jsx",
  py: "python",
  python: "python",
  rb: "ruby",
  ruby: "ruby",
  go: "go",
  rust: "rust",
  rs: "rust",
  java: "java",
  cpp: "cpp",
  c: "c",
  cs: "csharp",
  csharp: "csharp",
  php: "php",
  swift: "swift",
  kotlin: "kotlin",
  scala: "scala",
  sql: "sql",
  html: "html",
  css: "css",
  scss: "scss",
  sass: "sass",
  less: "less",
  json: "json",
  yaml: "yaml",
  yml: "yaml",
  xml: "xml",
  md: "markdown",
  markdown: "markdown",
  bash: "bash",
  sh: "shell",
  shell: "shell",
  zsh: "zsh",
  powershell: "powershell",
  ps1: "powershell",
  dockerfile: "dockerfile",
  docker: "dockerfile",
  graphql: "graphql",
  gql: "graphql",
  vue: "vue",
  svelte: "svelte",
  lua: "lua",
  perl: "perl",
  r: "r",
  dart: "dart",
  elixir: "elixir",
  erlang: "erlang",
  haskell: "haskell",
  clojure: "clojure",
  lisp: "lisp",
  scheme: "scheme",
  ocaml: "ocaml",
  fsharp: "fsharp",
  zig: "zig",
  nim: "nim",
  diff: "diff",
  ini: "ini",
  toml: "toml",
  makefile: "makefile",
  cmake: "cmake",
  nginx: "nginx",
  apache: "apache",
};

export function CodeBlock({ language, children, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const displayLanguage = language
    ? languageDisplayNames[language.toLowerCase()] || language.toLowerCase()
    : "code";

  const lineCount = children.split("\n").length;
  const showLineNumbers = lineCount > 5;
  const needsScroll = lineCount > 20;

  return (
    <div
      className={cn(
        "relative my-4 rounded-xl border border-[#222226] bg-[#0d0d0f] group/codeblock",
        className
      )}
    >
      {/* Scrollable container for code */}
      <div 
        className="overflow-auto"
        style={{ maxHeight: needsScroll ? '500px' : 'none' }}
      >
        {/* Sticky header bar with language + copy button */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2 bg-[#0d0d0f]/95 backdrop-blur-sm border-b border-[#222226]/50">
          <span className="text-xs font-medium text-[#6b6b70]">
            {displayLanguage}
          </span>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all duration-200 hover:bg-[#222226] text-[#8b8b90] hover:text-white"
            aria-label="Copy code"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>

        {/* Code content with syntax highlighting */}
        <div className="overflow-x-auto">
          <SyntaxHighlighter
            language={language || "text"}
            style={customTheme}
            showLineNumbers={showLineNumbers}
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
            codeTagProps={{
              style: {
                fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', 'Fira Code', 'SF Mono', Menlo, Monaco, Consolas, monospace",
              },
            }}
          >
            {children}
          </SyntaxHighlighter>
        </div>
      </div>
    </div>
  );
}

