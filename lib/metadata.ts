import type { Metadata } from "next";

export const APP_NAME = "Teichat CE";
export const APP_DESCRIPTION =
  "Teichat CE is a polished multi-model AI workspace for focused conversations, file-aware workflows, and faster research.";

export function buildPageTitle(title?: string | null) {
  const normalizedTitle = title?.trim();
  return normalizedTitle ? `${normalizedTitle} | ${APP_NAME}` : APP_NAME;
}

export function buildChatDescription(title?: string | null) {
  const normalizedTitle = title?.trim();

  if (!normalizedTitle || normalizedTitle === "New Chat") {
    return "Start a new conversation, compare models, and keep your work organized in one professional AI workspace.";
  }

  return `Continue "${normalizedTitle}" in ${APP_NAME}, a professional AI workspace built for clear, organized conversations.`;
}

export function buildOpenGraphMetadata(
  title?: string | null,
  description?: string
): Metadata["openGraph"] {
  return {
    type: "website",
    locale: "en_US",
    siteName: APP_NAME,
    title: buildPageTitle(title),
    description: description || APP_DESCRIPTION,
  };
}

export function buildTwitterMetadata(
  title?: string | null,
  description?: string
): Metadata["twitter"] {
  return {
    card: "summary",
    title: buildPageTitle(title),
    description: description || APP_DESCRIPTION,
  };
}
