import { useCallback, useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import type {
  AccountItem,
  MonitoringStatusResponse,
  NavPage,
  OverviewAnalyticsResponse,
  ReelItem,
  ReelSearchParams,
  ToastMessage,
} from "./types";
import { api } from "./services/api";
import { Sidebar } from "./components/layout/Sidebar";
import { TopNav } from "./components/layout/TopNav";
import { ToastContainer } from "./components/ui/ToastContainer";
import { AddAccountModal } from "./components/modals/AddAccountModal";
import { ReelDetailModal } from "./components/modals/ReelDetailModal";
import { OverviewPage } from "./pages/OverviewPage";
import { InstagramAccountsPage } from "./pages/InstagramAccountsPage";
import { ReelLibraryPage } from "./pages/ReelLibraryPage";
import { CustomSearchPage } from "./pages/CustomSearchPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { SettingsPage } from "./pages/SettingsPage";

const PAGE_TITLES: Record<NavPage, string> = {
  overview: "Overview",
  accounts: "Instagram Accounts",
  library: "Reel Library",
  search: "Custom Search",
  analytics: "Analytics",
  integrations: "Export & Integrations",
  settings: "Settings",
};

const DEFAULT_ACTIVE_FILTERS: ReelSearchParams = {
  accounts: [],
  date_preset: "all",
  start_date: "",
  end_date: "",
  min_likes: "",
  max_likes: "",
  min_comments: "",
  max_comments: "",
  min_views: "",
  max_views: "",
  q: "",
  has_video: false,
  has_views: false,
  sort_by: "newest",
  page: 1,
  page_size: 24,
};

export function App() {
  const [activePage, setActivePage] = useState<NavPage>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [inspectedReel, setInspectedReel] = useState<ReelItem | null>(null);

  const [backendOnline, setBackendOnline] = useState(true);
  const [monitoring, setMonitoring] = useState<MonitoringStatusResponse | null>(null);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);

  const [overview, setOverview] = useState<OverviewAnalyticsResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [selectedShortcodes, setSelectedShortcodes] = useState<string[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [activeSearchFilters, setActiveSearchFilters] =
    useState<ReelSearchParams>(DEFAULT_ACTIVE_FILTERS);
  const [collectingUsers, setCollectingUsers] = useState<Record<string, boolean>>({});
  const [collectingAll, setCollectingAll] = useState(false);

  const [externalAccountFilter, setExternalAccountFilter] = useState<string[] | null>(null);
  const [externalQueryFilter, setExternalQueryFilter] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const [, mon] = await Promise.all([
        api.getHealth(),
        api.getMonitoringStatus(),
      ]);
      setBackendOnline(true);
      setMonitoring(mon);
      setCollectingAll(mon.collection_in_progress);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  const refreshAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const list = await api.getAccounts();
      setAccounts(list);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const refreshOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await api.getOverviewAnalytics();
      setOverview(data);
      setBackendOnline(true);
    } catch (err) {
      setOverviewError(
        err instanceof Error ? err.message : "Failed to connect to backend API."
      );
      setBackendOnline(false);
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const prevInProgressRef = useRef<boolean>(false);

  const refreshAllData = useCallback(async () => {
    await Promise.all([refreshStatus(), refreshAccounts(), refreshOverview()]);
  }, [refreshStatus, refreshAccounts, refreshOverview]);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  const hasActiveAccountJobs = accounts.some(
    (a) =>
      a.last_collection_status === "queued" ||
      a.last_collection_status === "collecting"
  );
  const isBusy = Boolean(monitoring?.collection_in_progress || hasActiveAccountJobs);

  useEffect(() => {
    if (prevInProgressRef.current && !isBusy) {
      refreshAccounts();
      refreshOverview();
    }
    prevInProgressRef.current = isBusy;
  }, [isBusy, refreshAccounts, refreshOverview]);

  useEffect(() => {
    const intervalMs = isBusy ? 2500 : 15000;
    const timer = setInterval(() => {
      refreshStatus();
      if (isBusy) {
        refreshAccounts();
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isBusy, refreshStatus, refreshAccounts]);

  const handleCollectAccount = async (username: string) => {
    setCollectingUsers((prev) => ({ ...prev, [username]: true }));
    try {
      const res = await api.collectAccount(username);
      if (res.status === "already_running") {
        pushToast({
          type: "info",
          title: `Collection already active for @${username}`,
          description: res.message,
        });
      } else {
        pushToast({
          type: "info",
          title: `Collection queued for @${username}`,
          description: "Status will update automatically when finished.",
        });
      }
      await Promise.all([refreshAccounts(), refreshStatus()]);
    } catch (err) {
      pushToast({
        type: "error",
        title: `Failed to queue @${username}`,
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setCollectingUsers((prev) => ({ ...prev, [username]: false }));
    }
  };

  const handleAccountAdded = async (_username: string) => {
    pushToast({
      type: "success",
      title: "Account added successfully. Automatic collection has been queued.",
    });
    await Promise.all([refreshAccounts(), refreshOverview(), refreshStatus()]);
  };

  const handleToggleAccountActive = async (account: AccountItem) => {
    try {
      const updated = await api.updateAccount(account.username, !account.active);
      setAccounts((prev) =>
        prev.map((a) => (a.username === updated.username ? updated : a))
      );
      pushToast({
        type: "info",
        title: `@${updated.username} ${updated.active ? "activated" : "paused"}`,
      });
      refreshOverview();
    } catch (err) {
      pushToast({
        type: "error",
        title: "Could not update account",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDeleteAccount = async (
    username: string,
    deleteReels = true
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.deleteAccount(username, deleteReels);
      if (inspectedReel && inspectedReel.username.toLowerCase() === username.toLowerCase()) {
        setInspectedReel(null);
      }
      if (res.deleted_sheet_shortcodes && res.deleted_sheet_shortcodes.length > 0) {
        const deletedSet = new Set(res.deleted_sheet_shortcodes);
        setSelectedShortcodes((prev) => prev.filter((c) => !deletedSet.has(c)));
      }
      setDataVersion((v) => v + 1);
      pushToast({
        type: "success",
        title: `Deleted @${username}`,
        description: res.message,
      });
      await Promise.all([refreshAccounts(), refreshOverview(), refreshStatus()]);
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not delete account.";
      pushToast({
        type: "error",
        title: `Failed to delete @${username}`,
        description: msg,
      });
      return { ok: false, error: msg };
    }
  };

  const handleCollectAll = async () => {
    try {
      const res = await api.collectAll();
      if (res.status === "queued") {
        setCollectingAll(true);
        pushToast({
          type: "info",
          title: `Queued ${res.queued_count} active account(s)`,
          description: res.message,
        });
      } else {
        pushToast({
          type: "info",
          title:
            res.status === "already_running"
              ? "Active accounts already queued"
              : "No active accounts to collect",
          description: res.message,
        });
      }
      await Promise.all([refreshAccounts(), refreshStatus()]);
    } catch (err) {
      pushToast({
        type: "error",
        title: "Failed to queue collection",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleSyncAllToSheets = async () => {
    try {
      const res = await api.syncAllToGoogleSheets();
      if (res.status !== "success") {
        throw new Error(res.message || "Google Sheets sync did not succeed.");
      }
      pushToast({
        type: "success",
        title: `Synced ${res.total_processed} Reel(s) to Google Sheets`,
        description: res.message,
      });
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : "Could not reach backend API.";
      pushToast({
        type: "error",
        title: detail,
      });
    }
  };

  const handleExportFilteredToSheets = async (filters: ReelSearchParams) => {
    try {
      const res = await api.exportFilteredToGoogleSheets(filters);
      if (res.status !== "success") {
        throw new Error(res.message || "Filtered Google Sheets export did not succeed.");
      }
      pushToast({
        type: "success",
        title: `Exported ${res.total_processed} filtered Reel(s)`,
        description: res.message,
      });
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : "Could not reach backend API.";
      pushToast({
        type: "error",
        title: detail,
      });
    }
  };

  const exportSelectedToSheetsWithOutcome = async (
    shortcodes: string[]
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await api.exportSelectedToGoogleSheets(shortcodes);
      if (res.status !== "success") {
        const errMsg = res.message || "Google Sheets export did not succeed.";
        pushToast({
          type: "error",
          title: errMsg,
        });
        return { ok: false, message: errMsg };
      }
      pushToast({
        type: "success",
        title: `Synced ${res.total_processed} Reel(s) to Google Sheets`,
        description: res.message,
      });
      return { ok: true, message: res.message };
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : "Could not reach backend API.";
      pushToast({
        type: "error",
        title: detail,
      });
      return { ok: false, message: detail };
    }
  };

  const handleExportSelectedToSheets = async (shortcodes: string[]) => {
    await exportSelectedToSheetsWithOutcome(shortcodes);
  };

  const toggleSelectReel = (shortcode: string) => {
    setSelectedShortcodes((prev) =>
      prev.includes(shortcode)
        ? prev.filter((s) => s !== shortcode)
        : [...prev, shortcode]
    );
  };

  const handleQuickSearch = (query: string) => {
    setExternalAccountFilter([]);
    setExternalQueryFilter(query);
    setActivePage("search");
  };

  const handleViewAccountReels = (username: string) => {
    setExternalAccountFilter([username]);
    setExternalQueryFilter("");
    setActivePage("search");
  };

  const handleCopyCaption = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ type: "success", title: "Caption copied to clipboard" });
    } catch {
      pushToast({ type: "error", title: "Clipboard permission denied" });
    }
  };

  const totalReelsCount = overview?.summary?.total_reels ?? 0;

  return (
    <div className="flex min-h-screen bg-[#060A13] text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        accountCount={accounts.length}
        reelCount={totalReelsCount}
        selectedCount={selectedShortcodes.length}
        monitoring={monitoring}
        backendOnline={backendOnline}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenAddAccount={() => setAddAccountOpen(true)}
          onQuickSearch={handleQuickSearch}
          onNavigate={setActivePage}
          backendOnline={backendOnline}
          monitoring={monitoring}
          pageTitle={PAGE_TITLES[activePage]}
        />

        {!backendOnline && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-950/50 px-4 py-3 text-xs text-rose-200 sm:mx-6">
            <div className="flex items-center gap-2.5">
              <WifiOff className="h-4 w-4 shrink-0 text-rose-400" />
              <span>
                Cannot connect to the FastAPI backend. Start uvicorn on port 8000 and click Retry.
              </span>
            </div>
            <button
              type="button"
              onClick={refreshAllData}
              className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-semibold text-white hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6">
          {activePage === "overview" && (
            <OverviewPage
              data={overview}
              loading={overviewLoading}
              error={overviewError}
              onRefresh={refreshOverview}
              onNavigate={setActivePage}
              onOpenAddAccount={() => setAddAccountOpen(true)}
              onOpenReel={setInspectedReel}
              onCollectAll={handleCollectAll}
              collectingAll={collectingAll}
            />
          )}

          {activePage === "accounts" && (
            <InstagramAccountsPage
              accounts={accounts}
              loading={accountsLoading}
              monitoring={monitoring}
              onOpenAddAccount={() => setAddAccountOpen(true)}
              onToggleActive={handleToggleAccountActive}
              onCollectAccount={handleCollectAccount}
              onCollectAll={handleCollectAll}
              onDeleteAccount={handleDeleteAccount}
              onViewAccountReels={handleViewAccountReels}
              collectingUsers={collectingUsers}
              collectingAll={isBusy || collectingAll}
            />
          )}

          {activePage === "library" && (
            <ReelLibraryPage
              key={`library-${dataVersion}`}
              selectedShortcodes={selectedShortcodes}
              onToggleSelect={toggleSelectReel}
              onSelectMany={setSelectedShortcodes}
              onClearSelection={() => setSelectedShortcodes([])}
              onOpenReel={setInspectedReel}
              onExportSelectedToSheets={handleExportSelectedToSheets}
            />
          )}

          {activePage === "search" && (
            <CustomSearchPage
              key={`search-${dataVersion}`}
              accounts={accounts}
              selectedShortcodes={selectedShortcodes}
              onToggleSelect={toggleSelectReel}
              onSelectMany={setSelectedShortcodes}
              onClearSelection={() => setSelectedShortcodes([])}
              onOpenReel={setInspectedReel}
              onOpenAddAccount={() => setAddAccountOpen(true)}
              onExportSelectedToSheets={handleExportSelectedToSheets}
              onExportFilteredToSheets={handleExportFilteredToSheets}
              onAppliedFiltersChange={setActiveSearchFilters}
              externalAccountFilter={externalAccountFilter}
              externalQueryFilter={externalQueryFilter}
              onConsumeExternalFilters={() => {
                setExternalAccountFilter(null);
                setExternalQueryFilter(null);
              }}
            />
          )}

          {activePage === "analytics" && (
            <AnalyticsPage
              key={`analytics-${dataVersion}`}
              accounts={accounts}
              onOpenReel={setInspectedReel}
            />
          )}

          {activePage === "integrations" && (
            <IntegrationsPage
              key={`integrations-${dataVersion}`}
              selectedShortcodes={selectedShortcodes}
              activeFilters={activeSearchFilters}
              onToggleSelect={toggleSelectReel}
              onSelectMany={setSelectedShortcodes}
              onClearSelection={() => setSelectedShortcodes([])}
              onSyncAllToSheets={handleSyncAllToSheets}
              onExportFilteredToSheets={handleExportFilteredToSheets}
              onExportSelectedToSheets={handleExportSelectedToSheets}
              onNavigate={setActivePage}
            />
          )}

          {activePage === "settings" && (
            <SettingsPage
              backendOnline={backendOnline}
              monitoring={monitoring}
              onRefreshStatus={refreshStatus}
              onOrphansCleaned={async (msg) => {
                setDataVersion((v) => v + 1);
                pushToast({
                  type: "success",
                  title: "Orphan cleanup complete",
                  description: msg,
                });
                await Promise.all([refreshAccounts(), refreshOverview(), refreshStatus()]);
              }}
            />
          )}
        </main>
      </div>

      <AddAccountModal
        isOpen={addAccountOpen}
        onClose={() => setAddAccountOpen(false)}
        onSuccess={handleAccountAdded}
      />

      <ReelDetailModal
        reel={inspectedReel}
        onClose={() => setInspectedReel(null)}
        onExportToSheets={exportSelectedToSheetsWithOutcome}
        onCopyCaption={handleCopyCaption}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
