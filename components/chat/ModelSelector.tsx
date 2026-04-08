"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { filterLegacyModels } from "@/lib/model-visibility";
import type { ModelInfo } from "@/hooks/useModels";
import {
  ChevronDown,
  Search,
  Brain,
  Globe,
  Terminal,
  ImageIcon,
  Lock,
  EyeOff,
} from "lucide-react";

export type ThinkingEffort = "low" | "medium" | "high";

interface GroupedModels {
  [company: string]: ModelInfo[];
}

interface CompanySection {
  company: string;
  models: ModelInfo[];
}

interface ModelSelectorProps {
  models: ModelInfo[];
  companyOrder?: string[];
  isLoading?: boolean;
  selectedModel: string;
  onModelChange: (modelId: string) => void;
  thinkingEffort?: ThinkingEffort;
  onThinkingEffortChange?: (effort: ThinkingEffort) => void;
  searchEnabled?: boolean;
  onSearchEnabledChange?: (enabled: boolean) => void;
  codeExecutionEnabled?: boolean;
  onCodeExecutionEnabledChange?: (enabled: boolean) => void;
  showLegacyModels?: boolean;
  isAuthenticated?: boolean;
  onAuthRequired?: (feature: "search" | "code") => void;
}

interface DropdownPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const DESKTOP_DROPDOWN_WIDTH = 420;
const DESKTOP_DROPDOWN_MAX_HEIGHT = 480;
const VIEWPORT_PADDING = 16;
const DROPDOWN_OFFSET = 8;
const DROPDOWN_CHROME_HEIGHT = 80;

const badgeBase =
  "inline-flex items-center gap-0.5 rounded border font-medium tabular-nums";

function ModelCapabilityBadges({
  m,
  showLogin,
}: {
  m: ModelInfo["model"];
  showLogin?: boolean;
}) {
  const text = "text-[9px] px-1 py-0.5 leading-tight";
  const iconClass = "w-2.5 h-2.5";

  return (
    <>
      {m.new && (
        <span
          className={cn(
            badgeBase,
            text,
            "border-sky-400/25 bg-sky-500/15 text-sky-200 uppercase tracking-wide"
          )}
          title="Recently added"
        >
          new
        </span>
      )}
      {m.thinking && (
        <span
          className={cn(
            badgeBase,
            text,
            "border-purple-400/25 bg-purple-500/12 text-purple-200"
          )}
          title="Supports extended reasoning / chain-of-thought style responses"
        >
          <Brain className={iconClass} aria-hidden />
          <span>Reasoning</span>
        </span>
      )}
      {m.vision && (
        <span
          className={cn(
            badgeBase,
            text,
            "border-emerald-400/25 bg-emerald-500/12 text-emerald-200"
          )}
          title="Accepts images and other visual input"
        >
          <ImageIcon className={iconClass} aria-hidden />
          <span>Vision</span>
        </span>
      )}
      {m.stealth && (
        <span
          className={cn(
            badgeBase,
            text,
            "border-zinc-400/25 bg-zinc-500/12 text-zinc-200"
          )}
          title="Uses a privacy-focused or non-training route where configured"
        >
          <EyeOff className={iconClass} aria-hidden />
          <span>Stealth</span>
        </span>
      )}
      {showLogin && (
        <span
          className={cn(
            badgeBase,
            text,
            "border-white/15 bg-white/[0.08] text-white/60"
          )}
        >
          <Lock className={iconClass} aria-hidden />
          <span>Login</span>
        </span>
      )}
    </>
  );
}

function modelShowsCapabilityBadges(m: ModelInfo["model"], showLogin?: boolean) {
  return !!(
    m.new ||
    m.thinking ||
    m.vision ||
    m.stealth ||
    showLogin
  );
}

// Helper to get model description
const getModelDescription = (model: ModelInfo) => {
  return model.model.description || `via ${model.endpoint}`;
};

