"use client";

import React from "react";
import { signIn } from "next-auth/react";
import { X, Loader2, User, Mail, Key, Settings2, Check, Calendar, Activity, Image as ImageIcon, Trash2, ExternalLink, ChevronLeft, ChevronRight, Link2, Unlink, FileText, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAndRedirect } from "@/lib/auth-client";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useModels } from "@/hooks/useModels";
import { useChatPreferences } from "@/hooks/useChatPreferences";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface UserData {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  updatedAt: string;
  hasPassword: boolean;
  linkedAccounts: string[];
}

interface UsageData {
  total: number;
  limit: number;
  remaining: number;
  modelUsage: Record<string, number>;
  resetDate: string | null;
}

interface Upload {
  id: string;
  key: string;
  kind: "image" | "text";
  filename?: string | null;
  mimeType?: string | null;
  size?: number | null;
  createdAt: string;
}

type PasswordModalPurpose = "setup" | "unlink" | "change";

const tabs = [
  { id: "account" as const, label: "Account", icon: User },
  { id: "general" as const, label: "General", icon: Settings2 },
  { id: "usage" as const, label: "Usage", icon: Activity },
  { id: "uploads" as const, label: "Uploads", icon: ImageIcon },
];

type TabId = (typeof tabs)[number]["id"];

