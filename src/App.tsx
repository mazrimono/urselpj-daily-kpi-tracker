import { useState, useEffect, useRef, lazy, Suspense, useCallback } from 'react';
import {
  ClipboardList,
  LayoutGrid,
  CalendarRange,
  Cloud,
  CloudOff,
  LogOut,
  ShieldCheck,
  Store,
  KeyRound,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  OUTLETS,
  MAIN_KPI_KEYS,
  createEmptyRecord,
  calcRecordTotals,
  type AuthSession,
  type OutletDayRecord,
} from './types/kpi';
import {
  getTodayDateKey,
  getYesterdayDateKey,
  getMonthKeyFromDate,
  getDaysInMonth,
  isLastDayOfMonth,
  isMondayDateKey,
  isOutletClosedDay,
  formatDisplayDate,
  formatShortWeekday,
  formatTimeNow,
} from './lib/dateUtils';
import {
  subscribeDateRecords,
  subscribeOutletRecord,
  fetchDateRecordsOnce,
  fetchOutletRecordOnce,
  fetchMonthRecordsOnce,
  fetchOutletMonthRecordsOnce,
  findLastOpenDayTargets,
  clearAllClosedDayTargets,
  saveOutletRecord,
  type SaveRecordResult,
} from './lib/storage';
import { PinGateModal } from './components/PinGateModal';

const OutletTrackerTab = lazy(() =>
  import('./components/OutletTrackerTab').then((m) => ({ default: m.OutletTrackerTab }))
);
const RegionalDashboardTab = lazy(() =>
  import('./components/RegionalDashboardTab').then((m) => ({ default: m.RegionalDashboardTab }))
);
const MonthlyMtdTab = lazy(() =>
  import('./components/MonthlyMtdTab').then((m) => ({ default: m.MonthlyMtdTab }))
);
const FirebaseConfigModal = lazy(() =>
  import('./components/FirebaseConfigModal').then((m) => ({ default: m.FirebaseConfigModal }))
);
const PinReferenceModal = lazy(() =>
  import('./components/PinReferenceModal').then((m) => ({ default: m.PinReferenceModal }))
);
const AiAssistantDrawer = lazy(() =>
  import('./components/AiAssistantDrawer').then((m) => ({ default: m.AiAssistantDrawer }))
);

const SESSION_KEY = 'urselpj_auth_session_v1';