const groupModelsByCompany = (models: ModelInfo[], companyOrder: string[]) => {
  const groups: GroupedModels = {};
  for (const model of models) {
    const company = model.model.company || "Other";
    if (!groups[company]) {
      groups[company] = [];
    }
    groups[company].push(model);
  }

  const configuredOrder = new Map(companyOrder.map((company, index) => [company, index]));
  const sortedCompanies = Object.keys(groups).sort((a, b) => {
    const aConfiguredIndex = configuredOrder.get(a);
    const bConfiguredIndex = configuredOrder.get(b);

    if (aConfiguredIndex !== undefined && bConfiguredIndex !== undefined) {
      return aConfiguredIndex - bConfiguredIndex;
    }
    if (aConfiguredIndex !== undefined) return -1;
    if (bConfiguredIndex !== undefined) return 1;
    if (a === "Other") return 1;
    if (b === "Other") return -1;
    return a.localeCompare(b);
  });

  const sortedGroups: GroupedModels = {};
  for (const company of sortedCompanies) {
    sortedGroups[company] = groups[company];
  }

  return sortedGroups;
};

const buildCompanySections = (models: ModelInfo[], companyOrder: string[]): CompanySection[] => {
  const groupedModels = groupModelsByCompany(models, companyOrder);

  return Object.entries(groupedModels).map(([company, companyModels]) => {
    const primary = companyModels.filter((model) => model.model.legacy !== true);
    const legacy = companyModels.filter((model) => model.model.legacy === true);
    return { company, models: [...primary, ...legacy] };
  });
};