function getErrorMessage(error: unknown, fallback: string) {
  if (
    error &&
    typeof error === "object" &&
    "errors" in error &&
    Array.isArray((error as { errors?: Array<{ longMessage?: string; message?: string }> }).errors)
  ) {
    const firstError = (error as { errors: Array<{ longMessage?: string; message?: string }> }).errors[0];
    if (firstError?.longMessage) {
      return firstError.longMessage;
    }
    if (firstError?.message) {
      return firstError.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { config } = useAppConfig();
  const [activeTab, setActiveTab] = React.useState<TabId>("account");
  const [userData, setUserData] = React.useState<UserData | null>(null);
  const [usageData, setUsageData] = React.useState<UsageData | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [isLinkingHuggingFace, setIsLinkingHuggingFace] = React.useState(false);
  const [isUnlinking, setIsUnlinking] = React.useState(false);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [isSavingPassword, setIsSavingPassword] = React.useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = React.useState(false);
  const [passwordModalPurpose, setPasswordModalPurpose] = React.useState<PasswordModalPurpose>("setup");
  const [isDeletingAccount, setIsDeletingAccount] = React.useState(false);
  const [isDeleteAccountConfirmOpen, setIsDeleteAccountConfirmOpen] = React.useState(false);

  // Uploads state
  const [uploads, setUploads] = React.useState<Upload[]>([]);
  const [selectedUploads, setSelectedUploads] = React.useState<Set<string>>(new Set());
  const [isLoadingUploads, setIsLoadingUploads] = React.useState(false);
  const [isDeletingUploads, setIsDeletingUploads] = React.useState(false);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [cursorHistory, setCursorHistory] = React.useState<(string | null)[]>([]);
  const uploadsFetched = React.useRef(false);
  const { availableModels } = useModels("");
  const {
    nerdStatsEnabled,
    showLegacyModels,
    setNerdStatsEnabled,
    setShowLegacyModels,
  } = useChatPreferences();
  const huggingFaceEnabled = config?.huggingfaceAuth === true;
  const uploadsEnabled = config?.features?.uploads === true;
  const visibleTabs = React.useMemo(
    () => tabs.filter((tab) => tab.id !== "uploads" || uploadsEnabled),
    [uploadsEnabled]
  );
  const huggingFaceAccountLinked = userData?.linkedAccounts.includes("huggingface") ?? false;
  const canUnlinkHuggingFace = Boolean(
    huggingFaceAccountLinked && (
      userData?.hasPassword ||
      (userData?.linkedAccounts.length ?? 0) > 1
    )
  );

  const resetPasswordForm = React.useCallback(() => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordModalPurpose("setup");
  }, []);

  const closePasswordModal = React.useCallback(() => {
    if (isSavingPassword) {
      return;
    }

    setIsPasswordModalOpen(false);
    resetPasswordForm();
  }, [isSavingPassword, resetPasswordForm]);

  const openPasswordModal = React.useCallback((purpose: PasswordModalPurpose) => {
    setPasswordModalPurpose(purpose);
    setIsPasswordModalOpen(true);
  }, []);

  const fetchUserData = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch user data");
      }
      const data = await response.json();
      setUserData(data.user);
      setUsageData(data.usage);
    } catch (err) {
      console.error("Failed to fetch user data:", err);
      setError("Failed to load user information");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchUploads = React.useCallback(async (cursor?: string | null) => {
    setIsLoadingUploads(true);
    try {
      const params = new URLSearchParams();
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`/api/uploads?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Failed to fetch uploads");
      const data = await response.json();
      setUploads(data.uploads);
      setNextCursor(data.nextCursor);
      setSelectedUploads(new Set());
    } catch (err) {
      console.error("Failed to fetch uploads:", err);
    } finally {
      setIsLoadingUploads(false);
    }
  }, []);

  React.useEffect(() => {
    if (isOpen) {
      fetchUserData();
      uploadsFetched.current = false;
      setCursorHistory([]);
      setNextCursor(null);
    } else {
      setActiveTab("account");
      setIsPasswordModalOpen(false);
      resetPasswordForm();
      setIsDeleteAccountConfirmOpen(false);
    }
  }, [isOpen, fetchUserData, resetPasswordForm]);

  React.useEffect(() => {
    if (activeTab === "uploads" && !uploadsEnabled) {
      setActiveTab("account");
    }
  }, [activeTab, uploadsEnabled]);

  React.useEffect(() => {
    if (activeTab === "uploads" && uploadsEnabled && !uploadsFetched.current) {
      uploadsFetched.current = true;
      fetchUploads();
    }
  }, [activeTab, fetchUploads, uploadsEnabled]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatSize = (size?: number | null) => {
    if (!size || size < 0) return "Unknown";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatNumber = (value: number) => value.toLocaleString();

  const getModelDisplayName = (modelId: string) => {
    const modelInfo = availableModels.find((model) => model.model.id === modelId);
    return modelInfo?.model.display_name || modelId;
  };

  const toggleSelectUpload = (id: string) => {
    setSelectedUploads((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedUploads.size === uploads.length) {
      setSelectedUploads(new Set());
    } else {
      setSelectedUploads(new Set(uploads.map((u) => u.id)));
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedUploads.size === 0) return;
    if (!window.confirm(`Delete ${selectedUploads.size} upload(s)? This cannot be undone.`)) return;
    setIsDeletingUploads(true);
    try {
      const res = await fetch("/api/uploads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedUploads) }),
      });
      if (!res.ok) throw new Error("Delete failed");
      setUploads((prev) => prev.filter((u) => !selectedUploads.has(u.id)));
      setSelectedUploads(new Set());
    } catch (err) {
      console.error("Failed to delete uploads:", err);
    } finally {
      setIsDeletingUploads(false);
    }
  };

  const handleDeleteAll = async () => {
    if (uploads.length === 0) return;
    if (!window.confirm(`Delete all uploads? This cannot be undone.`)) return;
    setIsDeletingUploads(true);
    try {
      const res = await fetch("/api/uploads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) throw new Error("Delete failed");
      setUploads([]);
      setSelectedUploads(new Set());
      setNextCursor(null);
      setCursorHistory([]);
    } catch (err) {
      console.error("Failed to delete all uploads:", err);
    } finally {
      setIsDeletingUploads(false);
    }
  };

  const handleNextPage = () => {
    if (!nextCursor) return;
    setCursorHistory((prev) => [...prev, nextCursor]);
    fetchUploads(nextCursor);
  };

  const handlePrevPage = () => {
    if (cursorHistory.length === 0) return;
    const newHistory = cursorHistory.slice(0, -1);
    setCursorHistory(newHistory);
    const prevCursor = newHistory.length > 0 ? newHistory[newHistory.length - 1] : undefined;
    fetchUploads(prevCursor);
  };

  const handleDeleteSingle = async (id: string) => {
    if (!window.confirm("Delete this upload? This cannot be undone.")) return;
    setIsDeletingUploads(true);
    try {
      const res = await fetch("/api/uploads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [id] }),
      });
      if (!res.ok) throw new Error("Delete failed");
      setUploads((prev) => prev.filter((u) => u.id !== id));
      setSelectedUploads((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (err) {
      console.error("Failed to delete upload:", err);
    } finally {
      setIsDeletingUploads(false);
    }
  };

  const handleLinkHuggingFace = async () => {
    if (!huggingFaceEnabled) {
      return;
    }

    setIsLinkingHuggingFace(true);
    try {
      await signIn("huggingface", {
        redirectTo: window.location.href,
      });
    } catch (err) {
      console.error("Failed to link HF:", err);
      toast.error(getErrorMessage(err, "Failed to link Hugging Face account"));
      setIsLinkingHuggingFace(false);
    }
  };

  const unlinkHuggingFaceAccount = React.useCallback(async (successMessage?: string) => {
    if (!huggingFaceAccountLinked) return;

    setIsUnlinking(true);
    try {
      const response = await fetch("/api/auth/providers/huggingface", {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.error || "Failed to unlink Hugging Face account");
      }

      await fetchUserData();
      toast.success(successMessage || "Hugging Face account unlinked");
    } catch (err) {
      console.error("Failed to unlink HF:", err);
      toast.error(getErrorMessage(err, "Failed to unlink Hugging Face account"));
    } finally {
      setIsUnlinking(false);
    }
  }, [fetchUserData, huggingFaceAccountLinked]);

  const handleUnlinkHuggingFace = async () => {
    if (!huggingFaceAccountLinked) return;

    if (!canUnlinkHuggingFace) {
      openPasswordModal("unlink");
      return;
    }

    await unlinkHuggingFaceAccount();
  };

  const handleCreatePassword = async () => {
    if (isSavingPassword) return;

    const trimmedPassword = newPassword.trim();
    if (trimmedPassword.length < 8) {
      toast.error("Use at least 8 characters for your password");
      return;
    }

    if (trimmedPassword !== confirmPassword.trim()) {
      toast.error("Passwords do not match");
      return;
    }

    const trimmedCurrentPassword = currentPassword.trim();
    if (passwordModalPurpose === "change" && !trimmedCurrentPassword) {
      toast.error("Enter your current password");
      return;
    }

    setIsSavingPassword(true);
    try {
      const shouldUnlinkAfterSave = passwordModalPurpose === "unlink" && huggingFaceAccountLinked;
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: passwordModalPurpose === "change" ? trimmedCurrentPassword : undefined,
          newPassword: trimmedPassword,
        }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error ||
            (passwordModalPurpose === "change"
              ? "Failed to change password"
              : "Failed to add password")
        );
      }

      if (shouldUnlinkAfterSave) {
        await unlinkHuggingFaceAccount("Password added and Hugging Face unlinked");
      } else {
        toast.success(
          passwordModalPurpose === "change"
            ? "Password changed"
            : "Password added to your account"
        );
      }

      await fetchUserData();
      setIsPasswordModalOpen(false);
      resetPasswordForm();
    } catch (err) {
      console.error("Failed to create password:", err);
      toast.error(
        getErrorMessage(
          err,
          passwordModalPurpose === "change" ? "Failed to change password" : "Failed to add password"
        )
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(
      "Delete your account permanently? This will erase all chats, uploads, usage history, and account data."
    );

    if (!confirmed) return;

    setIsDeletingAccount(true);

    try {
      const response = await fetch("/api/auth/delete-account", {
        method: "DELETE",
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        toast.error(data?.error || "Failed to delete account");
        return;
      }

      toast.success("Account deleted");
      onClose();
      await signOutAndRedirect();
    } catch (err) {
      console.error("Failed to delete account:", err);
      toast.error("Failed to delete account");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-3xl max-h-[80vh] overflow-hidden flex flex-col bg-card border border-border/60 rounded-xl shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center">
              <Settings2 className="w-[18px] h-[18px] text-primary" />
            </div>
            <h2 className="text-lg font-semibold text-card-foreground">Settings</h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Main Content Area with Sidebar */}
        <div className="flex flex-1 min-h-0">
          {/* Sidebar Tabs */}
          <div className="w-48 border-r border-border/40 bg-secondary/20 flex flex-col p-3">
            <nav className="space-y-1">
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "w-full px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-150 text-left flex items-center gap-2.5 relative",
                      isActive
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                    )}
                  >
                    <Icon className={cn("w-4 h-4", isActive ? "text-primary" : "")} />
                    <span>{tab.label}</span>
                    {isActive && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto">
            <div className="p-6">
              {activeTab === "account" && (
                <div className="space-y-6 animate-fade-in">
                  {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-16">
                      <Loader2 className="w-6 h-6 animate-spin text-primary mb-3" />
                      <p className="text-sm text-muted-foreground">Loading...</p>
                    </div>
                  ) : error ? (
                    <div className="flex flex-col items-center justify-center py-16">
                      <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-3">
                        <X className="w-5 h-5 text-destructive" />
                      </div>
                      <p className="text-destructive text-sm font-medium mb-3">{error}</p>
                      <Button onClick={fetchUserData} variant="outline" size="sm">
                        Retry
                      </Button>
                    </div>
                  ) : (
                    <>
                      {/* Section Header */}
                      <div className="pb-4 border-b border-border/30">
                        <h3 className="text-base font-semibold text-card-foreground">Account Details</h3>
                        <p className="text-sm text-muted-foreground mt-0.5">Your personal information</p>
                      </div>

                      {/* Info Fields */}
                      <div className="space-y-4">
                        <div className="grid grid-cols-[120px_1fr] items-center gap-4 py-3 border-b border-border/20">
                          <label className="text-sm text-muted-foreground flex items-center gap-2">
                            <User className="w-3.5 h-3.5" />
                            Name
                          </label>
                          <span className="text-sm font-medium text-card-foreground">
                            {userData?.name || <span className="text-muted-foreground/60 italic">Not set</span>}
                          </span>
                        </div>

                        <div className="grid grid-cols-[120px_1fr] items-center gap-4 py-3 border-b border-border/20">
                          <label className="text-sm text-muted-foreground flex items-center gap-2">
                            <Mail className="w-3.5 h-3.5" />
                            Email
                          </label>
                          <span className="text-sm font-medium text-card-foreground">
                            {userData?.email || "—"}
                          </span>
                        </div>

                        <div className="grid grid-cols-[120px_1fr] items-center gap-4 py-3 border-b border-border/20">
                          <label className="text-sm text-muted-foreground flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5" />
                            Joined
                          </label>
                          <span className="text-sm font-medium text-card-foreground">
                            {userData?.createdAt ? formatDate(userData.createdAt) : "—"}
                          </span>
                        </div>

                        <div className="grid grid-cols-[120px_1fr] items-center gap-4 py-3">
                          <label className="text-sm text-muted-foreground flex items-center gap-2">
                            <Key className="w-3.5 h-3.5" />
                            User ID
                          </label>
                          <span className="text-xs font-mono text-muted-foreground bg-secondary/50 px-2 py-1 rounded w-fit">
                            {userData?.id || "—"}
                          </span>
                        </div>
                      </div>

                      {/* Linked Accounts Section */}
                      {huggingFaceEnabled ? (
                        <div className="pt-2">
                        <div className="pb-4 border-b border-border/30">
                          <h3 className="text-base font-semibold text-card-foreground">Linked Accounts</h3>
                          <p className="text-sm text-muted-foreground mt-0.5">Manage sign-in methods for this account</p>
                        </div>

                        <div className="mt-4 space-y-4">
                          <div className="flex items-center justify-between py-3 px-4 rounded-lg border border-border/40 bg-secondary/20">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-secondary/60 flex items-center justify-center">
                                <img
                                  src="/icons/huggingface-color.png"
                                  alt="Hugging Face"
                                  className="w-5 h-5 object-contain"
                                />
                              </div>
                              <div>
                                <p className="text-sm font-medium text-card-foreground">Hugging Face</p>
                                {huggingFaceAccountLinked ? (
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-xs text-muted-foreground">
                                      Connected
                                    </span>
                                    <div className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-500/15 border border-emerald-500/25 rounded-full">
                                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                                      <span className="text-[10px] font-medium text-emerald-400">Connected</span>
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground">Not connected</span>
                                )}
                              </div>
                            </div>

                            {huggingFaceAccountLinked ? (
                              (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={handleUnlinkHuggingFace}
                                  disabled={isUnlinking}
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                                >
                                  {isUnlinking ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <>
                                      <Unlink className="w-3.5 h-3.5 mr-1.5" />
                                      Unlink
                                    </>
                                  )}
                                </Button>
                              )
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleLinkHuggingFace}
                                disabled={!config?.huggingfaceAuth || isLinkingHuggingFace}
                              >
                                {isLinkingHuggingFace ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <>
                                    <Link2 className="w-3.5 h-3.5 mr-1.5" />
                                    Link
                                  </>
                                )}
                              </Button>
                            )}
                          </div>

                          {huggingFaceAccountLinked && !canUnlinkHuggingFace && (
                            <p className="px-1 text-xs text-amber-300">
                              Unlinking will first ask you to add a password so you do not lose access to this account.
                            </p>
                          )}
                        </div>
                        </div>
                      ) : null}

                      <div className="pt-2">
                        <div className="pb-4 border-b border-border/30">
                          <h3 className="text-base font-semibold text-card-foreground">Danger Zone</h3>
                          <p className="text-sm text-muted-foreground mt-0.5">Security-sensitive actions and permanent account removal</p>
                        </div>

                        <div className="mt-4 space-y-3">
                          <div className="rounded-lg border border-destructive/20 bg-destructive/[0.03] px-4 py-3">
                            <div className="flex items-center justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-card-foreground">Password sign-in</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {userData?.hasPassword
                                    ? "Change your password. Your current password is required first."
                                    : huggingFaceEnabled
                                      ? "Add a password so you can sign in without Hugging Face."
                                      : "Add a password so you can sign in to your account."}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                {userData?.hasPassword ? null : (
                                  <div className="px-1.5 py-0.5 rounded-full border border-amber-500/25 bg-amber-500/10 text-[10px] font-medium text-amber-300">
                                    Setup needed
                                  </div>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openPasswordModal(userData?.hasPassword ? "change" : "setup")}
                                  disabled={!userData}
                                >
                                  {userData?.hasPassword ? "Change password" : "Set password"}
                                </Button>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3">
                            {!isDeleteAccountConfirmOpen ? (
                              <div className="flex items-center justify-between gap-4">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-card-foreground">Delete account</p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    Permanently remove your chats, uploads, usage history, and account data.
                                  </p>
                                </div>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setIsDeleteAccountConfirmOpen(true)}
                                  className="shrink-0 border-destructive/30 text-destructive hover:text-destructive hover:bg-destructive/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                                  Delete account
                                </Button>
                              </div>
                            ) : (
                              <div className="rounded-lg border border-destructive/20 bg-background/40 p-4">
                                <p className="text-sm text-muted-foreground">
                                  Your current session will be used to confirm this deletion.
                                </p>
                                <div className="mt-4 flex items-center gap-3">
                                  <Button
                                    variant="destructive"
                                    onClick={handleDeleteAccount}
                                    disabled={isDeletingAccount}
                                  >
                                    {isDeletingAccount ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                                        Deleting Account...
                                      </>
                                    ) : (
                                      <>
                                        <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                                        Delete Account
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    onClick={() => {
                                      setIsDeleteAccountConfirmOpen(false);
                                    }}
                                    disabled={isDeletingAccount}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === "general" && (
                <div className="space-y-6 animate-fade-in">
                  <div className="pb-4 border-b border-border/30">
                    <h3 className="text-base font-semibold text-card-foreground">Interface</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">Control extra UI details shown in chat</p>
                  </div>

                  <div className="rounded-xl border border-border/40 bg-secondary/20 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-sm font-semibold text-card-foreground">Show nerd stats on assistant messages</p>
                          <p className="text-sm text-muted-foreground">
                            Show TTFT and TPS next to the message actions.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={nerdStatsEnabled}
                        aria-label="Toggle nerd stats"
                        onClick={() => setNerdStatsEnabled(!nerdStatsEnabled)}
                        className={cn(
                          "relative inline-flex h-7 w-[46px] shrink-0 rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          nerdStatsEnabled
                            ? "bg-primary border-primary/70"
                            : "bg-secondary border-border"
                        )}
                      >
                        <span
                          className={cn(
                            "pointer-events-none absolute left-1 top-1 inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200",
                            nerdStatsEnabled ? "translate-x-[18px]" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/40 bg-secondary/20 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div>
                          <p className="text-sm font-semibold text-card-foreground">Show legacy models</p>
                          <p className="text-sm text-muted-foreground">
                            Show legacy models in the model selector.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={showLegacyModels}
                        aria-label="Toggle legacy models"
                        onClick={() => setShowLegacyModels(!showLegacyModels)}
                        className={cn(
                          "relative inline-flex h-7 w-[46px] shrink-0 rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          showLegacyModels
                            ? "bg-primary border-primary/70"
                            : "bg-secondary border-border"
                        )}
                      >
                        <span
                          className={cn(
                            "pointer-events-none absolute left-1 top-1 inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200",
                            showLegacyModels ? "translate-x-[18px]" : "translate-x-0"
                          )}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "usage" && (
                <div className="space-y-6 animate-fade-in">
                  <div className="pb-4 border-b border-border/30">
                    <h3 className="text-base font-semibold text-card-foreground">Usage Statistics</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">View your recent token consumption</p>
                  </div>

                  {usageData && (
                    <>
                      <div className="rounded-xl border border-border/40 bg-secondary/20 p-5">
                        <p className="text-sm text-muted-foreground">Total tokens used</p>
                        <p className="mt-2 text-3xl font-semibold text-card-foreground">
                          {formatNumber(usageData.total)}
                        </p>
                      </div>

                      <div className="pt-2">
                        <h4 className="text-sm font-medium mb-3">Usage by Model</h4>
                        <div className="rounded-lg border border-border/40 overflow-hidden">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-secondary/40 text-muted-foreground font-medium">
                              <tr>
                                <th className="px-4 py-3">Model</th>
                                <th className="px-4 py-3 text-right">Tokens</th>
                                <th className="px-4 py-3 text-right">Share</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/20">
                              {Object.entries(usageData.modelUsage).map(([model, count]) => (
                                <tr key={model} className="hover:bg-secondary/20 transition-colors">
                                  <td className="px-4 py-3 font-medium text-card-foreground">
                                    {getModelDisplayName(model)}
                                  </td>
                                  <td className="px-4 py-3 text-right text-muted-foreground">
                                    {formatNumber(count)}
                                  </td>
                                  <td className="px-4 py-3 text-right text-muted-foreground">
                                    {usageData.total > 0
                                      ? `${((count / usageData.total) * 100).toFixed(1)}%`
                                      : "0%"}
                                  </td>
                                </tr>
                              ))}
                              {Object.keys(usageData.modelUsage).length === 0 && (
                                <tr>
                                  <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground italic">
                                    No usage data available yet.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === "uploads" && uploadsEnabled && (
                <div className="space-y-6 animate-fade-in">
                  {/* Section Header */}
                  <div className="pb-4 border-b border-border/30">
                    <h3 className="text-base font-semibold text-card-foreground">Uploads</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">Manage your uploaded images and text files</p>
                  </div>

                  {isLoadingUploads ? (
                    <div className="flex flex-col items-center justify-center py-16">
                      <Loader2 className="w-6 h-6 animate-spin text-primary mb-3" />
                      <p className="text-sm text-muted-foreground">Loading uploads...</p>
                    </div>
                  ) : uploads.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16">
                      <div className="w-12 h-12 rounded-full bg-secondary/60 flex items-center justify-center mb-3">
                        <ImageIcon className="w-5 h-5 text-muted-foreground" />
                      </div>
                      <p className="text-sm text-muted-foreground">No uploads yet</p>
                    </div>
                  ) : (
                    <>
                      {/* Toolbar */}
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={selectedUploads.size === uploads.length && uploads.length > 0}
                            onChange={toggleSelectAll}
                            className="rounded border-border"
                          />
                          Select all
                        </label>
                        <div className="flex-1" />
                        {selectedUploads.size > 0 && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={handleDeleteSelected}
                            disabled={isDeletingUploads}
                          >
                            {isDeletingUploads ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                            )}
                            Delete Selected ({selectedUploads.size})
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleDeleteAll}
                          disabled={isDeletingUploads}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                          Delete All
                        </Button>
                      </div>

                      {/* Table */}
                      <div className="rounded-lg border border-border/40 overflow-hidden">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-secondary/40 text-muted-foreground font-medium">
                            <tr>
                              <th className="px-3 py-3 w-10"></th>
                              <th className="px-3 py-3 w-14">Preview</th>
                              <th className="px-3 py-3">File</th>
                              <th className="px-3 py-3">Type</th>
                              <th className="px-3 py-3">Size</th>
                              <th className="px-3 py-3">Date</th>
                              <th className="px-3 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/20">
                            {uploads.map((upload) => (
                              <tr key={upload.id} className="hover:bg-secondary/20 transition-colors">
                                <td className="px-3 py-2">
                                  <input
                                    type="checkbox"
                                    checked={selectedUploads.has(upload.id)}
                                    onChange={() => toggleSelectUpload(upload.id)}
                                    className="rounded border-border"
                                  />
                                </td>
                                <td className="px-3 py-2">
                                  {upload.kind === "image" ? (
                                    <img
                                      src={`/api/upload/serve/${upload.id}`}
                                      alt={upload.filename || "upload preview"}
                                      className="w-10 h-10 rounded object-cover bg-secondary/50"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded bg-secondary/50 flex items-center justify-center">
                                      <FileText className="w-4 h-4 text-muted-foreground" />
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="min-w-0">
                                    <div className="text-sm text-card-foreground truncate">
                                      {upload.filename || `${upload.id.slice(0, 12)}...`}
                                    </div>
                                    <div className="text-xs font-mono text-muted-foreground truncate">
                                      {upload.id.slice(0, 12)}...
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">
                                  {upload.mimeType || upload.kind}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">
                                  {formatSize(upload.size)}
                                </td>
                                <td className="px-3 py-2 text-muted-foreground">
                                  {formatDate(upload.createdAt)}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <a
                                      href={`/api/upload/serve/${upload.id}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline px-2 py-1 rounded hover:bg-primary/10 transition-colors"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      Open
                                    </a>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleDeleteSingle(upload.id)}
                                      disabled={isDeletingUploads}
                                      className="h-7 px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Controls */}
                      {(cursorHistory.length > 0 || nextCursor) && (
                        <div className="flex items-center justify-between pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handlePrevPage}
                            disabled={cursorHistory.length === 0 || isLoadingUploads}
                            className="gap-1.5"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            Previous
                          </Button>
                          <span className="text-xs text-muted-foreground">
                            Page {cursorHistory.length + 1}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleNextPage}
                            disabled={!nextCursor || isLoadingUploads}
                            className="gap-1.5"
                          >
                            Next
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={closePasswordModal}
          />
          <div className="relative w-full max-w-md rounded-xl border border-border/60 bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/40 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-card-foreground">
                  {passwordModalPurpose === "unlink"
                    ? "Set a Password to Unlink"
                    : passwordModalPurpose === "change"
                      ? "Change Password"
                      : "Set Password"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {passwordModalPurpose === "unlink"
                    ? "Add a password first, then we will unlink Hugging Face automatically."
                    : passwordModalPurpose === "change"
                      ? "Enter your current password, then choose a new one."
                      : huggingFaceEnabled
                        ? "Add a password so you can sign in to Teichat CE without Hugging Face."
                        : "Add a password so you can sign in to Teichat CE."}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={closePasswordModal}
                disabled={isSavingPassword}
                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4 px-5 py-5">
              {passwordModalPurpose === "change" && (
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Current password"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/50"
                />
              )}
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder={passwordModalPurpose === "change" ? "New password" : "Password"}
                autoComplete="new-password"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/50"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Confirm password"
                autoComplete="new-password"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/50"
              />
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Use at least 8 characters.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    onClick={closePasswordModal}
                    disabled={isSavingPassword}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleCreatePassword}
                    disabled={!userData || isSavingPassword}
                  >
                    {isSavingPassword ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : passwordModalPurpose === "unlink" ? (
                      "Save and unlink"
                    ) : passwordModalPurpose === "change" ? (
                      "Change password"
                    ) : (
                      "Save password"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