const TabLoader = () => (
  <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-500">
    <Loader2 className="w-6 h-6 animate-spin text-[#0052CC]" />
    <span className="text-xs font-bold">Loading dashboard...</span>
  </div>
);

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<'tracker' | 'regional' | 'monthly'>(() =>
    session?.role === 'regional_admin' ? 'regional' : 'tracker'
  );
  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    () => session?.outletId || 'kajang'
  );
  const [dateKey, setDateKey] = useState<string>(() => getTodayDateKey());
  const yesterdayDateKey = getYesterdayDateKey(dateKey);

  const [recordsByOutlet, setRecordsByOutlet] = useState<Record<string, OutletDayRecord>>({});
  const [yesterdayRecordsByOutlet, setYesterdayRecordsByOutlet] = useState<
    Record<string, OutletDayRecord>
  >({});
  const [activeOutletRecord, setActiveOutletRecord] = useState<OutletDayRecord | null>(null);
  const [yesterdayOutletRecord, setYesterdayOutletRecord] = useState<OutletDayRecord | null>(null);
  const [monthRecordsByDate, setMonthRecordsByDate] = useState<
    Record<string, Record<string, OutletDayRecord>>
  >({});
  const [outletMonthRecordsByDate, setOutletMonthRecordsByDate] = useState<
    Record<string, OutletDayRecord>
  >({});

  const [syncMode, setSyncMode] = useState<'firebase' | 'local'>('local');
  const [syncVersion, setSyncVersion] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [fbModalOpen, setFbModalOpen] = useState(false);
  const [pinRefModalOpen, setPinRefModalOpen] = useState(false);
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);

  // Debounce refs for smooth rapid +1/-1 tapping without spamming Firestore
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRecordRef = useRef<OutletDayRecord | null>(null);
  // Tracks `${dateKey}_${outletId}` pairs already checked for auto-fill this session
  const autoFillCheckedRef = useRef<Set<string>>(new Set());

  const autoFillOpenOutletIfEmpty = useCallback(
    async (rec: OutletDayRecord, force = false): Promise<boolean> => {
      if (isOutletClosedDay(rec.outletId, rec.dateKey)) return false;
      if (rec.eodStatus === 'declared') return false;
      if (calcRecordTotals(rec).totalTarget > 0) return false;

      const key = `${rec.dateKey}_${rec.outletId}`;
      if (!force && autoFillCheckedRef.current.has(key)) return false;
      autoFillCheckedRef.current.add(key);

      // Auto-trigger on Mondays OR whenever yesterday had 0 targets (closed day / public holiday like Christmas)
      if (!force && !isMondayDateKey(rec.dateKey)) {
        const prevKey = getYesterdayDateKey(rec.dateKey);
        const prevRec = await fetchOutletRecordOnce(rec.outletId, prevKey);
        const prevTarget = prevRec ? calcRecordTotals(prevRec).totalTarget : 0;
        if (prevTarget > 0) return false;
      }

      const found = await findLastOpenDayTargets(rec.outletId, rec.dateKey);
      if (!found || found.totalTarget <= 0) return false;

      const nextKpis = { ...rec.kpis };
      for (const k of MAIN_KPI_KEYS) {
        nextKpis[k] = { ...nextKpis[k], target: found.targets[k] };
      }

      const sourceLabel = `${formatShortWeekday(found.sourceDateKey)} ${formatDisplayDate(found.sourceDateKey)}`;
      const nextRecord: OutletDayRecord = {
        ...rec,
        kpis: nextKpis,
        auditTrail: [
          {
            id: `auto-target-${Date.now()}-${rec.outletId}`,
            timestamp: new Date().toISOString(),
            timeLabel: formatTimeNow(),
            kpiLabel: `Auto-filled Targets (${found.totalTarget})`,
            delta: 0,
            newValue: found.totalTarget,
            staffName: 'Auto-Schedule',
            actionType: 'target',
            note: `From ${sourceLabel}`,
          },
          ...rec.auditTrail,
        ],
      };

      const res = await saveOutletRecord(nextRecord);
      if (res.ok) {
        setLastSyncedAt(res.syncedAt);
        return true;
      }
      return false;
    },
    []
  );

  const handleFillOpenOutletsTargets = useCallback(
    async (outletsToFill: typeof OUTLETS): Promise<{ filledCount: number }> => {
      const results = await Promise.all(
        outletsToFill.map((outlet) => {
          const rec = recordsByOutlet[outlet.id] || createEmptyRecord(outlet.id, dateKey);
          return autoFillOpenOutletIfEmpty(rec, true);
        })
      );
      return { filledCount: results.filter(Boolean).length };
    },
    [recordsByOutlet, dateKey, autoFillOpenOutletIfEmpty]
  );

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const rec = pendingRecordRef.current;
    if (!rec) return;
    pendingRecordRef.current = null;
    setIsSaving(true);
    const result = await saveOutletRecord(rec);
    setIsSaving(false);
    if (result.ok) {
      setLastSyncedAt(result.syncedAt);
    } else {
      setSyncError(result.error || 'Failed to save changes to Firestore.');
    }
  }, []);

  // Flush any pending debounced write before switching outlet, date, or tab
  useEffect(() => {
    return () => {
      if (pendingRecordRef.current) {
        void flushPendingSave();
      }
    };
  }, [dateKey, selectedOutletId, activeTab, flushPendingSave]);

  // Automatically remove any targets previously keyed in on closed days
  // (every Sunday for all outlets, and every Saturday for KKB, Banting, and Kuala Selangor)
  const closedDayCleanupRanRef = useRef(false);
  useEffect(() => {
    if (!session || session.role !== 'regional_admin' || closedDayCleanupRanRef.current) return;
    closedDayCleanupRanRef.current = true;
    void clearAllClosedDayTargets().then(({ cleanedCount }) => {
      if (cleanedCount > 0) {
        setSyncVersion((v) => v + 1);
      }
    });
  }, [session]);

  // 1. Regional Master live listener — ONLY active when Regional Admin is viewing the Regional tab
  useEffect(() => {
    if (!session || session.role !== 'regional_admin' || activeTab !== 'regional') {
      return;
    }
    const unsub = subscribeDateRecords(
      dateKey,
      (data, mode) => {
        setRecordsByOutlet(data);
        setSyncMode(mode);
        setSyncError(null);
        // Auto-populate targets for open outlets when yesterday was closed / public holiday (or Monday)
        for (const outlet of OUTLETS) {
          if (isOutletClosedDay(outlet.id, dateKey)) continue;
          const rec = data[outlet.id] || createEmptyRecord(outlet.id, dateKey);
          if (calcRecordTotals(rec).totalTarget === 0 && rec.eodStatus !== 'declared') {
            void autoFillOpenOutletIfEmpty(rec);
          }
        }
      },
      (err) => {
        setSyncError(`Regional Firestore listener error: ${err}`);
      }
    );
    return () => unsub();
  }, [dateKey, syncVersion, session, activeTab, autoFillOpenOutletIfEmpty]);

  // 1b. Yesterday's 9-outlet data — one-time fast fetch (no idle realtime socket)
  useEffect(() => {
    if (!session || session.role !== 'regional_admin' || activeTab !== 'regional') {
      return;
    }
    let cancelled = false;
    void fetchDateRecordsOnce(yesterdayDateKey).then((data) => {
      if (!cancelled) setYesterdayRecordsByOutlet(data);
    });
    return () => {
      cancelled = true;
    };
  }, [yesterdayDateKey, syncVersion, session, activeTab]);

  // 1c. Month-end full-month 9-outlet data (for Regional Executive Summary conclusion on last day of month)
  useEffect(() => {
    if (!session || session.role !== 'regional_admin' || activeTab !== 'regional') {
      return;
    }
    if (!isLastDayOfMonth(dateKey)) {
      setMonthRecordsByDate({});
      return;
    }
    let cancelled = false;
    const monthKey = getMonthKeyFromDate(dateKey);
    const days = getDaysInMonth(monthKey);
    void fetchMonthRecordsOnce(monthKey, days).then((data) => {
      if (!cancelled) setMonthRecordsByDate(data);
    });
    return () => {
      cancelled = true;
    };
  }, [dateKey, syncVersion, session, activeTab]);

  // 2. Single-outlet live listener — ONLY active when viewing the Outlet Live Tracker tab
  useEffect(() => {
    if (!session || activeTab !== 'tracker') {
      return;
    }
    const unsub = subscribeOutletRecord(
      dateKey,
      selectedOutletId,
      (rec, mode) => {
        // Ignore stale snapshot echo while user has newer unsaved local taps queued
        if (
          pendingRecordRef.current &&
          pendingRecordRef.current.outletId === rec.outletId &&
          pendingRecordRef.current.dateKey === rec.dateKey
        ) {
          return;
        }
        setActiveOutletRecord(rec);
        setSyncMode(mode);
        // Auto-populate targets if open today and yesterday was closed / public holiday
        if (!isOutletClosedDay(rec.outletId, dateKey) && calcRecordTotals(rec).totalTarget === 0) {
          void autoFillOpenOutletIfEmpty(rec);
        }
      },
      (err) => {
        setSyncError(`Outlet Firestore sync error: ${err}`);
      }
    );
    return () => unsub();
  }, [dateKey, selectedOutletId, syncVersion, session, activeTab, autoFillOpenOutletIfEmpty]);

  // 2b. Yesterday's single-outlet data — one-time fast fetch (no idle realtime socket)
  useEffect(() => {
    if (!session || activeTab !== 'tracker') {
      return;
    }
    let cancelled = false;
    void fetchOutletRecordOnce(selectedOutletId, yesterdayDateKey).then((rec) => {
      if (!cancelled) {
        setYesterdayOutletRecord(rec || createEmptyRecord(selectedOutletId, yesterdayDateKey));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [yesterdayDateKey, selectedOutletId, syncVersion, session, activeTab]);

  // 2c. Month-end full-month single-outlet data (for Outlet Executive Summary conclusion on last day of month)
  useEffect(() => {
    if (!session || activeTab !== 'tracker') {
      return;
    }
    if (!isLastDayOfMonth(dateKey)) {
      setOutletMonthRecordsByDate({});
      return;
    }
    let cancelled = false;
    const monthKey = getMonthKeyFromDate(dateKey);
    const days = getDaysInMonth(monthKey);
    void fetchOutletMonthRecordsOnce(selectedOutletId, monthKey, days).then((data) => {
      if (!cancelled) setOutletMonthRecordsByDate(data);
    });
    return () => {
      cancelled = true;
    };
  }, [dateKey, selectedOutletId, syncVersion, session, activeTab]);

  const handleAuthenticated = (nextSession: AuthSession) => {
    setSession(nextSession);
    setSelectedOutletId(nextSession.outletId);
    setActiveTab(nextSession.role === 'regional_admin' ? 'regional' : 'tracker');
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
  };

  const handleSignOut = () => {
    void flushPendingSave();
    setSession(null);
    sessionStorage.removeItem(SESSION_KEY);
  };

  if (!session) {
    return <PinGateModal onAuthenticated={handleAuthenticated} />;
  }

  const currentRecord =
    activeOutletRecord &&
    activeOutletRecord.outletId === selectedOutletId &&
    activeOutletRecord.dateKey === dateKey
      ? activeOutletRecord
      : recordsByOutlet[selectedOutletId] || createEmptyRecord(selectedOutletId, dateKey);

  const currentYesterdayRecord =
    yesterdayOutletRecord &&
    yesterdayOutletRecord.outletId === selectedOutletId &&
    yesterdayOutletRecord.dateKey === yesterdayDateKey
      ? yesterdayOutletRecord
      : yesterdayRecordsByOutlet[selectedOutletId] ||
        createEmptyRecord(selectedOutletId, yesterdayDateKey);

  const activeOutlet = OUTLETS.find((o) => o.id === selectedOutletId) || OUTLETS[0];

  const handleSaveRecord = async (
    nextRecord: OutletDayRecord,
    immediate = false
  ): Promise<SaveRecordResult> => {
    setSyncError(null);
    // Instant optimistic UI update (60fps zero-lag tapping)
    setActiveOutletRecord(nextRecord);

    // For EOD Declare/Unlock or explicit Manual Sync, write immediately
    if (immediate || nextRecord.eodStatus !== currentRecord.eodStatus) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingRecordRef.current = null;
      setIsSaving(true);
      const result = await saveOutletRecord(nextRecord);
      setIsSaving(false);
      if (result.ok) {
        setLastSyncedAt(result.syncedAt);
      } else {
        setSyncError(result.error || 'Failed to save changes to Firestore.');
      }
      return result;
    }

    // Debounce rapid +1/-1 taps & target edits into one clean Firestore write (350ms)
    pendingRecordRef.current = nextRecord;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      void flushPendingSave();
    }, 350);

    return { ok: true, mode: syncMode, syncedAt: new Date().toISOString() };
  };

  const handleJumpToOutlet = (outletId: string) => {
    setSelectedOutletId(outletId);
    setActiveTab('tracker');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex flex-col">
      {/* Sticky Top Corporate Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0B1F3A] text-white shadow-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          {/* Brand Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="h-11 sm:h-12 px-1.5 rounded-xl bg-white flex items-center justify-center shadow-sm shrink-0">
              <img
                src="/urselpj-logo.png"
                alt="URSELPJ"
                className="h-9 sm:h-10 w-auto object-contain select-none"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight leading-tight truncate">
                URSELPJ Daily Tracker
              </h1>
              <p className="text-xs sm:text-sm text-blue-200 font-medium truncate">
                {session.role === 'regional_admin'
                  ? 'Regional Admin • All 9 Outlets'
                  : activeOutlet.name}
              </p>
            </div>
          </div>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* AI KPI Assistant Button (visible to both Outlet & State Head / Regional Admin) */}
            <button
              type="button"
              id="btn-ai-assistant"
              onClick={() => setAiAssistantOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-gradient-to-r from-[#FF6B00] to-amber-500 hover:from-[#e65f00] hover:to-amber-600 text-white shadow-sm transition-all cursor-pointer"
              title="Open URSELPJ AI KPI Assistant (Daily, MTD & Month-to-Month)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Assistant</span>
            </button>

            {/* Outlet PINs & SOP Reference Button (Regional Admin only) */}
            {session.role === 'regional_admin' && (
              <button
                type="button"
                id="btn-pin-reference"
                onClick={() => setPinRefModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/20 text-blue-100 border border-white/15 transition-colors cursor-pointer"
                title="View 9-Outlet PIN Reference & Daily SOP"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span className="hidden sm:inline">PINs &amp; SOP</span>
              </button>
            )}

            {/* Sync Status Pill */}
            <button
              type="button"
              id="btn-firebase-config"
              onClick={() => setFbModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                syncMode === 'firebase'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/25'
                  : 'bg-white/10 text-blue-100 border-white/15 hover:bg-white/20'
              }`}
              title="Configure Firebase Firestore Cloud Sync"
            >
              {syncMode === 'firebase' ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Firestore Live</span>
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Local Sync</span>
                </>
              )}
            </button>

            {/* Role Badge */}
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#0052CC]/40 border border-blue-400/30 text-blue-100">
              {session.role === 'regional_admin' ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#FF6B00]" />
                  State Head
                </>
              ) : (
                <>
                  <Store className="w-3.5 h-3.5 text-blue-300" />
                  Outlet PIN
                </>
              )}
            </span>

            {/* Lock / Switch Outlet */}
            <button
              type="button"
              id="btn-switch-pin"
              onClick={handleSignOut}
              title="Switch Outlet / Lock Screen"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Switch PIN</span>
            </button>
          </div>
        </div>

        {/* Navigation Bar (Regional Master tab shown to Regional Admin / State Head 5445 only) */}
        <div className="bg-[#132F56] border-t border-white/10">
          <div className="max-w-6xl mx-auto px-3 sm:px-6 flex flex-wrap gap-1.5 py-2">
            <button
              type="button"
              id="tab-outlet-tracker"
              onClick={() => setActiveTab('tracker')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                activeTab === 'tracker' ||
                (activeTab === 'regional' && session.role !== 'regional_admin')
                  ? 'bg-[#0052CC] text-white shadow-sm'
                  : 'text-blue-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Outlet Live Tracker</span>
            </button>

            {session.role === 'regional_admin' && (
              <button
                type="button"
                id="tab-regional-dashboard"
                onClick={() => setActiveTab('regional')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                  activeTab === 'regional'
                    ? 'bg-[#FF6B00] text-white shadow-sm'
                    : 'text-blue-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>URSELPJ Regional Master (9 Outlets)</span>
              </button>
            )}

            <button
              type="button"
              id="tab-monthly-mtd"
              onClick={() => setActiveTab('monthly')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                activeTab === 'monthly'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-blue-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              <span>Monthly MTD Report</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-4">
        <Suspense fallback={<TabLoader />}>
          {activeTab === 'monthly' ? (
            <MonthlyMtdTab
              session={session}
              initialDateKey={dateKey}
              selectedOutletId={selectedOutletId}
              syncVersion={syncVersion}
              onJumpToDate={(targetDate, targetOutletId) => {
                setDateKey(targetDate);
                if (targetOutletId) {
                  setSelectedOutletId(targetOutletId);
                  setActiveTab('tracker');
                } else if (session.role === 'regional_admin') {
                  setActiveTab('regional');
                } else {
                  setActiveTab('tracker');
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : session.role === 'regional_admin' && activeTab === 'regional' ? (
            <RegionalDashboardTab
              session={session}
              dateKey={dateKey}
              yesterdayDateKey={yesterdayDateKey}
              onChangeDate={setDateKey}
              recordsByOutlet={recordsByOutlet}
              yesterdayRecordsByOutlet={yesterdayRecordsByOutlet}
              monthRecordsByDate={monthRecordsByDate}
              onJumpToOutlet={handleJumpToOutlet}
              onFillMissingTargets={handleFillOpenOutletsTargets}
            />
          ) : (
            <OutletTrackerTab
              session={session}
              selectedOutletId={selectedOutletId}
              onSelectOutlet={setSelectedOutletId}
              dateKey={dateKey}
              yesterdayDateKey={yesterdayDateKey}
              onChangeDate={setDateKey}
              record={currentRecord}
              yesterdayRecord={currentYesterdayRecord}
              monthRecordsByDate={outletMonthRecordsByDate}
              allRecordsByOutlet={
                session.role === 'regional_admin'
                  ? recordsByOutlet
                  : { [selectedOutletId]: currentRecord }
              }
              syncMode={syncMode}
              isSaving={isSaving}
              lastSyncedAt={lastSyncedAt}
              syncError={syncError}
              onClearSyncError={() => setSyncError(null)}
              onSaveRecord={handleSaveRecord}
            />
          )}
        </Suspense>
      </main>

      {/* Firebase Cloud Sync Configuration Modal */}
      {fbModalOpen && (
        <Suspense fallback={null}>
          <FirebaseConfigModal
            isOpen={fbModalOpen}
            syncMode={syncMode}
            onClose={() => setFbModalOpen(false)}
            onConfigChanged={() => {
              setSyncError(null);
              setSyncVersion((v) => v + 1);
            }}
          />
        </Suspense>
      )}

      {/* Outlet PIN Reference & SOP Modal */}
      {pinRefModalOpen && (
        <Suspense fallback={null}>
          <PinReferenceModal
            isOpen={pinRefModalOpen}
            onClose={() => setPinRefModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Floating AI Assistant Launcher */}
      {!aiAssistantOpen && (
        <button
          type="button"
          id="fab-ai-assistant"
          onClick={() => setAiAssistantOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-[#0B1F3A] via-[#0052CC] to-[#FF6B00] hover:brightness-110 text-white text-xs font-extrabold shadow-xl border border-white/20 transition-all cursor-pointer"
          title="Ask URSELPJ AI Assistant"
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>
      )}

      {/* URSELPJ Gemini AI KPI Assistant Drawer */}
      {aiAssistantOpen && (
        <Suspense fallback={null}>
          <AiAssistantDrawer
            isOpen={aiAssistantOpen}
            onClose={() => setAiAssistantOpen(false)}
            session={session}
            dateKey={dateKey}
            selectedOutletId={selectedOutletId}
            recordsByOutlet={recordsByOutlet}
            yesterdayRecordsByOutlet={yesterdayRecordsByOutlet}
          />
        </Suspense>
      )}
    </div>
  );
}