export function ModelSelector({
  models,
  companyOrder = [],
  isLoading = false,
  selectedModel,
  onModelChange,
  thinkingEffort,
  onThinkingEffortChange,
  searchEnabled,
  onSearchEnabledChange,
  codeExecutionEnabled,
  onCodeExecutionEnabledChange,
  showLegacyModels = false,
  isAuthenticated = false,
  onAuthRequired,
}: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close dropdown on window resize to fix stuck mobile mode
  useEffect(() => {
    const handleResize = () => {
      if (isOpen) {
        setIsOpen(false);
        setSearchQuery(""); // Also clear search query
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen]);

  const selectedModelData = models.find((m) => m.model.id === selectedModel);
  const isThinkingModel = selectedModelData?.model.thinking === true;

  // Filter models based on search query
  const filteredModels = useMemo(() => {
    const visibleModels = filterLegacyModels(models, showLegacyModels);
    if (!searchQuery) return visibleModels;
    const query = searchQuery.toLowerCase();
    return visibleModels.filter(
      (m) =>
        m.model.display_name.toLowerCase().includes(query) ||
        m.model.id.toLowerCase().includes(query) ||
        m.endpoint.toLowerCase().includes(query) ||
        (m.model.company?.toLowerCase().includes(query))
    );
  }, [models, searchQuery, showLegacyModels]);

  const companySections = useMemo(
    () => buildCompanySections(filteredModels, companyOrder),
    [companyOrder, filteredModels]
  );

  const handleClose = () => {
    setIsOpen(false);
    setSearchQuery("");
    setDropdownPosition(null);
  };

  const calculateDropdownPosition = (): DropdownPosition | null => {
    if (!buttonRef.current || window.innerWidth < 640) {
      return null;
    }

    const rect = buttonRef.current.getBoundingClientRect();
    const width = Math.min(DESKTOP_DROPDOWN_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2);
    const left = Math.min(
      Math.max(rect.left, VIEWPORT_PADDING),
      window.innerWidth - width - VIEWPORT_PADDING
    );

    const availableAbove = rect.top - VIEWPORT_PADDING - DROPDOWN_OFFSET;
    const availableBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING - DROPDOWN_OFFSET;
    const openAbove = availableAbove >= availableBelow;
    const availableHeight = openAbove ? availableAbove : availableBelow;
    const maxHeight = Math.max(0, Math.min(DESKTOP_DROPDOWN_MAX_HEIGHT, availableHeight));

    if (openAbove) {
      return {
        bottom: window.innerHeight - rect.top + DROPDOWN_OFFSET,
        left,
        width,
        maxHeight,
      };
    }

    return {
      top: rect.bottom + DROPDOWN_OFFSET,
      left,
      width,
      maxHeight,
    };
  };

  const handleOpen = () => {
    setDropdownPosition(calculateDropdownPosition());
    setIsOpen(true);
  };

  const handleModelSelect = (modelId: string) => {
    onModelChange(modelId);
    handleClose();
  };

  const renderModelButton = (model: ModelInfo) => {
    const modelKey = `${model.endpoint}-${model.model.id}`;
    const isSelected = selectedModel === model.model.id;
    const isLocked = !isAuthenticated && !model.model.noAuth;
    const hasCapabilityBadges = modelShowsCapabilityBadges(model.model, isLocked);

    return (
      <button
        type="button"
        key={modelKey}
        onClick={() => {
          if (isLocked) {
            return;
          }
          handleModelSelect(model.model.id);
        }}
        disabled={isLocked}
        className={cn(
          "w-full text-left px-3 py-3 sm:py-2.5 mx-1 rounded-lg transition-colors group active:bg-white/10",
          "hover:bg-white/[0.07]",
          isSelected && "bg-white/[0.05]",
          isLocked && "cursor-not-allowed opacity-45 hover:bg-transparent"
        )}
        style={{ width: "calc(100% - 8px)" }}
      >
        <div className="flex items-center gap-3">
          {model.model.company_logo ? (
            <img
              src={model.model.company_logo}
              alt={model.model.company || ""}
              className="w-6 h-6 sm:w-5 sm:h-5 rounded-md object-contain flex-shrink-0"
            />
          ) : (
            <div className="w-6 h-6 sm:w-5 sm:h-5 rounded-md bg-white/10 flex items-center justify-center flex-shrink-0">
              <span className="text-[10px] text-white/50 font-medium">
                {(model.model.company || "O").charAt(0).toUpperCase()}
              </span>
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <div
                className={cn(
                  "font-medium text-sm transition-colors",
                  model.model.legacy
                    ? isSelected
                      ? "text-amber-100"
                      : "text-amber-200/90 group-hover:text-amber-100"
                    : isSelected
                      ? "text-white"
                      : "text-white/80 group-hover:text-white"
                )}
              >
                {model.model.display_name}
              </div>
              {hasCapabilityBadges && (
                <div className="flex flex-wrap items-center gap-0.5">
                  <ModelCapabilityBadges m={model.model} showLogin={isLocked} />
                </div>
              )}
            </div>
            <p className="text-xs text-white/35 mt-0.5 truncate">
              {getModelDescription(model)}
            </p>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <div className="relative">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => isOpen ? handleClose() : handleOpen()}
          className={cn(
            "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-all duration-200",
            "bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20",
            isOpen && "bg-white/10 border-white/20 ring-1 ring-white/10"
          )}
        >
          {/* Company logo in button */}
          {selectedModelData?.model.company_logo ? (
            <img 
              src={selectedModelData.model.company_logo} 
              alt={selectedModelData.model.company || ""}
              className="w-4 h-4 rounded-sm object-contain flex-shrink-0"
            />
          ) : selectedModelData ? (
            <div className="w-4 h-4 rounded-sm bg-white/10 flex items-center justify-center flex-shrink-0">
              <span className="text-[9px] text-white/50 font-medium">
                {(selectedModelData.model.company || "O").charAt(0).toUpperCase()}
              </span>
            </div>
          ) : null}
          <span
            className={cn(
              "font-medium max-w-[160px] sm:max-w-[220px] truncate",
              selectedModelData?.model.legacy ? "text-amber-200" : "text-foreground"
            )}
          >
            {isLoading
              ? "Loading..."
              : selectedModelData
              ? selectedModelData.model.display_name
              : "Select Model"}
          </span>
          <ChevronDown className={cn(
            "w-3.5 h-3.5 text-muted-foreground transition-transform duration-200",
            isOpen && "rotate-180"
          )} />
        </button>

      {isOpen && createPortal(
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40"
            onClick={handleClose}
          />

          {/* Dropdown - mobile: full width bottom sheet, desktop: dropdown above */}
          <div
            className="fixed inset-x-0 sm:inset-x-auto bottom-0 w-full sm:w-[420px] bg-[#111114] border border-white/10 rounded-t-2xl sm:rounded-xl shadow-2xl shadow-black/50 z-50 max-h-[70vh] sm:max-h-[480px] overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-bottom-2 duration-200"
            style={dropdownPosition ? {
              top: dropdownPosition.top !== undefined ? `${dropdownPosition.top}px` : "auto",
              bottom: dropdownPosition.bottom !== undefined ? `${dropdownPosition.bottom}px` : "auto",
              left: `${dropdownPosition.left}px`,
              width: `${dropdownPosition.width}px`,
              maxHeight: `${dropdownPosition.maxHeight}px`,
            } : undefined}
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden flex justify-center py-3 border-b border-white/5">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            {/* Search Header */}
            <div className="p-3 border-b border-white/5">
              <div className="relative flex items-center">
                <Search className="absolute left-3 w-4 h-4 text-white/30" />
                <input
                  type="text"
                  placeholder="Search models..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 sm:py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-white placeholder:text-white/30 focus:outline-none focus:bg-white/[0.07] focus:border-white/20 transition-colors"
                  onClick={(e) => e.stopPropagation()}
                  autoFocus
                />
              </div>
            </div>

            {/* Models List */}
            <div
              className="overflow-y-auto max-h-[calc(70vh-120px)] sm:max-h-[400px] py-1 overscroll-contain"
              style={dropdownPosition ? {
                maxHeight: `${Math.max(0, dropdownPosition.maxHeight - DROPDOWN_CHROME_HEIGHT)}px`,
              } : undefined}
            >
              {companySections.length === 0 ? (
                <div className="p-8 text-center text-white/40 text-sm">
                  No models found
                </div>
              ) : (
                <>
                  {companySections.map(({ company, models: companyModels }, index) => (
                    <div key={company}>
                      {index > 0 && (
                        <div className="mx-3 my-2 border-t border-white/10" />
                      )}
                      <div className="px-3 py-2">
                        <span className="text-xs font-medium text-white/40 uppercase tracking-wider">
                          {company}
                        </span>
                      </div>

                      {companyModels.map(renderModelButton)}
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Safe area padding for mobile */}
            <div className="sm:hidden h-safe-area-bottom" />
          </div>
        </>,
        document.body
      )}
      </div>

      {/* Search Toggle Button */}
      {searchEnabled !== undefined && onSearchEnabledChange && (
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              onAuthRequired?.("search");
              return;
            }
            onSearchEnabledChange(!searchEnabled);
          }}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-all duration-200 border",
            searchEnabled
              ? "bg-blue-500/15 border-blue-500/30 text-blue-300 hover:bg-blue-500/20"
              : "bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10 hover:border-white/20"
          )}
          title={searchEnabled ? "Search enabled" : "Search disabled"}
        >
          <Globe className={cn(
            "w-3.5 h-3.5 transition-colors",
            searchEnabled ? "text-blue-400" : "text-muted-foreground"
          )} />
          <span className="text-xs font-medium">Search</span>
        </button>
      )}

      {codeExecutionEnabled !== undefined && onCodeExecutionEnabledChange && (
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              onAuthRequired?.("code");
              return;
            }
            onCodeExecutionEnabledChange(!codeExecutionEnabled);
          }}
          className={cn(
            "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-all duration-200 border",
            codeExecutionEnabled
              ? "bg-amber-500/15 border-amber-500/35 text-amber-200/90 hover:bg-amber-500/20"
              : "bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10 hover:border-white/20"
          )}
          title={codeExecutionEnabled ? "Code execution enabled" : "Code execution disabled"}
        >
          <Terminal
            className={cn(
              "w-3.5 h-3.5 transition-colors",
              codeExecutionEnabled ? "text-amber-400" : "text-muted-foreground"
            )}
          />
          <span className="text-xs font-medium">Code</span>
        </button>
      )}

      {/* Thinking Effort Selector - only shown for thinking models */}
      {isThinkingModel && thinkingEffort && onThinkingEffortChange && (
        <div className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20">
          <Brain className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-purple-400 flex-shrink-0" />
          <div className="flex items-center gap-0.5">
            {(["low", "medium", "high"] as const).map((effort) => (
              <button
                type="button"
                key={effort}
                onClick={() => onThinkingEffortChange(effort)}
                className={cn(
                  "px-1.5 sm:px-2 py-1 sm:py-0.5 text-[10px] sm:text-xs rounded-md transition-all duration-150 capitalize",
                  thinkingEffort === effort
                    ? "bg-purple-500/25 text-purple-200 font-medium shadow-sm"
                    : "text-purple-300/60 hover:text-purple-200 hover:bg-purple-500/10"
                )}
              >
                {effort}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
