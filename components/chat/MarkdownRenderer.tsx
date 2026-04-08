"use client";

import type { ReactElement, ReactNode } from "react";
import "katex/dist/katex.min.css";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./CodeBlock";

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const components: Components = {
  p: ({ children }) => <p className="my-3 leading-7">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc pl-5 space-y-1.5">{children}</ul>,
  ol: ({ children }) => <ol className="my-3 list-decimal pl-5 space-y-1.5">{children}</ol>,
  li: ({ children }) => <li className="leading-7">{children}</li>,
  h1: ({ children }) => <h1 className="mt-6 mb-3 text-xl font-semibold leading-tight first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-6 mb-3 text-lg font-semibold leading-tight first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-5 mb-2 text-base font-semibold leading-tight first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-4 mb-2 text-sm font-semibold leading-tight first:mt-0">{children}</h4>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="text-muted-foreground">{children}</del>,
  blockquote: ({ children }) => (
    <blockquote className="my-4 border-l-2 border-border pl-4 text-muted-foreground">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      className="text-primary underline underline-offset-2"
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  ),
  hr: () => <hr className="my-5 border-border" />,
  code: ({ className, children, ...props }) => {
    const isBlockCode = Boolean(className?.includes("language-"));

    if (isBlockCode) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }

    return (
      <code
        className="rounded bg-secondary px-1.5 py-0.5 text-[0.9em] text-foreground"
        style={{ fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace" }}
        {...props}
      >
        {children}
      </code>
    );
  },
  pre: ({ children }) => {
    const codeElement = children as ReactElement<{
      className?: string;
      children?: ReactNode;
    }>;

    if (codeElement?.props) {
      const className = codeElement.props.className || "";
      const match = /language-([\w-]+)/.exec(className);
      const language = match ? match[1] : undefined;
      const codeContent = String(codeElement.props.children || "").replace(/\n$/, "");

      return <CodeBlock language={language}>{codeContent}</CodeBlock>;
    }

    return <pre className="my-4 overflow-x-auto rounded-lg border border-border bg-secondary p-4">{children}</pre>;
  },
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-secondary/60">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-t border-border align-top">{children}</tr>,
  th: ({ children }) => <th className="px-3 py-2 text-left font-medium">{children}</th>,
  td: ({ children }) => <td className="px-3 py-2 align-top">{children}</td>,
  input: ({ type, checked, disabled }) => {
    if (type !== "checkbox") return <input type={type} disabled={disabled} />;
    return (
      <input
        type="checkbox"
        checked={checked}
        disabled
        className="mr-2 translate-y-[1px] accent-primary"
      />
    );
  },
};

export function MarkdownRenderer({ content, className }: MarkdownRendererProps) {
  return (
    <div className={cn("markdown-renderer text-sm text-foreground overflow-hidden break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
