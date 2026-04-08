"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { signOutAndRedirect } from "@/lib/auth-client";
import { buildLoginUrl, buildRegisterUrl } from "@/lib/auth-routing";
import { cn } from "@/lib/utils";
import { SettingsModal } from "./SettingsModal";
import { useAppConfig } from "@/hooks/useAppConfig";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  MessageSquarePlus,
  Search,
  LogOut,
  Trash2,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Settings,
  Menu,
  X,
  MoreHorizontal,
  Pencil,
  Check,
  Loader2,
  Share2,
  Copy,
  EyeOff,
  Shield,
} from "lucide-react";

interface Chat {
  id: string;
  title: string;
  updatedAt: string;
  sharedAt?: string | null;
}

interface SidebarProps {
  currentChatId?: string;
  onChatSelect: (chatId: string) => void;
  onNewChat: () => void;
  onRefreshRegister?: (refreshFn: () => void) => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  isAuthenticated?: boolean;
  isSuperUser?: boolean;
  /** From `useSession().status` — avoids showing guest UI while session is still resolving. */
  sessionStatus: "loading" | "authenticated" | "unauthenticated";
}

type GroupedChats = {
  today: Chat[];
  yesterday: Chat[];
  lastWeek: Chat[];
  lastMonth: Chat[];
  older: Chat[];
};

type FlyoutState = {
  chatId: string;
  x: number;
  y: number;
};

const MENU_WIDTH = 192;
const MENU_HEIGHT = 188;
const EDITOR_WIDTH = 320;
const EDITOR_HEIGHT = 164;

