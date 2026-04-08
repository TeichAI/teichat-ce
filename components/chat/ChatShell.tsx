"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar, MobileMenuButton } from "@/components/chat/Sidebar";
import { useAppConfig } from "@/hooks/useAppConfig";

type ChatShellContextValue = {
  refreshSidebar: () => void;
};

const ChatShellContext = createContext<ChatShellContextValue | null>(null);

function getCurrentChatId(pathname: string | null) {
  if (!pathname || pathname === "/chat" || pathname === "/chat/new") {
    return undefined;
  }

  if (!pathname.startsWith("/chat/")) {
    return undefined;
  }

  const chatId = pathname.slice("/chat/".length).split("/")[0];
  return chatId || undefined;
}

export function useChatShell() {
  const context = useContext(ChatShellContext);

  if (!context) {
    throw new Error("useChatShell must be used within ChatShell");
  }

  return context;
}

export function ChatShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const { config } = useAppConfig();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const sidebarRefreshRef = useRef<(() => void) | null>(null);

  const guestAccessDisabled =
    status === "unauthenticated" &&
    config !== null &&
    config.auth?.guestMode === false;

  useEffect(() => {
    if (status === "loading" || !config) {
      return;
    }
    if (status === "unauthenticated" && config.auth?.guestMode === false) {
      router.replace("/login");
    }
  }, [config, router, status]);

  const handleChatSelect = useCallback((chatId: string) => {
    router.push(`/chat/${chatId}`);
    setIsMobileSidebarOpen(false);
  }, [router]);

  const handleNewChat = useCallback(() => {
    if (pathname === "/chat") {
      router.push("/chat/new");
    } else {
      router.push("/chat");
    }
    setIsMobileSidebarOpen(false);
  }, [pathname, router]);

  const registerSidebarRefresh = useCallback((refreshFn: () => void) => {
    sidebarRefreshRef.current = refreshFn;
  }, []);

  const refreshSidebar = useCallback(() => {
    sidebarRefreshRef.current?.();
  }, []);

  const value = useMemo<ChatShellContextValue>(() => ({
    refreshSidebar,
  }), [refreshSidebar]);

  if (guestAccessDisabled) {
    return null;
  }

  return (
    <ChatShellContext.Provider value={value}>
      <div className="flex h-screen bg-background">
        <Sidebar
          currentChatId={getCurrentChatId(pathname)}
          onChatSelect={handleChatSelect}
          onNewChat={handleNewChat}
          onRefreshRegister={registerSidebarRefresh}
          isMobileOpen={isMobileSidebarOpen}
          onMobileClose={() => setIsMobileSidebarOpen(false)}
          isAuthenticated={status === "authenticated"}
          isSuperUser={session?.user?.role === "SUPER_USER"}
          sessionStatus={status}
        />
        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-border bg-background/95 backdrop-blur-sm safe-area-top">
            <MobileMenuButton onClick={() => setIsMobileSidebarOpen(true)} />
            <span className="text-sm font-medium text-foreground">Teichat CE</span>
          </div>
          {children}
        </div>
      </div>
    </ChatShellContext.Provider>
  );
}
