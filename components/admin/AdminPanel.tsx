"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import toast from "react-hot-toast";
import {
  Boxes,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Trash2,
  Waypoints,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type TabKey = "general" | "users" | "endpoints" | "models";

type CompanyOption = {
  id: string;
  name: string;
  iconPath: string;
};

type AdminEndpoint = {
  id: string;
  name: string;
  url: string;
  keyEnv: string;
  modelCount: number;
};

type AdminModel = {
  id: string;
  endpointId: string;
  endpointName: string;
  modelId: string;
  displayName: string | null;
  thinking: boolean;
  vision: boolean;
  stealth: boolean;
  privacyWarning: boolean;
  noAuth: boolean;
  legacy: boolean;
  isNew: boolean;
  company: string | null;
  companyLogo: string | null;
  description: string | null;
  sortOrder: number;
};

type AdminUser = {
  id: string;
  name: string | null;
  email: string;
  role: "USER" | "SUPER_USER";
};

type AdminSnapshot = {
  useLegacyConfig: boolean;
  general: {
    auth: {
      registration: boolean;
      guestMode: boolean;
    };
    features: {
      search: boolean;
      codeExecution: boolean;
      uploads: boolean;
    };
    titleModelId: string | null;
    companyOrder: string[];
  };
  endpoints: AdminEndpoint[];
  models: AdminModel[];
  users: AdminUser[];
  availableCompanies: CompanyOption[];
};

const ADMIN_TABS: Array<{
  key: TabKey;
  label: string;
  description: string;
  icon: typeof Settings2;
}> = [
  {
    key: "general",
    label: "General",
    description: "Auth, features, titles, and company order",
    icon: Settings2,
  },
  {
    key: "users",
    label: "Users",
    description: "Roles and access",
    icon: Shield,
  },
  {
    key: "endpoints",
    label: "Endpoints",
    description: "Provider URLs and API keys",
    icon: Waypoints,
  },
  {
    key: "models",
    label: "Models",
    description: "Catalog and capabilities",
    icon: Boxes,
  },
];

function SettingSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onChange(!checked);
        }
      }}
      className={cn(
        "relative inline-flex h-7 w-[46px] shrink-0 rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        checked ? "bg-primary border-primary/70" : "bg-secondary border-border",
        disabled && "cursor-not-allowed opacity-60"
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute left-1 top-1 inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200",
          checked ? "translate-x-[18px]" : "translate-x-0"
        )}
      />
    </button>
  );
}

function SettingsToggleRow({
  title,
  description,
  checked,
  onChange,
  ariaLabel,
  disabled,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border/40 bg-secondary/20 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-card-foreground">{title}</p>
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
        </div>
        <SettingSwitch
          checked={checked}
          onChange={onChange}
          ariaLabel={ariaLabel}
          disabled={disabled}
        />
      </div>
    </div>
  );
}

function AdminModal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <div
        className={cn(
          "relative z-10 flex min-h-0 w-full max-h-[85vh] flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-2xl animate-slide-up",
          wide ? "max-w-2xl" : "max-w-lg"
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-modal-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/40 px-5 py-4">
          <div className="min-w-0 pr-2">
            <h2 id="admin-modal-title" className="text-base font-semibold text-card-foreground">
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 break-words text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        {children != null ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        ) : null}
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/40 bg-card px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

function ConfirmModal({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  onConfirm,
  isLoading,
  destructive,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  isLoading: boolean;
  destructive?: boolean;
}) {
  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title={title}
      description={message}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={isLoading}
            onClick={() => void onConfirm()}
          >
            {isLoading ? "Please wait…" : confirmLabel}
          </Button>
        </>
      }
    />
  );
}

function inputCheckbox(
  checked: boolean,
  onChange: (next: boolean) => void,
  disabled?: boolean
) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      className="h-4 w-4 rounded border-input-border bg-input text-primary focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
    />
  );
}

function SelectAllCheckbox({
  checked,
  indeterminate,
  onCheckedChange,
  disabled,
  ariaLabel,
}: {
  checked: boolean;
  indeterminate: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={inputRef}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onCheckedChange(event.target.checked)}
      className="h-4 w-4 rounded border-input-border bg-input text-primary focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
    />
  );
}

type ApiErrorPayload = {
  error?: string;
};

type DeletePrompt<T> =
  | null
  | { mode: "single"; item: T }
  | { mode: "bulk"; ids: string[] };

async function getResponseErrorMessage(response: Response, fallbackMessage: string) {
  const data = (await response.json().catch(() => null)) as ApiErrorPayload | null;
  return data?.error || fallbackMessage;
}

async function ensureOk(response: Response, fallbackMessage: string) {
  if (!response.ok) {
    throw new Error(await getResponseErrorMessage(response, fallbackMessage));
  }
}

async function deleteByIds(
  ids: string[],
  getUrl: (id: string) => string,
  fallbackMessage: string
) {
  for (const id of ids) {
    const response = await fetch(getUrl(id), { method: "DELETE" });
    await ensureOk(response, fallbackMessage);
  }
}