function sortChatsByUpdatedAt(chats: Chat[]) {
  return [...chats].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

function clampFlyoutPosition(x: number, y: number, width: number, height: number) {
  const padding = 12;

  return {
    x: Math.min(Math.max(padding, x), window.innerWidth - width - padding),
    y: Math.min(Math.max(padding, y), window.innerHeight - height - padding),
  };
}

function getFlyoutPosition(rect: DOMRect, width: number, height: number) {
  return clampFlyoutPosition(
    rect.right + 12,
    rect.top + rect.height / 2 - height / 2,
    width,
    height
  );
}

/** Mirrors the authenticated sidebar layout while session/config resolve. */
function SidebarBootstrapSkeleton() {
  const rowWidths = ["92%", "78%", "85%", "70%", "88%"];
  return (
    <>
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div className="px-4 pb-2 shrink-0">
          <div className="h-10 w-full rounded-lg border border-sidebar-border/70 bg-sidebar-light/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] animate-pulse [animation-duration:1.75s]" />
        </div>
        <div className="px-3 py-2 mb-0.5">
          <div className="h-2 w-12 rounded-[3px] bg-muted-foreground/14 animate-pulse [animation-duration:1.75s]" />
        </div>
        <div className="flex-1 overflow-hidden py-1.5 min-h-0 space-y-0.5">
          {rowWidths.map((w, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 px-3 py-2.5 mx-2 rounded-lg border-l-2 border-transparent bg-white/[0.02]"
              style={{ opacity: 0.92 - i * 0.055 }}
            >
              <div className="w-4 h-4 rounded-sm bg-muted-foreground/12 shrink-0" />
              <div
                className={cn(
                  "h-3.5 rounded-md bg-muted-foreground/16 min-w-0 animate-pulse [animation-duration:1.75s]"
                )}
                style={{
                  width: w,
                  maxWidth: "100%",
                  animationDelay: `${i * 100}ms`,
                }}
              />
            </div>
          ))}
        </div>
      </div>
      <div
        className="px-4 border-t border-sidebar-border shrink-0"
        style={{ paddingTop: 16, paddingBottom: 24 }}
      >
        <div className="flex items-center gap-2">
          <div className="h-10 flex-1 rounded-lg border border-sidebar-border/60 bg-sidebar-light/28 animate-pulse [animation-duration:1.75s]" />
          <div className="h-10 w-10 rounded-lg border border-sidebar-border/60 bg-sidebar-light/28 animate-pulse [animation-duration:1.75s] [animation-delay:110ms]" />
        </div>
        <div className="mt-3 flex justify-center items-center gap-2 px-2">
          <div className="h-2 w-10 rounded-full bg-muted-foreground/11 animate-pulse [animation-duration:1.75s]" />
          <span className="text-[10px] text-muted-foreground/25">·</span>
          <div className="h-2 w-9 rounded-full bg-muted-foreground/11 animate-pulse [animation-duration:1.75s] [animation-delay:90ms]" />
        </div>
      </div>
    </>
  );
}

function groupChatsByDate(chats: Chat[]): GroupedChats {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastMonth = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

  const groups: GroupedChats = {
    today: [],
    yesterday: [],
    lastWeek: [],
    lastMonth: [],
    older: [],
  };

  chats.forEach((chat) => {
    const chatDate = new Date(chat.updatedAt);
    if (chatDate >= today) {
      groups.today.push(chat);
    } else if (chatDate >= yesterday) {
      groups.yesterday.push(chat);
    } else if (chatDate >= lastWeek) {
      groups.lastWeek.push(chat);
    } else if (chatDate >= lastMonth) {
      groups.lastMonth.push(chat);
    } else {
      groups.older.push(chat);
    }
  });

  return groups;
}

function ChatRow({
  chat,
  currentChatId,
  onChatSelect,
  isMenuOpen,
  onToggleMenu,
}: {
  chat: Chat;
  currentChatId?: string;
  onChatSelect: (chatId: string) => void;
  isMenuOpen: boolean;
  onToggleMenu: (chat: Chat, button: HTMLButtonElement) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 px-3 py-2.5 mx-2 rounded-lg cursor-pointer group transition-all duration-200",
        "hover:bg-sidebar-hover",
        currentChatId === chat.id
          ? "bg-sidebar-hover border-l-2 border-primary"
          : "border-l-2 border-transparent"
      )}
      onClick={() => onChatSelect(chat.id)}
    >
      <MessageSquare className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate text-foreground/80">
          {chat.title}
        </div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleMenu(chat, e.currentTarget);
        }}
        data-chat-menu-trigger
        className={cn(
          "rounded-md p-1.5 text-muted-foreground/50 hover:text-foreground hover:bg-sidebar-hover transition-all duration-200 focus-visible:opacity-100",
          isMenuOpen ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100"
        )}
        aria-label={`Open actions for ${chat.title}`}
        aria-expanded={isMenuOpen}
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// Moved outside Sidebar to prevent recreation on every render
function ChatGroup({
  title,
  chats,
  currentChatId,
  onChatSelect,
  menuOpenChatId,
  onToggleMenu,
}: {
  title: string;
  chats: Chat[];
  currentChatId?: string;
  onChatSelect: (chatId: string) => void;
  menuOpenChatId: string | null;
  onToggleMenu: (chat: Chat, button: HTMLButtonElement) => void;
}) {
  if (chats.length === 0) return null;
  return (
    <div className="mb-4 animate-fade-in">
      <div className="px-3 py-2 text-xs font-medium text-muted-foreground/60 uppercase tracking-wider">
        {title}
      </div>
      {chats.map((chat, index) => (
        <div
          key={chat.id}
          style={{ animationDelay: `${index * 0.05}s` }}
        >
          <ChatRow
            chat={chat}
            currentChatId={currentChatId}
            onChatSelect={onChatSelect}
            isMenuOpen={menuOpenChatId === chat.id}
            onToggleMenu={onToggleMenu}
          />
        </div>
      ))}
    </div>
  );
}

