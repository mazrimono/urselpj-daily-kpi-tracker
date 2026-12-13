import { useState, useEffect } from 'react';
import {
  ClipboardList,
  LayoutGrid,
  Cloud,
  CloudOff,
  LogOut,
  ShieldCheck,
  Store,
} from 'lucide-react';
import {
  OUTLETS,
  createEmptyRecord,
  type AuthSession,
  type OutletDayRecord,
} from './types/kpi';
import { getTodayDateKey } from './lib/dateUtils';
import { subscribeDateRecords, saveOutletRecord } from './lib/storage';
import { PinGateModal } from './components/PinGateModal';
import { OutletTrackerTab } from './components/OutletTrackerTab';
import { RegionalDashboardTab } from './components/RegionalDashboardTab';
import { FirebaseConfigModal } from './components/FirebaseConfigModal';

const SESSION_KEY = 'urselpj_auth_session_v1';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as AuthSession) : null;
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<'tracker' | 'regional'>('tracker');
  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    () => session?.outletId || 'kajang'
  );
  const [dateKey, setDateKey] = useState<string>(() => getTodayDateKey());
  const [recordsByOutlet, setRecordsByOutlet] = useState<Record<string, OutletDayRecord>>({});
  const [syncMode, setSyncMode] = useState<'firebase' | 'local'>('local');
  const [syncVersion, setSyncVersion] = useState(0);
  const [fbModalOpen, setFbModalOpen] = useState(false);

  useEffect(() => {
    const unsub = subscribeDateRecords(dateKey, (data, mode) => {
      setRecordsByOutlet(data);
      setSyncMode(mode);
    });
    return () => unsub();
  }, [dateKey, syncVersion]);

  const handleAuthenticated = (nextSession: AuthSession) => {
    setSession(nextSession);
    setSelectedOutletId(nextSession.outletId);
    setActiveTab(nextSession.role === 'regional_admin' ? 'regional' : 'tracker');
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
  };

  const handleSignOut = () => {
    setSession(null);
    sessionStorage.removeItem(SESSION_KEY);
  };

  if (!session) {
    return <PinGateModal onAuthenticated={handleAuthenticated} />;
  }

  const currentRecord =
    recordsByOutlet[selectedOutletId] || createEmptyRecord(selectedOutletId, dateKey);
  const activeOutlet = OUTLETS.find((o) => o.id === selectedOutletId) || OUTLETS[0];

  const handleSaveRecord = async (nextRecord: OutletDayRecord) => {
    // Optimistic update for snappy mobile tap feedback
    setRecordsByOutlet((prev) => ({
      ...prev,
      [nextRecord.outletId]: nextRecord,
    }));
    await saveOutletRecord(nextRecord);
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
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-15 flex items-center justify-between gap-2">
          {/* Brand Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FF6B00] flex items-center justify-center font-extrabold text-base shadow-sm shrink-0">
              U
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight leading-tight truncate">
                URSELPJ Daily KPI
              </h1>
              <p className="text-[11px] text-blue-200 font-medium truncate">
                {session.role === 'regional_admin'
                  ? 'Regional Admin • All 9 Outlets'
                  : activeOutlet.name}
              </p>
            </div>
          </div>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

        {/* Two-Tab Navigation Bar */}
        <div className="bg-[#132F56] border-t border-white/10">
          <div className="max-w-6xl mx-auto px-3 sm:px-6 flex gap-1.5 py-2">
            <button
              type="button"
              id="tab-outlet-tracker"
              onClick={() => setActiveTab('tracker')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                activeTab === 'tracker'
                  ? 'bg-[#0052CC] text-white shadow-sm'
                  : 'text-blue-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Outlet Live Tracker</span>
            </button>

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
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-4">
        {activeTab === 'tracker' ? (
          <OutletTrackerTab
            session={session}
            selectedOutletId={selectedOutletId}
            onSelectOutlet={setSelectedOutletId}
            dateKey={dateKey}
            onChangeDate={setDateKey}
            record={currentRecord}
            allRecordsByOutlet={recordsByOutlet}
            onSaveRecord={handleSaveRecord}
          />
        ) : (
          <RegionalDashboardTab
            session={session}
            dateKey={dateKey}
            onChangeDate={setDateKey}
            recordsByOutlet={recordsByOutlet}
            onJumpToOutlet={handleJumpToOutlet}
          />
        )}
      </main>

      {/* Firebase Cloud Sync Configuration Modal */}
      <FirebaseConfigModal
        isOpen={fbModalOpen}
        syncMode={syncMode}
        onClose={() => setFbModalOpen(false)}
        onConfigChanged={() => setSyncVersion((v) => v + 1)}
      />
    </div>
  );
}