function useBulkSelection(allIds: string[], visibleIds: string[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allIdSet = useMemo(() => new Set(allIds), [allIds]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => allIdSet.has(id));
      if (next.length === prev.length) {
        return prev;
      }

      return next;
    });
  }, [allIdSet]);

  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIdSet.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIdSet.has(id));

  function toggleOne(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      if (checked) {
        return prev.includes(id) ? prev : [...prev, id];
      }

      return prev.filter((currentId) => currentId !== id);
    });
  }

  function toggleVisible(checked: boolean) {
    setSelectedIds((prev) => {
      if (checked) {
        return [...new Set([...prev, ...visibleIds])];
      }

      const visibleIdSet = new Set(visibleIds);
      return prev.filter((id) => !visibleIdSet.has(id));
    });
  }

  function remove(idsToRemove: string[]) {
    const idsToRemoveSet = new Set(idsToRemove);
    setSelectedIds((prev) => prev.filter((id) => !idsToRemoveSet.has(id)));
  }

  return {
    allVisibleSelected,
    someVisibleSelected,
    selectedIds,
    isSelected: (id: string) => selectedIdSet.has(id),
    toggleOne,
    toggleVisible,
    remove,
  };
}

type ModelFlagFields = Pick<
  AdminModel,
  "thinking" | "vision" | "stealth" | "privacyWarning" | "legacy" | "isNew"
>;

function ModelFlags({
  draft,
  onChange,
  disabled,
}: {
  draft: ModelFlagFields;
  onChange: (key: keyof ModelFlagFields, value: boolean) => void;
  disabled?: boolean;
}) {
  const flags: Array<{ key: keyof ModelFlagFields; label: string }> = [
    { key: "thinking", label: "Thinking" },
    { key: "vision", label: "Vision" },
    { key: "stealth", label: "Stealth" },
    { key: "privacyWarning", label: "Privacy warning" },
    { key: "legacy", label: "Legacy" },
    { key: "isNew", label: "New badge" },
  ];

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {flags.map((flag) => (
        <label
          key={flag.key}
          className={cn(
            "flex items-center gap-2 rounded-lg border border-border/40 px-3 py-2 text-sm",
            disabled && "cursor-not-allowed opacity-70"
          )}
        >
          {inputCheckbox(
            draft[flag.key],
            (value) => onChange(flag.key, value),
            disabled
          )}
          <span>{flag.label}</span>
        </label>
      ))}
    </div>
  );
}

function GeneralTab({
  snapshot,
  onSaved,
  readOnly,
}: {
  snapshot: AdminSnapshot;
  onSaved: () => Promise<void>;
  readOnly?: boolean;
}) {
  const [general, setGeneral] = useState(snapshot.general);
  const [isSaving, setIsSaving] = useState(false);
  const [draggedCompany, setDraggedCompany] = useState<string | null>(null);

  useEffect(() => {
    setGeneral(snapshot.general);
  }, [snapshot.general]);

  async function handleSave() {
    try {
      setIsSaving(true);
      const response = await fetch("/api/admin/general", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(general),
      });

      await ensureOk(response, "Failed to save general settings");

      toast.success("General settings updated");
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save general settings");
    } finally {
      setIsSaving(false);
    }
  }

  function moveCompany(sourceName: string, targetName: string) {
    if (sourceName === targetName) {
      return;
    }

    setGeneral((current) => {
      const nextOrder = [...current.companyOrder];
      const sourceIndex = nextOrder.indexOf(sourceName);
      const targetIndex = nextOrder.indexOf(targetName);

      if (sourceIndex === -1 || targetIndex === -1) {
        return current;
      }

      const [moved] = nextOrder.splice(sourceIndex, 1);
      nextOrder.splice(targetIndex, 0, moved);

      return {
        ...current,
        companyOrder: nextOrder,
      };
    });
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="space-y-4">
        <div className="pb-4 border-b border-border/30">
          <h3 className="text-base font-semibold text-card-foreground">Access</h3>
          <p className="text-sm text-muted-foreground mt-0.5">Who can sign up and use the instance</p>
        </div>
        <div className="space-y-3">
          <SettingsToggleRow
            title="Allow registration"
            description="Show the public sign-up flow for new users."
            checked={general.auth.registration}
            onChange={(registration) =>
              setGeneral((current) => ({
                ...current,
                auth: { ...current.auth, registration },
              }))
            }
            ariaLabel="Allow registration"
            disabled={readOnly}
          />
          <SettingsToggleRow
            title="Allow guest mode"
            description="Let visitors chat with guest-safe models without an account."
            checked={general.auth.guestMode}
            onChange={(guestMode) =>
              setGeneral((current) => ({
                ...current,
                auth: { ...current.auth, guestMode },
              }))
            }
            ariaLabel="Allow guest mode"
            disabled={readOnly}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="pb-4 border-b border-border/30">
          <h3 className="text-base font-semibold text-card-foreground">Features</h3>
          <p className="text-sm text-muted-foreground mt-0.5">Tools available in chat</p>
        </div>
        <div className="space-y-3">
          <SettingsToggleRow
            title="Search tool"
            description="Enable built-in web search in conversations."
            checked={general.features.search}
            onChange={(search) =>
              setGeneral((current) => ({
                ...current,
                features: { ...current.features, search },
              }))
            }
            ariaLabel="Enable search tool"
            disabled={readOnly}
          />
          <SettingsToggleRow
            title="Code execution"
            description="Allow the run-code tool where supported."
            checked={general.features.codeExecution}
            onChange={(codeExecution) =>
              setGeneral((current) => ({
                ...current,
                features: { ...current.features, codeExecution },
              }))
            }
            ariaLabel="Enable code execution"
            disabled={readOnly}
          />
          <SettingsToggleRow
            title="Uploads"
            description="Let signed-in users attach files."
            checked={general.features.uploads}
            onChange={(uploads) =>
              setGeneral((current) => ({
                ...current,
                features: { ...current.features, uploads },
              }))
            }
            ariaLabel="Enable uploads"
            disabled={readOnly}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="pb-4 border-b border-border/30">
          <h3 className="text-base font-semibold text-card-foreground">Title generation</h3>
          <p className="text-sm text-muted-foreground mt-0.5">Model used for automatic chat titles</p>
        </div>
        <div className="rounded-xl border border-border/40 bg-secondary/20 p-5">
          <Label htmlFor="title-model" className="text-sm text-muted-foreground">
            Title model
          </Label>
          <select
            id="title-model"
            disabled={readOnly}
            value={general.titleModelId || ""}
            onChange={(event) =>
              setGeneral((current) => ({
                ...current,
                titleModelId: event.target.value || null,
              }))
            }
            className="mt-2 flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm text-foreground transition-all duration-200 focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <option value="">Disabled</option>
            {snapshot.models.map((model) => (
              <option key={model.id} value={model.id}>
                {(model.displayName || model.modelId)} · {model.endpointName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-4">
        <div className="pb-4 border-b border-border/30">
          <h3 className="text-base font-semibold text-card-foreground">Company order</h3>
          <p className="text-sm text-muted-foreground mt-0.5">Drag to reorder in the model selector</p>
        </div>
        <div className="space-y-2">
          {general.companyOrder.map((companyName) => {
            const company = snapshot.availableCompanies.find((entry) => entry.name === companyName);

            return (
              <div
                key={companyName}
                draggable={!readOnly}
                onDragStart={() => {
                  if (!readOnly) {
                    setDraggedCompany(companyName);
                  }
                }}
                onDragEnd={() => setDraggedCompany(null)}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!readOnly && draggedCompany) {
                    moveCompany(draggedCompany, companyName);
                  }
                }}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                  draggedCompany === companyName
                    ? "border-primary/60 bg-primary/5"
                    : "border-border/40 bg-secondary/10",
                  readOnly && "cursor-default"
                )}
              >
                <GripVertical
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground",
                    readOnly && "opacity-40"
                  )}
                />
                {company?.iconPath ? (
                  <Image
                    src={company.iconPath}
                    alt=""
                    width={28}
                    height={28}
                    className="h-7 w-7 rounded-md object-contain bg-white/90 p-0.5"
                  />
                ) : (
                  <div className="h-7 w-7 shrink-0 rounded-md border border-border bg-muted/30" />
                )}
                <span className="text-sm font-medium text-foreground">{companyName}</span>
              </div>
            );
          })}
        </div>
      </div>

      {!readOnly ? (
        <div className="flex justify-end pt-2">
          <Button onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Save changes"
            )}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function UserEditModal({
  user,
  open,
  onClose,
  onSaved,
}: {
  user: AdminUser | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<AdminUser | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) setDraft({ ...user });
  }, [user]);

  if (!user || !draft) return null;

  async function handleSave() {
    if (!user || !draft) return;
    try {
      setIsSaving(true);
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });

      await ensureOk(response, "Failed to update user");

      toast.success(`Updated ${draft.email}`);
      onClose();
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update user");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Edit user"
      description={draft.email}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-border/30 divide-y divide-border/20">
          <div className="grid grid-cols-[100px_1fr] items-center gap-3 px-3 py-3">
            <span className="text-sm text-muted-foreground">Name</span>
            <span className="text-sm font-medium text-card-foreground">{draft.name || "—"}</span>
          </div>
          <div className="grid grid-cols-[100px_1fr] items-center gap-3 px-3 py-3">
            <span className="text-sm text-muted-foreground">Email</span>
            <span className="text-sm font-medium text-card-foreground">{draft.email}</span>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Role</Label>
          <select
            value={draft.role}
            onChange={(event) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      role: event.target.value as AdminUser["role"],
                    }
                  : current
              )
            }
            className="flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
          >
            <option value="USER">User</option>
            <option value="SUPER_USER">Super user</option>
          </select>
        </div>
      </div>
    </AdminModal>
  );
}

