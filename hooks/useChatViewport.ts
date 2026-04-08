"use client";

import { useCallback, useEffect, useRef } from "react";
import { buildPageTitle } from "@/lib/metadata";

interface UseChatViewportOptions {
  isLoading: boolean;
  messageCount: number;
  title?: string | null;
}

export function useChatViewport(options: UseChatViewportOptions) {
  const { isLoading, messageCount, title } = options;
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isPageUnloadingRef = useRef(false);
  const userHasScrolledRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const isNearBottom = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) {
      return true;
    }

    const threshold = 150;
    return container.scrollHeight - container.scrollTop - container.clientHeight < threshold;
  }, []);

  const scrollToBottom = useCallback((instant = false) => {
    const container = messagesContainerRef.current;
    if (!container) {
      return;
    }

    container.scrollTo({
      top: container.scrollHeight,
      behavior: instant ? "instant" : "smooth",
    });
  }, []);

  const resetAutoScroll = useCallback(() => {
    userHasScrolledRef.current = false;
  }, []);

  useEffect(() => {
    const handleBeforeUnload = () => {
      isPageUnloadingRef.current = true;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) {
      return;
    }

    const handleScroll = () => {
      const currentScrollTop = container.scrollTop;
      const isScrollingUp = currentScrollTop < lastScrollTopRef.current;
      const isScrollingDown = currentScrollTop > lastScrollTopRef.current;

      if (isScrollingUp && (isLoading || !isNearBottom())) {
        userHasScrolledRef.current = true;
      }

      if (isScrollingDown && isNearBottom()) {
        userHasScrolledRef.current = false;
      }

      lastScrollTopRef.current = currentScrollTop;
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [isLoading, isNearBottom]);

  useEffect(() => {
    if (!userHasScrolledRef.current) {
      scrollToBottom(isLoading);
    }
  }, [isLoading, messageCount, scrollToBottom]);

  useEffect(() => {
    if (!title) {
      return;
    }

    document.title = buildPageTitle(title);
  }, [title]);

  return {
    messagesContainerRef,
    isPageUnloadingRef,
    resetAutoScroll,
    scrollToBottom,
  };
}