export function Sidebar({
  currentChatId,
  onChatSelect,
  onNewChat,
  onRefreshRegister,
  isMobileOpen,
  onMobileClose,
  isAuthenticated = false,
  isSuperUser = false,
  sessionStatus,
}: SidebarProps) {
  const handleSignOut = useCallback(async () => {
    await signOutAndRedirect();
  }, []);
  const [chats, setChats] = useState<Chat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [menuState, setMenuState] = useState<FlyoutState | null>(null);
  const [editState, setEditState] = useState<FlyoutState | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [shareActionChatId, setShareActionChatId] = useState<string | null>(null);
  // Pagination state
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  // Ref for scroll container and sentinel element
  const chatListRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const menuFlyoutRef = useRef<HTMLDivElement>(null);
  const editFlyoutRef = useRef<HTMLDivElement>(null);
  const { config, error: configError } = useAppConfig();
  const isBootstrapPending =
    sessionStatus === "loading" ||
    (sessionStatus === "unauthenticated" && config === null && configError === null);

  // Handle chat selection with mobile close
  const handleChatSelect = (chatId: string) => {
    setMenuState(null);
    setEditState(null);
    setEditingTitle("");
    onChatSelect(chatId);
    onMobileClose?.();
  };

  // Handle new chat with mobile close
  const handleNewChat = () => {
    setMenuState(null);
    setEditState(null);
    setEditingTitle("");
    onNewChat();
    onMobileClose?.();
  };

  const loadChats = async (cursor?: string | null, append: boolean = false) => {
    try {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      const url = new URL("/api/chats", window.location.origin);
      if (cursor) {
        url.searchParams.set("cursor", cursor);
      }
      url.searchParams.set("limit", "20");

      const response = await fetch(url.toString(), {
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        if (append) {
          setChats((prev) => sortChatsByUpdatedAt([...prev, ...data.chats]));
        } else {
          setChats(sortChatsByUpdatedAt(data.chats));
        }
        setNextCursor(data.nextCursor);
        setHasMore(data.hasMore);
      }
    } catch (error) {
      console.error("Failed to load chats:", error);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setChats([]);
      setIsLoading(false);
      setHasMore(false);
      setNextCursor(null);
      return;
    }
    loadChats();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    const handleDocumentMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;

      if (editFlyoutRef.current && !editFlyoutRef.current.contains(target)) {
        setEditState(null);
        setEditingTitle("");
      }

      if (
        !target?.closest("[data-chat-menu-trigger]") &&
        menuFlyoutRef.current &&
        !menuFlyoutRef.current.contains(target)
      ) {
        setMenuState(null);
      }
    };

    document.addEventListener("mousedown", handleDocumentMouseDown);
    return () => document.removeEventListener("mousedown", handleDocumentMouseDown);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    const handleViewportChange = () => {
      setMenuState(null);
      setEditState(null);
      setEditingTitle("");
    };

    const chatList = chatListRef.current;
    window.addEventListener("resize", handleViewportChange);
    chatList?.addEventListener("scroll", handleViewportChange, { passive: true });

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      chatList?.removeEventListener("scroll", handleViewportChange);
    };
  }, [isAuthenticated]);

  // Load more chats when scrolling near bottom
  const loadMoreChats = useCallback(() => {
    if (!isLoadingMore && hasMore && nextCursor) {
      loadChats(nextCursor, true);
    }
  }, [isLoadingMore, hasMore, nextCursor]);

  // Set up IntersectionObserver for infinite scroll
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // When sentinel becomes visible, load more chats
        if (entries[0].isIntersecting && hasMore && !isLoadingMore) {
          loadMoreChats();
        }
      },
      {
        root: chatListRef.current,
        rootMargin: "200px", // Start loading 200px before reaching the sentinel
        threshold: 0.1,
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [hasMore, isAuthenticated, isLoadingMore, loadMoreChats]);

  // Register the refresh function with the parent component
  useEffect(() => {
    if (isAuthenticated && onRefreshRegister) {
      onRefreshRegister(loadChats);
    }
  }, [isAuthenticated, onRefreshRegister]);

  const handleDeleteChat = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuState(null);
    if (!confirm("Are you sure you want to delete this chat?")) return;

    try {
      const response = await fetch(`/api/chats/${chatId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setChats((prev) => prev.filter((chat) => chat.id !== chatId));
        if (editState?.chatId === chatId) {
          setEditState(null);
          setEditingTitle("");
        }
        if (currentChatId === chatId) {
          onNewChat();
        }
      } else {
        toast.error("Failed to delete chat");
      }
    } catch (error) {
      console.error("Failed to delete chat:", error);
      toast.error("Failed to delete chat");
    }
  };

  const handleToggleMenu = (chat: Chat, button: HTMLButtonElement) => {
    const rect = button.getBoundingClientRect();
    const nextPosition = getFlyoutPosition(rect, MENU_WIDTH, MENU_HEIGHT);

    setEditState(null);
    setEditingTitle("");
    setMenuState((prev) =>
      prev?.chatId === chat.id
        ? null
        : {
            chatId: chat.id,
            ...nextPosition,
          }
    );
  };

  const handleStartEdit = (chat: Chat) => {
    const sourcePosition = menuState
      ? clampFlyoutPosition(menuState.x, menuState.y, EDITOR_WIDTH, EDITOR_HEIGHT)
      : clampFlyoutPosition(24, 24, EDITOR_WIDTH, EDITOR_HEIGHT);

    setEditState({
      chatId: chat.id,
      ...sourcePosition,
    });
    setEditingTitle(chat.title);
    setMenuState(null);
  };

  const handleCancelEdit = () => {
    if (isSavingTitle) return;
    setEditState(null);
    setEditingTitle("");
  };

  const handleSaveEdit = async (chatId: string) => {
    const trimmedTitle = editingTitle.trim();
    if (!trimmedTitle) {
      toast.error("Chat title cannot be empty");
      return;
    }

    const existingChat = chats.find((chat) => chat.id === chatId);
    if (!existingChat) {
      setEditState(null);
      setEditingTitle("");
      return;
    }

    if (existingChat.title === trimmedTitle) {
      setEditState(null);
      setEditingTitle("");
      return;
    }

    try {
      setIsSavingTitle(true);
      const response = await fetch(`/api/chats/${chatId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: trimmedTitle }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to update chat title");
      }

      const data = await response.json();
      const updatedChat = data.chat as Chat;
      setChats((prev) =>
        sortChatsByUpdatedAt(
          prev.map((chat) => (chat.id === chatId ? { ...chat, ...updatedChat } : chat))
        )
      );
      setEditState(null);
      setEditingTitle("");
      toast.success("Chat title updated");
    } catch (error) {
      console.error("Failed to update chat title:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update chat title");
    } finally {
      setIsSavingTitle(false);
    }
  };

  const getShareUrl = (chatId: string) => `${window.location.origin}/share/${chatId}`;

  const updateChatInState = (updatedChat: Chat) => {
    setChats((prev) =>
      sortChatsByUpdatedAt(
        prev.map((chat) => (chat.id === updatedChat.id ? { ...chat, ...updatedChat } : chat))
      )
    );
  };

  const handleShareChat = async (chat: Chat) => {
    try {
      setShareActionChatId(chat.id);
      const response = await fetch(`/api/chats/${chat.id}/share`, {
        method: "POST",
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to share chat");
      }

      const data = await response.json();
      updateChatInState(data.chat as Chat);
      toast.success("Chat shared");
    } catch (error) {
      console.error("Failed to share chat:", error);
      toast.error(error instanceof Error ? error.message : "Failed to share chat");
    } finally {
      setShareActionChatId(null);
      setMenuState(null);
    }
  };

  const handleUnshareChat = async (chat: Chat) => {
    try {
      setShareActionChatId(chat.id);
      const response = await fetch(`/api/chats/${chat.id}/share`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Failed to unshare chat");
      }

      const data = await response.json();
      updateChatInState(data.chat as Chat);
      toast.success("Chat unshared");
    } catch (error) {
      console.error("Failed to unshare chat:", error);
      toast.error(error instanceof Error ? error.message : "Failed to unshare chat");
    } finally {
      setShareActionChatId(null);
      setMenuState(null);
    }
  };

  const handleCopyShareUrl = async (chat: Chat) => {
    try {
      await navigator.clipboard.writeText(getShareUrl(chat.id));
      toast.success("Share URL copied");
      setMenuState(null);
    } catch (error) {
      console.error("Failed to copy share URL:", error);
      toast.error("Failed to copy share URL");
    }
  };

  // Reset pagination when search query changes
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    if (searchQuery === "") {
      // If clearing search, reload from beginning
      setChats([]);
      setNextCursor(null);
      setHasMore(true);
      loadChats();
    }
  }, [isAuthenticated, searchQuery]);

  const filteredChats = chats.filter((chat) =>
    chat.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const groupedChats = groupChatsByDate(filteredChats);
  const menuChat = menuState ? chats.find((chat) => chat.id === menuState.chatId) : null;
  const editChat = editState ? chats.find((chat) => chat.id === editState.chatId) : null;

  // Collapsed sidebar - hidden on mobile
  if (isCollapsed) {
    return (
      <div className="hidden md:flex w-16 sidebar-gradient border-r border-sidebar-border flex-col h-screen">
        <div className="p-3 flex justify-center">
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors"
          >
            <ChevronRight className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>
        
        <div className="p-3 flex justify-center">
          <Button
            onClick={handleNewChat}
            size="icon"
            className="bg-primary/20 hover:bg-primary/30 text-primary border-0"
          >
            <MessageSquarePlus className="w-5 h-5" />
          </Button>
        </div>
        
        <div className="flex-1" />
        
        <div className="px-3 border-t border-sidebar-border flex flex-col items-center gap-2" style={{ paddingTop: '12px', paddingBottom: '20px' }}>
          {isBootstrapPending ? (
            <div className="flex flex-col items-center gap-2.5 w-full px-1" aria-busy aria-label="Loading">
              <div className="w-9 h-9 rounded-lg border border-sidebar-border/60 bg-sidebar-light/30 animate-pulse [animation-duration:1.8s]" />
              <div className="w-9 h-9 rounded-lg border border-sidebar-border/60 bg-sidebar-light/30 animate-pulse [animation-duration:1.8s] [animation-delay:100ms]" />
            </div>
          ) : isAuthenticated ? (
            <>
              {isSuperUser && (
                <Link
                  href="/admin"
                  className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors text-muted-foreground"
                  title="Admin"
                >
                  <Shield className="w-5 h-5" />
                </Link>
              )}
              <button 
                onClick={() => setIsSettingsOpen(true)}
                className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors text-muted-foreground"
              >
                <Settings className="w-5 h-5" />
              </button>
              <button
                onClick={() => {
                  void handleSignOut();
                }}
                className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors text-muted-foreground"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </>
          ) : (
            <Link href={buildLoginUrl("/chat")} className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors text-muted-foreground">
              <LogOut className="w-5 h-5" />
            </Link>
          )}
        </div>
        {isAuthenticated && (
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        )}
      </div>
    );
  }

  const sidebarContent = (
    <>
      {/* Header */}
      <div className="p-4 border-b border-sidebar-border flex items-center justify-between">
        {/* Close button for mobile */}
        <button
          onClick={onMobileClose}
          className="md:hidden p-1.5 rounded-lg hover:bg-sidebar-hover transition-colors"
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
        <div className="hidden md:block" />
        <button
          onClick={() => setIsCollapsed(true)}
          className="hidden md:block p-1.5 rounded-lg hover:bg-sidebar-hover transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="p-4">
        <Button 
          onClick={handleNewChat} 
          className="w-full bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 hover:border-primary/50 transition-all duration-200"
        >
          <MessageSquarePlus className="w-4 h-4 mr-2" />
          New Chat
        </Button>
      </div>

      {isBootstrapPending ? (
        <SidebarBootstrapSkeleton />
      ) : isAuthenticated ? (
        <>
          {/* Search */}
          <div className="px-4 pb-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/40" />
              <input
                type="search"
                name="thread-search"
                placeholder="Search threads..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full pl-9 pr-3 py-2 bg-sidebar-light/50 border border-sidebar-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
          </div>

          {/* Chat List */}
          <div ref={chatListRef} className="flex-1 overflow-y-auto py-2">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="text-center text-muted-foreground/50 py-8 px-4">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">
                  {searchQuery ? "No matching chats" : "No chats yet"}
                </p>
              </div>
            ) : (
              <>
                <ChatGroup title="Today" chats={groupedChats.today} currentChatId={currentChatId} onChatSelect={handleChatSelect} menuOpenChatId={menuState?.chatId ?? null} onToggleMenu={handleToggleMenu} />
                <ChatGroup title="Yesterday" chats={groupedChats.yesterday} currentChatId={currentChatId} onChatSelect={handleChatSelect} menuOpenChatId={menuState?.chatId ?? null} onToggleMenu={handleToggleMenu} />
                <ChatGroup title="Last 7 Days" chats={groupedChats.lastWeek} currentChatId={currentChatId} onChatSelect={handleChatSelect} menuOpenChatId={menuState?.chatId ?? null} onToggleMenu={handleToggleMenu} />
                <ChatGroup title="Last 30 Days" chats={groupedChats.lastMonth} currentChatId={currentChatId} onChatSelect={handleChatSelect} menuOpenChatId={menuState?.chatId ?? null} onToggleMenu={handleToggleMenu} />
                <ChatGroup title="Older" chats={groupedChats.older} currentChatId={currentChatId} onChatSelect={handleChatSelect} menuOpenChatId={menuState?.chatId ?? null} onToggleMenu={handleToggleMenu} />

                {isLoadingMore && (
                  <div className="flex items-center justify-center py-4">
                    <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                  </div>
                )}

                <div ref={sentinelRef} className="h-4" />
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 border-t border-sidebar-border" style={{ paddingTop: "16px", paddingBottom: "24px" }}>
            <div className="flex items-center gap-2">
              {isSuperUser && (
                <Link href="/admin" className="flex-1">
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-muted-foreground hover:text-foreground hover:bg-sidebar-hover"
                  >
                    <Shield className="w-4 h-4 mr-2" />
                    Admin
                  </Button>
                </Link>
              )}
              <Button
                onClick={() => {
                  void handleSignOut();
                }}
                variant="ghost"
                className="flex-1 justify-start text-muted-foreground hover:text-foreground hover:bg-sidebar-hover"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </Button>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="p-2 rounded-lg hover:bg-sidebar-hover transition-colors text-muted-foreground hover:text-foreground"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-2 flex flex-col items-center px-3 text-[11px] text-muted-foreground/40 gap-1">
              <div>
                <Link href="/legal/privacy" className="hover:text-muted-foreground transition-colors">Privacy</Link>
                <span className="mx-2">·</span>
                <Link href="/legal/terms" className="hover:text-muted-foreground transition-colors">Terms</Link>
              </div>
              <div className="mt-0.5"><a href="https://github.com/teichai/teichat-ce" target="_blank" rel="noopener noreferrer">Teichat CE 0.1.0</a></div>
            </div>
          </div>

          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        </>
      ) : (
        <>
          <div className="flex-1 px-4 pb-6">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-sm font-medium text-foreground">Guest mode</div>
              <p className="mt-2 text-sm text-muted-foreground">
                Chats stay only in this tab. Login to save history, use search, and upload files.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <Link href={buildLoginUrl("/chat")}>
                  <Button className="w-full">Login</Button>
                </Link>
                {config?.auth?.registration !== false && (
                  <Link href={buildRegisterUrl("/chat")}>
                    <Button variant="outline" className="w-full">
                      Register
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="px-4 border-t border-sidebar-border" style={{ paddingTop: "16px", paddingBottom: "24px" }}>
            <div className="mt-2 flex items-center gap-1.5 px-3 text-[11px] text-muted-foreground/40">
              <Link href="/legal/privacy" className="hover:text-muted-foreground transition-colors">Privacy</Link>
              <span>·</span>
              <Link href="/legal/terms" className="hover:text-muted-foreground transition-colors">Terms</Link>
            </div>
          </div>
        </>
      )}

      {menuState && menuChat && (
        <div
          ref={menuFlyoutRef}
          className="fixed z-[70] w-48 rounded-xl border border-border bg-popover p-1.5 shadow-2xl"
          style={{ left: menuState.x, top: menuState.y }}
        >
          <button
            onClick={() => handleStartEdit(menuChat)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-sidebar-hover transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit title
          </button>
          {menuChat.sharedAt ? (
            <>
              <button
                onClick={() => handleCopyShareUrl(menuChat)}
                disabled={shareActionChatId === menuChat.id}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-sidebar-hover transition-colors disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy share URL
              </button>
              <button
                onClick={() => handleUnshareChat(menuChat)}
                disabled={shareActionChatId === menuChat.id}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-sidebar-hover transition-colors disabled:opacity-50"
              >
                {shareActionChatId === menuChat.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                Unshare
              </button>
            </>
          ) : (
            <button
              onClick={() => handleShareChat(menuChat)}
              disabled={shareActionChatId === menuChat.id}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-sidebar-hover transition-colors disabled:opacity-50"
            >
              {shareActionChatId === menuChat.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              Share
            </button>
          )}
          <button
            onClick={(e) => handleDeleteChat(menuChat.id, e)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-destructive hover:bg-destructive/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      )}

      {editState && editChat && (
        <div
          ref={editFlyoutRef}
          className="fixed z-[70] w-80 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-popover p-4 shadow-2xl"
          style={{ left: editState.x, top: editState.y }}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveEdit(editChat.id);
            }}
          >
            <div className="space-y-1">
              <div className="text-sm font-medium text-popover-foreground">Edit title</div>
              <div className="text-xs text-muted-foreground">Rename it to something snazzy.</div>
            </div>
            <input
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  handleCancelEdit();
                }
              }}
              maxLength={120}
              autoFocus
              className="h-10 w-full rounded-lg border border-input-border bg-input px-3 text-sm text-foreground focus:outline-none focus:border-primary/60"
              aria-label="Chat title"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSavingTitle}
                className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-hover transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingTitle}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover transition-colors disabled:opacity-50"
              >
                {isSavingTitle ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm"
          onClick={onMobileClose}
        />
      )}
      
      {/* Sidebar - Desktop: always visible, Mobile: slide-in drawer */}
      <div className={cn(
        "sidebar-gradient border-r border-sidebar-border flex flex-col h-screen",
        // Desktop styles
        "hidden md:flex md:relative md:w-72",
        // Mobile styles - fixed overlay
        isMobileOpen && "fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-[320px] md:hidden shadow-2xl animate-slide-in-left"
      )}>
        {sidebarContent}
      </div>
    </>
  );
}

// Mobile menu button component to export
export function MobileMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="md:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
      aria-label="Open menu"
    >
      <Menu className="w-5 h-5 text-foreground" />
    </button>
  );
}