function UsersTab({
  snapshot,
  onSaved,
}: {
  snapshot: AdminSnapshot;
  onSaved: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[] | null>(null);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const sorted = useMemo(() => {
    return [...snapshot.users].sort((a, b) => a.email.localeCompare(b.email));
  }, [snapshot.users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.name?.toLowerCase().includes(q) ?? false)
    );
  }, [sorted, query]);

  const filteredIds = useMemo(() => filtered.map((u) => u.id), [filtered]);
  const userIds = useMemo(() => snapshot.users.map((user) => user.id), [snapshot.users]);
  const selection = useBulkSelection(
    userIds,
    filteredIds
  );

  async function handleBulkDeleteUsers() {
    if (!bulkDeleteIds?.length) return;
    try {
      setIsBulkDeleting(true);
      await deleteByIds(bulkDeleteIds, (id) => `/api/admin/users/${id}`, "Failed to delete user");
      toast.success(
        bulkDeleteIds.length === 1 ? "Deleted 1 user" : `Deleted ${bulkDeleteIds.length} users`
      );
      setBulkDeleteIds(null);
      selection.remove(bulkDeleteIds);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete users");
    } finally {
      setIsBulkDeleting(false);
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or email…"
          className="pl-9"
          aria-label="Search users"
        />
      </div>

      {selection.selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/40 bg-secondary/20 px-3 py-2 text-sm">
          <span className="text-muted-foreground">{selection.selectedIds.length} selected</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-8"
            onClick={() => setBulkDeleteIds([...selection.selectedIds])}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Delete
          </Button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center rounded-xl border border-border/40 bg-secondary/10">
          {snapshot.users.length === 0 ? "No users yet." : "No users match your search."}
        </p>
      ) : (
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-secondary/40 text-muted-foreground font-medium">
              <tr>
                <th className="px-3 py-3 w-10 font-medium">
                  <SelectAllCheckbox
                    checked={selection.allVisibleSelected}
                    indeterminate={selection.someVisibleSelected && !selection.allVisibleSelected}
                    disabled={filtered.length === 0}
                    ariaLabel="Select all users in this list"
                    onCheckedChange={selection.toggleVisible}
                  />
                </th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium hidden sm:table-cell">Role</th>
                <th className="px-4 py-3 w-24 text-right font-medium"> </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/20">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-secondary/15 transition-colors">
                  <td className="px-3 py-3 w-10 align-top">
                    {inputCheckbox(selection.isSelected(user.id), (checked) =>
                      selection.toggleOne(user.id, checked)
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-card-foreground">
                      {user.name || <span className="text-muted-foreground italic">Unnamed</span>}
                    </div>
                    <div className="text-xs text-muted-foreground truncate max-w-[200px] sm:max-w-xs">
                      {user.email}
                    </div>
                    <div className="sm:hidden mt-1">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium",
                          user.role === "SUPER_USER"
                            ? "bg-primary/15 text-primary"
                            : "bg-secondary text-muted-foreground"
                        )}
                      >
                        {user.role === "SUPER_USER" ? "Super user" : "User"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span
                      className={cn(
                        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                        user.role === "SUPER_USER"
                          ? "bg-primary/15 text-primary"
                          : "bg-secondary/60 text-muted-foreground"
                      )}
                    >
                      {user.role === "SUPER_USER" ? "Super user" : "User"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() => setEditing(user)}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <UserEditModal
        user={editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={onSaved}
      />

      <ConfirmModal
        open={bulkDeleteIds !== null}
        onClose={() => setBulkDeleteIds(null)}
        title={
          bulkDeleteIds && bulkDeleteIds.length === 1 ? "Delete user?" : "Delete users?"
        }
        message={
          bulkDeleteIds
            ? bulkDeleteIds.length === 1
              ? "This user and all of their chats and stored data will be removed. Accounts linked to auth providers will be cleared. This cannot be undone."
              : `${bulkDeleteIds.length} users and all of their chats and stored data will be removed. This cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        isLoading={isBulkDeleting}
        onConfirm={handleBulkDeleteUsers}
      />
    </div>
  );
}

function EndpointEditModal({
  endpoint,
  open,
  onClose,
  onSaved,
  onRequestDelete,
}: {
  endpoint: AdminEndpoint | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onRequestDelete: (endpoint: AdminEndpoint) => void;
}) {
  const [draft, setDraft] = useState<AdminEndpoint | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (endpoint) setDraft({ ...endpoint });
  }, [endpoint]);

  if (!endpoint || !draft) return null;

  async function handleSave() {
    if (!endpoint || !draft) return;
    try {
      setIsSaving(true);
      const response = await fetch(`/api/admin/endpoints/${endpoint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });

      await ensureOk(response, "Failed to update endpoint");

      toast.success(`Updated ${draft.name}`);
      onClose();
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update endpoint");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Edit endpoint"
      description={`${draft.modelCount} model${draft.modelCount === 1 ? "" : "s"} attached`}
      footer={
        <>
          <Button
            type="button"
            variant="destructive"
            className="mr-auto"
            onClick={() => onRequestDelete(endpoint)}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Delete
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Name</Label>
          <Input
            value={draft.name}
            onChange={(event) => setDraft((c) => (c ? { ...c, name: event.target.value } : c))}
          />
        </div>
        <div className="space-y-2">
          <Label>Base URL</Label>
          <Input
            value={draft.url}
            onChange={(event) => setDraft((c) => (c ? { ...c, url: event.target.value } : c))}
          />
        </div>
        <div className="space-y-2">
          <Label>API key environment variable</Label>
          <Input
            value={draft.keyEnv}
            onChange={(event) => setDraft((c) => (c ? { ...c, keyEnv: event.target.value } : c))}
          />
        </div>
      </div>
    </AdminModal>
  );
}

function EndpointsTab({
  snapshot,
  onSaved,
  readOnly,
}: {
  snapshot: AdminSnapshot;
  onSaved: () => Promise<void>;
  readOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminEndpoint | null>(null);
  const [newEndpoint, setNewEndpoint] = useState({ name: "", url: "", keyEnv: "" });
  const [isCreating, setIsCreating] = useState(false);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt<AdminEndpoint>>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const sorted = useMemo(() => {
    return [...snapshot.endpoints].sort((a, b) => a.name.localeCompare(b.name));
  }, [snapshot.endpoints]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.url.toLowerCase().includes(q) ||
        e.keyEnv.toLowerCase().includes(q)
    );
  }, [sorted, query]);

  const filteredIds = useMemo(() => filtered.map((e) => e.id), [filtered]);
  const endpointIds = useMemo(
    () => snapshot.endpoints.map((endpoint) => endpoint.id),
    [snapshot.endpoints]
  );
  const selection = useBulkSelection(
    endpointIds,
    filteredIds
  );

  async function handleCreate() {
    try {
      setIsCreating(true);
      const response = await fetch("/api/admin/endpoints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newEndpoint),
      });

      await ensureOk(response, "Failed to create endpoint");

      toast.success(`Created ${newEndpoint.name}`);
      setNewEndpoint({ name: "", url: "", keyEnv: "" });
      setCreateOpen(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create endpoint");
    } finally {
      setIsCreating(false);
    }
  }

  async function executeEndpointDelete() {
    if (!deletePrompt) return;
    try {
      setIsDeleting(true);
      if (deletePrompt.mode === "single") {
        const response = await fetch(`/api/admin/endpoints/${deletePrompt.item.id}`, {
          method: "DELETE",
        });

        await ensureOk(response, "Failed to delete endpoint");

        toast.success(`Deleted ${deletePrompt.item.name}`);
      } else {
        await deleteByIds(
          deletePrompt.ids,
          (id) => `/api/admin/endpoints/${id}`,
          "Failed to delete endpoint"
        );
        toast.success(
          deletePrompt.ids.length === 1
            ? "Deleted 1 endpoint"
            : `Deleted ${deletePrompt.ids.length} endpoints`
        );
        selection.remove(deletePrompt.ids);
      }
      setDeletePrompt(null);
      setEditing(null);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete endpoint");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, URL, or key variable…"
            className="pl-9"
            aria-label="Search endpoints"
            disabled={snapshot.endpoints.length === 0}
          />
        </div>
        {!readOnly ? (
          <Button type="button" onClick={() => setCreateOpen(true)} className="shrink-0 self-start sm:self-auto">
            <Plus className="h-4 w-4 mr-1.5" />
            Add endpoint
          </Button>
        ) : null}
      </div>

      {!readOnly && selection.selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/40 bg-secondary/20 px-3 py-2 text-sm">
          <span className="text-muted-foreground">{selection.selectedIds.length} selected</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-8"
            onClick={() => setDeletePrompt({ mode: "bulk", ids: [...selection.selectedIds] })}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Delete
          </Button>
        </div>
      ) : null}

      {snapshot.endpoints.length === 0 ? (
        <p className="text-sm text-muted-foreground py-10 text-center rounded-xl border border-border/40 bg-secondary/10">
          No endpoints yet. Add one to connect a provider.
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center rounded-xl border border-border/40 bg-secondary/10">
          No endpoints match your search.
        </p>
      ) : (
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-secondary/40 text-muted-foreground font-medium">
              <tr>
                {!readOnly ? (
                  <th className="px-3 py-3 w-10 font-medium">
                    <SelectAllCheckbox
                      checked={selection.allVisibleSelected}
                      indeterminate={selection.someVisibleSelected && !selection.allVisibleSelected}
                      disabled={readOnly || filtered.length === 0}
                      ariaLabel="Select all endpoints in this list"
                      onCheckedChange={selection.toggleVisible}
                    />
                  </th>
                ) : null}
                <th className="px-4 py-3 font-medium">Endpoint</th>
                <th className="px-4 py-3 font-medium hidden md:table-cell">API key env</th>
                <th className="px-4 py-3 font-medium hidden sm:table-cell w-28">Models</th>
                {!readOnly ? <th className="px-4 py-3 w-24 text-right font-medium"> </th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/20">
              {filtered.map((endpoint) => (
                <tr key={endpoint.id} className="hover:bg-secondary/15 transition-colors">
                  {!readOnly ? (
                    <td className="px-3 py-3 w-10 align-top">
                      {inputCheckbox(selection.isSelected(endpoint.id), (checked) =>
                        selection.toggleOne(endpoint.id, checked)
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3">
                    <div className="font-medium text-card-foreground">{endpoint.name}</div>
                    <div className="text-xs text-muted-foreground truncate max-w-[220px] sm:max-w-md">
                      {endpoint.url}
                    </div>
                    <div className="mt-1 space-y-1 md:hidden">
                      <div className="text-xs font-mono text-muted-foreground break-all">{endpoint.keyEnv}</div>
                      <div className="text-xs text-muted-foreground sm:hidden">
                        {endpoint.modelCount} model{endpoint.modelCount === 1 ? "" : "s"}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <code className="text-xs text-muted-foreground break-all">{endpoint.keyEnv}</code>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-muted-foreground">
                    {endpoint.modelCount}
                  </td>
                  {!readOnly ? (
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => setEditing(endpoint)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Edit
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New endpoint"
        description="Create a provider, then attach models in the Models tab."
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleCreate()}
              disabled={
                isCreating || !newEndpoint.name.trim() || !newEndpoint.url.trim() || !newEndpoint.keyEnv.trim()
              }
            >
              {isCreating ? "Creating…" : "Create"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="new-endpoint-name">Name</Label>
            <Input
              id="new-endpoint-name"
              value={newEndpoint.name}
              onChange={(event) =>
                setNewEndpoint((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="OpenRouter"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-endpoint-url">Base URL</Label>
            <Input
              id="new-endpoint-url"
              value={newEndpoint.url}
              onChange={(event) =>
                setNewEndpoint((current) => ({ ...current, url: event.target.value }))
              }
              placeholder="https://openrouter.ai/api/v1"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-endpoint-key">API key variable</Label>
            <Input
              id="new-endpoint-key"
              value={newEndpoint.keyEnv}
              onChange={(event) =>
                setNewEndpoint((current) => ({ ...current, keyEnv: event.target.value }))
              }
              placeholder="OPENROUTER_API_KEY"
            />
          </div>
        </div>
      </AdminModal>

      <EndpointEditModal
        endpoint={editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={onSaved}
        onRequestDelete={(ep) => {
          setEditing(null);
          setDeletePrompt({ mode: "single", item: ep });
        }}
      />

      <ConfirmModal
        open={deletePrompt !== null}
        onClose={() => setDeletePrompt(null)}
        title={
          deletePrompt?.mode === "bulk"
            ? deletePrompt.ids.length === 1
              ? "Delete endpoint?"
              : `Delete ${deletePrompt.ids.length} endpoints?`
            : "Delete endpoint?"
        }
        message={
          deletePrompt?.mode === "single"
            ? `“${deletePrompt.item.name}” and all of its models will be removed. This cannot be undone.`
            : deletePrompt?.mode === "bulk"
              ? "These endpoints and all of their models will be removed. This cannot be undone."
              : ""
        }
        confirmLabel="Delete"
        destructive
        isLoading={isDeleting}
        onConfirm={executeEndpointDelete}
      />
    </div>
  );
}

function ModelEditModal({
  model,
  endpoints,
  companies,
  open,
  onClose,
  onSaved,
  onRequestDelete,
}: {
  model: AdminModel | null;
  endpoints: AdminEndpoint[];
  companies: CompanyOption[];
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onRequestDelete: (model: AdminModel) => void;
}) {
  const [draft, setDraft] = useState<AdminModel | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (model) setDraft({ ...model });
  }, [model]);

  if (!model || !draft) return null;

  async function handleSave() {
    if (!model || !draft) return;
    try {
      setIsSaving(true);
      const response = await fetch(`/api/admin/models/${model.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });

      await ensureOk(response, "Failed to update model");

      toast.success(`Updated ${draft.displayName || draft.modelId}`);
      onClose();
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update model");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Edit model"
      description={draft.modelId}
      wide
      footer={
        <>
          <Button
            type="button"
            variant="destructive"
            className="mr-auto"
            onClick={() => onRequestDelete(model)}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Delete
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Endpoint</Label>
            <select
              value={draft.endpointId}
              onChange={(event) =>
                setDraft((c) => (c ? { ...c, endpointId: event.target.value } : c))
              }
              className="flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm"
            >
              {endpoints.map((endpoint) => (
                <option key={endpoint.id} value={endpoint.id}>
                  {endpoint.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Company</Label>
            <select
              value={draft.company || ""}
              onChange={(event) =>
                setDraft((c) =>
                  c ? { ...c, company: event.target.value || null } : c
                )
              }
              className="flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {companies.map((company) => (
                <option key={company.id} value={company.name}>
                  {company.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Model ID</Label>
            <Input
              value={draft.modelId}
              onChange={(event) =>
                setDraft((c) => (c ? { ...c, modelId: event.target.value } : c))
              }
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Display name</Label>
            <Input
              value={draft.displayName || ""}
              onChange={(event) =>
                setDraft((c) =>
                  c ? { ...c, displayName: event.target.value || null } : c
                )
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Description</Label>
          <textarea
            value={draft.description || ""}
            onChange={(event) =>
              setDraft((c) =>
                c ? { ...c, description: event.target.value || null } : c
              )
            }
            rows={3}
            className="w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <SettingsToggleRow
          title="Guest access"
          description="When guest mode is enabled under General, visitors can use this model without signing in."
          checked={draft.noAuth}
          onChange={(noAuth) => setDraft((c) => (c ? { ...c, noAuth } : c))}
          ariaLabel="Guest access for this model"
        />

        <div className="space-y-2">
          <Label className="text-muted-foreground">Flags</Label>
          <ModelFlags
            draft={{
              thinking: draft.thinking,
              vision: draft.vision,
              stealth: draft.stealth,
              privacyWarning: draft.privacyWarning,
              legacy: draft.legacy,
              isNew: draft.isNew,
            }}
            onChange={(key, value) => setDraft((c) => (c ? { ...c, [key]: value } : c))}
          />
        </div>
      </div>
    </AdminModal>
  );
}

function ModelsTab({
  snapshot,
  onSaved,
  readOnly,
}: {
  snapshot: AdminSnapshot;
  onSaved: () => Promise<void>;
  readOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<AdminModel | null>(null);
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt<AdminModel>>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [newModel, setNewModel] = useState({
    endpointId: snapshot.endpoints[0]?.id || "",
    modelId: "",
    displayName: "",
    company: snapshot.availableCompanies[0]?.name || "",
    description: "",
    thinking: false,
    vision: false,
    stealth: false,
    privacyWarning: false,
    noAuth: false,
    legacy: false,
    isNew: false,
  });
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!newModel.endpointId && snapshot.endpoints[0]?.id) {
      setNewModel((current) => ({
        ...current,
        endpointId: snapshot.endpoints[0].id,
      }));
    }
  }, [newModel.endpointId, snapshot.endpoints]);

  async function handleCreate() {
    try {
      setIsCreating(true);
      const response = await fetch("/api/admin/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newModel),
      });

      await ensureOk(response, "Failed to create model");

      toast.success(`Created ${newModel.displayName || newModel.modelId}`);
      setNewModel({
        endpointId: snapshot.endpoints[0]?.id || "",
        modelId: "",
        displayName: "",
        company: snapshot.availableCompanies[0]?.name || "",
        description: "",
        thinking: false,
        vision: false,
        stealth: false,
        privacyWarning: false,
        noAuth: false,
        legacy: false,
        isNew: false,
      });
      setCreateOpen(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create model");
    } finally {
      setIsCreating(false);
    }
  }

  const sortedModels = useMemo(() => {
    return [...snapshot.models].sort((a, b) => {
      const na = (a.displayName || a.modelId).toLowerCase();
      const nb = (b.displayName || b.modelId).toLowerCase();
      return na.localeCompare(nb);
    });
  }, [snapshot.models]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedModels;
    return sortedModels.filter((m) => {
      const hay = [
        m.displayName || "",
        m.modelId,
        m.endpointName,
        m.company || "",
        m.description || "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sortedModels, query]);

  const filteredModelIds = useMemo(() => filteredModels.map((m) => m.id), [filteredModels]);
  const modelIds = useMemo(() => snapshot.models.map((model) => model.id), [snapshot.models]);
  const selection = useBulkSelection(
    modelIds,
    filteredModelIds
  );

  async function executeModelDelete() {
    if (!deletePrompt) return;
    try {
      setIsDeleting(true);
      if (deletePrompt.mode === "single") {
        const response = await fetch(`/api/admin/models/${deletePrompt.item.id}`, {
          method: "DELETE",
        });

        await ensureOk(response, "Failed to delete model");

        toast.success(`Deleted ${deletePrompt.item.displayName || deletePrompt.item.modelId}`);
      } else {
        await deleteByIds(deletePrompt.ids, (id) => `/api/admin/models/${id}`, "Failed to delete model");
        toast.success(
          deletePrompt.ids.length === 1 ? "Deleted 1 model" : `Deleted ${deletePrompt.ids.length} models`
        );
        selection.remove(deletePrompt.ids);
      }
      setDeletePrompt(null);
      setEditing(null);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete model");
    } finally {
      setIsDeleting(false);
    }
  }

  const activeFlags = (m: AdminModel) => {
    const keys: string[] = [];
    if (m.thinking) keys.push("Think");
    if (m.vision) keys.push("Vision");
    if (m.stealth) keys.push("Stealth");
    if (m.privacyWarning) keys.push("Privacy");
    if (m.noAuth) keys.push("Guest");
    if (m.legacy) keys.push("Legacy");
    if (m.isNew) keys.push("New");
    return keys;
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, model id, endpoint, or company…"
            className="pl-9"
            aria-label="Search models"
            disabled={snapshot.endpoints.length === 0 || sortedModels.length === 0}
          />
        </div>
        {!readOnly ? (
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            disabled={snapshot.endpoints.length === 0}
            className="shrink-0 self-start sm:self-auto"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add model
          </Button>
        ) : null}
      </div>

      {!readOnly && selection.selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/40 bg-secondary/20 px-3 py-2 text-sm">
          <span className="text-muted-foreground">{selection.selectedIds.length} selected</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-8"
            onClick={() => setDeletePrompt({ mode: "bulk", ids: [...selection.selectedIds] })}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Delete
          </Button>
        </div>
      ) : null}

      {snapshot.endpoints.length === 0 ? (
        <p className="text-sm text-muted-foreground py-10 text-center rounded-xl border border-border/40 bg-secondary/10">
          Add an endpoint first, then you can register models.
        </p>
      ) : sortedModels.length === 0 ? (
        <p className="text-sm text-muted-foreground py-10 text-center rounded-xl border border-border/40 bg-secondary/10">
          No models yet. Add one to expose it in the app.
        </p>
      ) : filteredModels.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center rounded-xl border border-border/40 bg-secondary/10">
          No models match your search.
        </p>
      ) : (
        <div className="rounded-xl border border-border/40 overflow-hidden overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[640px]">
            <thead className="bg-secondary/40 text-muted-foreground font-medium">
              <tr>
                {!readOnly ? (
                  <th className="px-3 py-3 w-10 font-medium">
                    <SelectAllCheckbox
                      checked={selection.allVisibleSelected}
                      indeterminate={selection.someVisibleSelected && !selection.allVisibleSelected}
                      disabled={readOnly || filteredModels.length === 0}
                      ariaLabel="Select all models in this list"
                      onCheckedChange={selection.toggleVisible}
                    />
                  </th>
                ) : null}
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="hidden md:table-cell px-4 py-3 font-medium">Endpoint</th>
                <th className="hidden lg:table-cell px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium w-[1%] whitespace-nowrap">Flags</th>
                {!readOnly ? <th className="px-4 py-3 w-24 text-right font-medium"> </th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/20">
              {filteredModels.map((model) => (
                <tr key={model.id} className="hover:bg-secondary/15 transition-colors">
                  {!readOnly ? (
                    <td className="px-3 py-3 w-10 align-top">
                      {inputCheckbox(selection.isSelected(model.id), (checked) =>
                        selection.toggleOne(model.id, checked)
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-card-foreground">
                      {model.displayName || model.modelId}
                    </div>
                    {model.displayName ? (
                      <div className="text-xs font-mono text-muted-foreground truncate max-w-[240px] sm:max-w-md">
                        {model.modelId}
                      </div>
                    ) : null}
                    <div className="mt-1 text-xs text-muted-foreground md:hidden">{model.endpointName}</div>
                    {model.company ? (
                      <div className="text-xs text-muted-foreground lg:hidden">{model.company}</div>
                    ) : null}
                  </td>
                  <td className="hidden md:table-cell px-4 py-3 align-top text-muted-foreground">
                    {model.endpointName}
                  </td>
                  <td className="hidden lg:table-cell px-4 py-3 align-top text-muted-foreground">
                    {model.company ?? "—"}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {activeFlags(model).length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {activeFlags(model).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-secondary/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground/70">—</span>
                    )}
                  </td>
                  {!readOnly ? (
                    <td className="px-4 py-3 align-top text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => setEditing(model)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Edit
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New model"
        description="Define how this model appears and behaves in chat."
        wide
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleCreate()}
              disabled={isCreating || !newModel.endpointId || !newModel.modelId.trim()}
            >
              {isCreating ? "Creating…" : "Create"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Endpoint</Label>
              <select
                value={newModel.endpointId}
                onChange={(event) =>
                  setNewModel((current) => ({ ...current, endpointId: event.target.value }))
                }
                className="flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm"
              >
                <option value="">Select endpoint</option>
                {snapshot.endpoints.map((endpoint) => (
                  <option key={endpoint.id} value={endpoint.id}>
                    {endpoint.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Company</Label>
              <select
                value={newModel.company}
                onChange={(event) =>
                  setNewModel((current) => ({ ...current, company: event.target.value }))
                }
                className="flex h-11 w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm"
              >
                {snapshot.availableCompanies.map((company) => (
                  <option key={company.id} value={company.name}>
                    {company.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Model ID</Label>
              <Input
                value={newModel.modelId}
                onChange={(event) =>
                  setNewModel((current) => ({ ...current, modelId: event.target.value }))
                }
                placeholder="openai/gpt-4.1-mini"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Display name</Label>
              <Input
                value={newModel.displayName}
                onChange={(event) =>
                  setNewModel((current) => ({ ...current, displayName: event.target.value }))
                }
                placeholder="GPT-4.1 mini"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <textarea
              value={newModel.description}
              onChange={(event) =>
                setNewModel((current) => ({ ...current, description: event.target.value }))
              }
              rows={3}
              className="w-full rounded-lg border border-input-border bg-input px-3 py-2 text-sm"
            />
          </div>

          <SettingsToggleRow
            title="Guest access"
            description="When guest mode is enabled under General, visitors can use this model without signing in."
            checked={newModel.noAuth}
            onChange={(noAuth) => setNewModel((current) => ({ ...current, noAuth }))}
            ariaLabel="Guest access for this model"
          />

          <div className="space-y-2">
            <Label className="text-muted-foreground">Flags</Label>
            <ModelFlags
              draft={{
                thinking: newModel.thinking,
                vision: newModel.vision,
                stealth: newModel.stealth,
                privacyWarning: newModel.privacyWarning,
                legacy: newModel.legacy,
                isNew: newModel.isNew,
              }}
              onChange={(key, value) => setNewModel((current) => ({ ...current, [key]: value }))}
            />
          </div>
        </div>
      </AdminModal>

      <ModelEditModal
        model={editing}
        endpoints={snapshot.endpoints}
        companies={snapshot.availableCompanies}
        open={editing !== null}
        onClose={() => setEditing(null)}
        onSaved={onSaved}
        onRequestDelete={(m) => {
          setEditing(null);
          setDeletePrompt({ mode: "single", item: m });
        }}
      />

      <ConfirmModal
        open={deletePrompt !== null}
        onClose={() => setDeletePrompt(null)}
        title={
          deletePrompt?.mode === "bulk"
            ? deletePrompt.ids.length === 1
              ? "Delete model?"
              : `Delete ${deletePrompt.ids.length} models?`
            : "Delete model?"
        }
        message={
          deletePrompt?.mode === "single"
            ? `Remove “${deletePrompt.item.displayName || deletePrompt.item.modelId}” from the catalog? This cannot be undone.`
            : deletePrompt?.mode === "bulk"
              ? "These models will be removed from the catalog. This cannot be undone."
              : ""
        }
        confirmLabel="Delete"
        destructive
        isLoading={isDeleting}
        onConfirm={executeModelDelete}
      />
    </div>
  );
}

export function AdminPanel() {
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("general");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function loadSnapshot(showSpinner = true) {
    try {
      if (showSpinner) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }

      const response = await fetch("/api/admin/config", {
        cache: "no-store",
      });

      await ensureOk(response, "Failed to load admin configuration");

      const data = (await response.json()) as AdminSnapshot;
      setSnapshot(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load admin configuration");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    void loadSnapshot();
  }, []);

  const activeTabConfig = useMemo(
    () => ADMIN_TABS.find((tab) => tab.key === activeTab) || ADMIN_TABS[0],
    [activeTab]
  );

  if (isLoading || !snapshot) {
    return (
      <div className="flex flex-1 min-h-0 items-center justify-center overflow-y-auto p-8">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card/70 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading admin configuration…
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-background">
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground tracking-tight">Admin</h1>
            <p className="mt-1 text-sm text-muted-foreground max-w-xl">
              {snapshot.useLegacyConfig
                ? "Runtime settings are loaded from teichat.yml. General, endpoints, and models are view-only here."
                : "Configure this instance without editing files."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadSnapshot(false)}
            disabled={isRefreshing}
            className="shrink-0 self-start"
          >
            <RefreshCw className={cn("mr-2 h-4 w-4", isRefreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>

        <div className="mt-8 border-b border-border/40">
          <nav className="flex gap-0 overflow-x-auto" aria-label="Admin sections">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors",
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        <p className="mt-3 text-sm text-muted-foreground">{activeTabConfig.description}</p>

        {snapshot.useLegacyConfig ? (
          <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
            <p className="font-medium">Legacy file configuration</p>
            <p className="mt-1 text-muted-foreground">
              <code className="text-xs">USE_LEGACY_CONFIG</code> is enabled. Edit{" "}
              <code className="text-xs">teichat.yml</code> and restart the app to change providers, models, and
              feature toggles. User accounts can still be managed on the Users tab.
            </p>
          </div>
        ) : null}

        <Card className="mt-6 border-border/40 bg-card/40 shadow-none">
          <CardContent className="p-5 md:p-6">
            {activeTab === "general" && (
              <GeneralTab
                snapshot={snapshot}
                onSaved={() => loadSnapshot(false)}
                readOnly={snapshot.useLegacyConfig}
              />
            )}
            {activeTab === "users" && <UsersTab snapshot={snapshot} onSaved={() => loadSnapshot(false)} />}
            {activeTab === "endpoints" && (
              <EndpointsTab
                snapshot={snapshot}
                onSaved={() => loadSnapshot(false)}
                readOnly={snapshot.useLegacyConfig}
              />
            )}
            {activeTab === "models" && (
              <ModelsTab
                snapshot={snapshot}
                onSaved={() => loadSnapshot(false)}
                readOnly={snapshot.useLegacyConfig}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
