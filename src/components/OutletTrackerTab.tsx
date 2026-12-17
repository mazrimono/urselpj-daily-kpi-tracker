import React, { useState } from 'react';
import {
  Calendar,
  Copy,
  Target,
  Lock,
  Unlock,
  Plus,
  Minus,
  CheckCircle2,
  Clock,
  History,
  User,
  ChevronLeft,
  ChevronRight,
  Building2,
  Info,
  AlertTriangle,
  CloudUpload,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  OUTLETS,
  MAIN_KPI_KEYS,
  calcAchievement,
  calcRecordTotals,
  getAchievementBadgeStyle,
  getSimContractBadgeStyle,
  type AuthSession,
  type OutletDayRecord,
  type MainKpiKey,
  type BreakdownKpiKey,
  type AuditEntry,
} from '../types/kpi';
import {
  formatDisplayDate,
  formatTimeNow,
  formatTimestampReadable,
  getYesterdayDateKey,
  shiftDateKey,
} from '../lib/dateUtils';
import { fetchOutletRecordOnce, type SaveRecordResult } from '../lib/storage';
import { generateOutletWhatsAppReport } from '../lib/exporters';
import { ExportToolbar } from './ExportToolbar';
import { OutletPerformanceAnalytics } from './OutletPerformanceAnalytics';

interface OutletTrackerTabProps {
  session: AuthSession;
  selectedOutletId: string;
  onSelectOutlet: (outletId: string) => void;
  dateKey: string;
  yesterdayDateKey: string;
  onChangeDate: (dateKey: string) => void;
  record: OutletDayRecord;
  yesterdayRecord: OutletDayRecord;
  allRecordsByOutlet: Record<string, OutletDayRecord>;
  syncMode: 'firebase' | 'local';
  isSaving: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  onClearSyncError: () => void;
  onSaveRecord: (nextRecord: OutletDayRecord, immediate?: boolean) => Promise<SaveRecordResult>;
}

export const OutletTrackerTab: React.FC<OutletTrackerTabProps> = ({
  session,
  selectedOutletId,
  onSelectOutlet,
  dateKey,
  yesterdayDateKey,
  onChangeDate,
  record,
  yesterdayRecord,
  allRecordsByOutlet,
  syncMode,
  isSaving,
  lastSyncedAt,
  syncError,
  onClearSyncError,
  onSaveRecord,
}) => {
  const [targetEditMode, setTargetEditMode] = useState(false);
  const [staffName, setStaffName] = useState<string>(() => localStorage.getItem('urselpj_staff_name') || '');
  const [toast, setToast] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [copyingTargets, setCopyingTargets] = useState(false);
  const [confirmDeclare, setConfirmDeclare] = useState(false);

  const outlet = OUTLETS.find((o) => o.id === selectedOutletId) || OUTLETS[0];
  const totals = calcRecordTotals(record);
  const isLocked = record.eodStatus === 'declared';
  const canSwitchOutlet = session.role === 'regional_admin';

  const showToast = (text: string, type: 'ok' | 'warn' | 'err' = 'ok') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), type === 'err' ? 5000 : 3200);
  };

  const persistRecord = async (
    nextRecord: OutletDayRecord,
    successMessage?: string,
    immediate = false
  ) => {
    const res = await onSaveRecord(nextRecord, immediate);
    if (!res.ok) {
      showToast(`Sync failed: ${res.error || 'Unknown error'}`, 'err');
      return false;
    }
    if (successMessage) {
      showToast(successMessage, 'ok');
    }
    return true;
  };

  const handleStaffNameChange = (val: string) => {
    setStaffName(val);
    localStorage.setItem('urselpj_staff_name', val);
  };

  const makeAudit = (
    kpiLabel: string,
    delta: number,
    newValue: number,
    actionType: AuditEntry['actionType'],
    note?: string
  ): AuditEntry => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    timeLabel: formatTimeNow(),
    kpiLabel,
    delta,
    newValue,
    staffName: staffName.trim() || (session.role === 'regional_admin' ? 'Regional Admin' : 'Store Staff'),
    actionType,
    ...(note ? { note } : {}),
  });

  const updateKpiActual = (key: MainKpiKey, label: string, nextVal: number) => {
    if (isLocked) return;
    const clamped = Math.max(0, Math.floor(Number.isNaN(nextVal) ? 0 : nextVal));
    const prev = record.kpis[key].actual;
    if (clamped === prev) return;
    const delta = clamped - prev;
    const nextRecord: OutletDayRecord = {
      ...record,
      kpis: {
        ...record.kpis,
        [key]: { ...record.kpis[key], actual: clamped },
      },
      auditTrail: [makeAudit(label, delta, clamped, 'sale'), ...record.auditTrail],
    };
    void persistRecord(nextRecord);
  };

  const updateKpiTarget = (key: MainKpiKey, nextVal: number) => {
    if (isLocked) return;
    const clamped = Math.max(0, Math.floor(Number.isNaN(nextVal) ? 0 : nextVal));
    if (clamped === record.kpis[key].target) return;
    const nextRecord: OutletDayRecord = {
      ...record,
      kpis: {
        ...record.kpis,
        [key]: { ...record.kpis[key], target: clamped },
      },
    };
    void persistRecord(nextRecord);
  };

  const updateBreakdown = (key: BreakdownKpiKey, label: string, nextVal: number) => {
    if (isLocked) return;
    const clamped = Math.max(0, Math.floor(Number.isNaN(nextVal) ? 0 : nextVal));
    const prev = record.breakdown[key];
    if (clamped === prev) return;
    const delta = clamped - prev;
    const nextRecord: OutletDayRecord = {
      ...record,
      breakdown: {
        ...record.breakdown,
        [key]: clamped,
      },
      auditTrail: [makeAudit(label, delta, clamped, 'breakdown'), ...record.auditTrail],
    };
    void persistRecord(nextRecord);
  };

  const updateWalkIn = (nextVal: number) => {
    if (isLocked) return;
    const clamped = Math.max(0, Math.floor(Number.isNaN(nextVal) ? 0 : nextVal));
    const prev = record.totalWalkIn;
    if (clamped === prev) return;
    const delta = clamped - prev;
    const nextRecord: OutletDayRecord = {
      ...record,
      totalWalkIn: clamped,
      auditTrail: [makeAudit('Total Walk In', delta, clamped, 'walkin'), ...record.auditTrail],
    };
    void persistRecord(nextRecord);
  };

  const handleManualSync = async () => {
    const dest = syncMode === 'firebase' ? 'Cloud Firestore' : 'Local Live Sync';
    await persistRecord(
      record,
      `Synced ${outlet.shortName} (${formatDisplayDate(dateKey)}) to ${dest}!`,
      true
    );
  };

  const handleCopyYesterdayTarget = async () => {
    if (isLocked) {
      showToast('Unlock EOD first to update targets.', 'warn');
      return;
    }
    setCopyingTargets(true);
    try {
      const yesterdayKey = getYesterdayDateKey(dateKey);
      const yRec = await fetchOutletRecordOnce(selectedOutletId, yesterdayKey);
      if (!yRec) {
        showToast(`No target data found for ${formatDisplayDate(yesterdayKey)}.`, 'warn');
        return;
      }

      const nextKpis = { ...record.kpis };
      let sumCopied = 0;
      for (const k of MAIN_KPI_KEYS) {
        const t = Number(yRec.kpis[k]?.target || 0);
        nextKpis[k] = { ...nextKpis[k], target: t };
        sumCopied += t;
      }

      if (sumCopied === 0) {
        showToast(`Yesterday (${formatDisplayDate(yesterdayKey)}) had 0 targets set.`, 'warn');
        return;
      }

      const nextRecord: OutletDayRecord = {
        ...record,
        kpis: nextKpis,
        auditTrail: [
          makeAudit(
            `Copied Yesterday's Targets (${sumCopied})`,
            0,
            sumCopied,
            'target',
            `From ${formatDisplayDate(yesterdayKey)}`
          ),
          ...record.auditTrail,
        ],
      };
      await persistRecord(
        nextRecord,
        `Copied ${sumCopied} total daily targets from ${formatDisplayDate(yesterdayKey)}!`,
        true
      );
    } catch (err) {
      showToast(
        `Failed to fetch yesterday's targets: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'err'
      );
    } finally {
      setCopyingTargets(false);
    }
  };

  const handleDeclareEod = async () => {
    const actor = staffName.trim() || (session.role === 'regional_admin' ? 'Regional Admin' : 'Outlet Manager');
    const nextRecord: OutletDayRecord = {
      ...record,
      eodStatus: 'declared',
      eodDeclaredAt: new Date().toISOString(),
      eodDeclaredBy: actor,
      auditTrail: [
        makeAudit('EOD Sales Declared & Locked', 0, totals.totalActual, 'eod', `By ${actor}`),
        ...record.auditTrail,
      ],
    };
    const dest = syncMode === 'firebase' ? 'Cloud Firestore' : 'Local Live Sync';
    const ok = await persistRecord(
      nextRecord,
      `End-of-Day sales declared & synced to ${dest}!`,
      true
    );
    if (ok) {
      setTargetEditMode(false);
      setConfirmDeclare(false);
    }
  };

  const handleUnlockEod = async () => {
    const actor = staffName.trim() || (session.role === 'regional_admin' ? 'Regional Admin' : 'Outlet Manager');
    const nextRecord: OutletDayRecord = {
      ...record,
      eodStatus: 'in_progress',
      eodDeclaredAt: null,
      eodDeclaredBy: null,
      auditTrail: [
        makeAudit('EOD Unlocked for Amendment', 0, totals.totalActual, 'eod', `By ${actor}`),
        ...record.auditTrail,
      ],
    };
    await persistRecord(nextRecord, 'EOD unlocked & synced. You may now amend figures.', true);
  };

  const renderKpiRow = (key: MainKpiKey, label: string, indented = false) => {
    const val = record.kpis[key];
    const pct = calcAchievement(val.actual, val.target);
    const badge = getAchievementBadgeStyle(pct);

    return (
      <div
        key={key}
        className={`grid grid-cols-12 items-center gap-2 px-3 sm:px-4 py-2.5 border-b border-slate-100 last:border-b-0 transition-colors ${
          indented ? 'bg-slate-50/70' : 'bg-white'
        } hover:bg-blue-50/30`}
      >
        {/* KPI Name */}
        <div className={`col-span-12 sm:col-span-4 flex items-center gap-2 ${indented ? 'sm:pl-3' : ''}`}>
          {indented && <span className="w-1.5 h-1.5 rounded-full bg-[#0052CC]/50 shrink-0" />}
          <span className={`text-sm ${indented ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`}>
            {label}
          </span>
        </div>

        {/* Target */}
        <div className="col-span-3 sm:col-span-2 flex flex-col sm:items-center">
          <span className="text-[10px] font-bold uppercase text-slate-400 sm:hidden mb-0.5">Target</span>
          {targetEditMode && !isLocked ? (
            <input
              type="number"
              min={0}
              aria-label={`${label} Target`}
              value={val.target}
              onChange={(e) => updateKpiTarget(key, parseInt(e.target.value, 10))}
              className="w-full sm:w-20 h-10 text-center font-mono font-bold text-sm bg-amber-50 border-2 border-[#FF6B00] rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF6B00]/40 tabular-nums"
            />
          ) : (
            <span className="font-mono font-bold text-sm sm:text-base text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg min-w-[3.2rem] text-center tabular-nums">
              {val.target}
            </span>
          )}
        </div>

        {/* Actual Stepper (-1, Input, +1) */}
        <div className="col-span-6 sm:col-span-4 flex flex-col sm:items-center">
          <span className="text-[10px] font-bold uppercase text-slate-400 sm:hidden mb-0.5">Actual</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isLocked || val.actual <= 0}
              onClick={() => updateKpiActual(key, label, val.actual - 1)}
              aria-label={`Decrease ${label}`}
              className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed border border-slate-200 flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer select-none"
            >
              <Minus className="w-4 h-4 stroke-[2.5]" />
            </button>

            <input
              type="number"
              min={0}
              disabled={isLocked}
              aria-label={`${label} Actual`}
              value={val.actual}
              onChange={(e) => updateKpiActual(key, label, parseInt(e.target.value, 10))}
              className="w-14 sm:w-16 h-11 text-center font-mono font-extrabold text-base bg-white border border-slate-300 rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#0052CC] disabled:bg-slate-100 disabled:text-slate-500 tabular-nums"
            />

            <button
              type="button"
              disabled={isLocked}
              onClick={() => updateKpiActual(key, label, val.actual + 1)}
              aria-label={`Increase ${label}`}
              className="w-11 h-11 rounded-xl bg-[#0052CC] hover:bg-[#003D99] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center font-bold shadow-xs transition-all cursor-pointer select-none"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
            </button>
          </div>
        </div>

        {/* Achievement % Badge */}
        <div className="col-span-3 sm:col-span-2 flex flex-col items-end sm:items-center">
          <span className="text-[10px] font-bold uppercase text-slate-400 sm:hidden mb-0.5">Ach %</span>
          <span
            className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl font-mono font-extrabold text-sm min-w-[3.75rem] tabular-nums border"
            style={{
              backgroundColor: badge.bg,
              color: badge.text,
              borderColor: badge.border,
            }}
          >
            {pct}%
          </span>
        </div>
      </div>
    );
  };

  const simBadge = getSimContractBadgeStyle(totals.simContractPct);
  const totalAchBadge = getAchievementBadgeStyle(totals.totalAchievement);

  return (
    <div className="space-y-4 pb-10">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 animate-pop-in max-w-md ${
            toast.type === 'ok'
              ? 'bg-[#0B1F3A] text-white border-slate-700'
              : toast.type === 'err'
                ? 'bg-red-600 text-white border-red-700'
                : 'bg-amber-50 text-amber-900 border-amber-300'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : toast.type === 'err' ? (
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Prominent Firestore Sync Error Banner */}
      {syncError && (
        <div className="bg-red-50 border border-red-300 rounded-2xl px-4 py-3 flex items-start justify-between gap-3 text-red-900 text-xs font-semibold">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-red-800">Cloud Sync Error</p>
              <p className="font-mono text-[11px] text-red-700 mt-0.5 break-all">{syncError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearSyncError}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-red-100 text-red-700 border border-red-200 font-bold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Control Strip Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Outlet Selector + Date Picker */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Building2 className="w-4 h-4 text-[#0052CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="tracker-outlet-select"
                value={selectedOutletId}
                disabled={!canSwitchOutlet}
                onChange={(e) => onSelectOutlet(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052CC] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              >
                {OUTLETS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Picker with DD/MM/YYYY display */}
            <div className="flex items-center bg-slate-50 border border-slate-300 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => onChangeDate(shiftDateKey(dateKey, -1))}
                aria-label="Previous day"
                className="px-2.5 py-2.5 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <label className="relative flex items-center gap-1.5 px-2.5 py-2 cursor-pointer">
                <Calendar className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {formatDisplayDate(dateKey)}
                </span>
                <input
                  type="date"
                  value={dateKey}
                  onChange={(e) => e.target.value && onChangeDate(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  aria-label="Select date"
                />
              </label>
              <button
                type="button"
                onClick={() => onChangeDate(shiftDateKey(dateKey, 1))}
                aria-label="Next day"
                className="px-2.5 py-2.5 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* EOD Status Badge & Live Sync Indicator */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
            {isSaving ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-[#0052CC] border border-blue-200">
                <Loader2 className="w-3 h-3 animate-spin" />
                Syncing...
              </span>
            ) : lastSyncedAt ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                {syncMode === 'firebase' ? 'Firestore' : 'Synced'} {formatTimestampReadable(lastSyncedAt).slice(-5)}
              </span>
            ) : null}

            {isLocked ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                EOD DECLARED
                {record.eodDeclaredAt && (
                  <span className="font-mono font-semibold text-emerald-700 ml-1">
                    {formatTimestampReadable(record.eodDeclaredAt)}
                  </span>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                <Clock className="w-3.5 h-3.5" />
                IN PROGRESS
              </span>
            )}
          </div>
        </div>

        {/* Action Row: Copy Yesterday's Target, Target Setup Toggle, Sync Now, Staff Tag */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-copy-yesterday-target"
              disabled={isLocked || copyingTargets || isSaving}
              onClick={handleCopyYesterdayTarget}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-[#0052CC] border border-blue-200 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copyingTargets ? 'Copying...' : "Copy Yesterday's Target"}
            </button>

            <button
              type="button"
              id="btn-toggle-target-mode"
              disabled={isLocked}
              onClick={() => setTargetEditMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                targetEditMode
                  ? 'bg-[#FF6B00] text-white border-[#E05A00] shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              {targetEditMode ? 'Done Editing Targets' : 'Target Setup Mode'}
            </button>

            <button
              type="button"
              id="btn-sync-now"
              disabled={isSaving}
              onClick={handleManualSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              {isSaving ? 'Syncing...' : 'Save & Sync'}
            </button>
          </div>

          {/* Optional Staff Name Tag */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
            <User className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={staffName}
              onChange={(e) => handleStaffNameChange(e.target.value)}
              placeholder="Staff Name (auto-fill audit)"
              className="bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none w-44"
            />
          </div>
        </div>
      </div>

      {/* EOD Locked Banner */}
      {isLocked && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-emerald-900 text-xs font-semibold">
            <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              End-of-Day sales were declared on{' '}
              <strong className="font-mono">{formatTimestampReadable(record.eodDeclaredAt)}</strong>
              {record.eodDeclaredBy ? ` by ${record.eodDeclaredBy}` : ''}. Figures are locked.
            </span>
          </div>
          <button
            type="button"
            id="btn-unlock-eod"
            onClick={handleUnlockEod}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Unlock className="w-3.5 h-3.5" />
            Unlock to Amend
          </button>
        </div>
      )}

      {/* Standardized KPI Capture Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Desktop Table Header */}
        <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-3 bg-[#0B1F3A] text-white text-xs font-extrabold uppercase tracking-wider">
          <div className="col-span-4">KPI Category</div>
          <div className="col-span-2 text-center">Target</div>
          <div className="col-span-4 text-center">Actual (Quick Tap)</div>
          <div className="col-span-2 text-center">Achievement</div>
        </div>

        {/* SECTION 1: CONSUMER */}
        <div className="bg-[#FFC000] text-[#0B1F3A] px-4 py-2 text-xs font-extrabold uppercase tracking-widest flex items-center justify-between">
          <span>Section 1: Consumer</span>
          <span className="text-[11px] font-bold opacity-80">6 Main KPIs + 2 Breakdown</span>
        </div>

        {renderKpiRow('ufConsumer', 'UF Consumer')}

        {/* Sub-header: Content */}
        <div className="bg-[#0052CC]/10 text-[#003D99] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider border-y border-blue-100">
          Content
        </div>
        {renderKpiRow('ufTvPack', 'UF TV Pack (NI + Inbased)', true)}
        {renderKpiRow('ufOtt', 'UF OTT (NI + Inbased)', true)}

        {renderKpiRow('umConsumer', 'UM Consumer')}

        {/* Sub-rows under UM Consumer (Breakdown ONLY — excluded from Total Sales) */}
        <div className="bg-blue-50/60 border-y border-blue-200/80 px-3 sm:px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#003D99]">
              <Info className="w-3.5 h-3.5 text-[#0052CC]" />
              UM Consumer Breakdown (Excluded from Total Sales)
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold font-mono border tabular-nums"
              style={{
                backgroundColor: simBadge.bg,
                color: simBadge.text,
                borderColor: simBadge.border,
              }}
            >
              SIM Contract Rate: {totals.simContractPct}%
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {/* UNI5G 39 & 69 */}
            <div className="bg-white rounded-xl border border-blue-100 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-semibold text-slate-800">UNI5G 39 &amp; 69</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLocked || record.breakdown.uni5g3969 <= 0}
                  onClick={() => updateBreakdown('uni5g3969', 'UNI5G 39 & 69', record.breakdown.uni5g3969 - 1)}
                  className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  disabled={isLocked}
                  aria-label="UNI5G 39 & 69 Actual"
                  value={record.breakdown.uni5g3969}
                  onChange={(e) =>
                    updateBreakdown('uni5g3969', 'UNI5G 39 & 69', parseInt(e.target.value, 10))
                  }
                  className="w-13 h-9 text-center font-mono font-bold text-sm border border-slate-300 rounded-lg tabular-nums"
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => updateBreakdown('uni5g3969', 'UNI5G 39 & 69', record.breakdown.uni5g3969 + 1)}
                  className="w-9 h-9 rounded-lg bg-[#0052CC] hover:bg-[#003D99] disabled:opacity-35 text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* SIM Contract (30%) */}
            <div className="bg-white rounded-xl border border-blue-100 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-800">SIM Contract (30%)</span>
                <span
                  className="px-2 py-0.5 rounded-md font-mono font-extrabold text-xs border tabular-nums"
                  style={{
                    backgroundColor: simBadge.bg,
                    color: simBadge.text,
                    borderColor: simBadge.border,
                  }}
                >
                  {totals.simContractPct}%
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLocked || record.breakdown.simContract30 <= 0}
                  onClick={() =>
                    updateBreakdown('simContract30', 'SIM Contract (30%)', record.breakdown.simContract30 - 1)
                  }
                  className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={0}
                  disabled={isLocked}
                  aria-label="SIM Contract (30%) Actual"
                  value={record.breakdown.simContract30}
                  onChange={(e) =>
                    updateBreakdown('simContract30', 'SIM Contract (30%)', parseInt(e.target.value, 10))
                  }
                  className="w-13 h-9 text-center font-mono font-bold text-sm border border-slate-300 rounded-lg tabular-nums"
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    updateBreakdown('simContract30', 'SIM Contract (30%)', record.breakdown.simContract30 + 1)
                  }
                  className="w-9 h-9 rounded-lg bg-[#0052CC] hover:bg-[#003D99] disabled:opacity-35 text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Sub-header: Mobile Device */}
        <div className="bg-[#0052CC]/10 text-[#003D99] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider border-y border-blue-100">
          Mobile Device
        </div>
        {renderKpiRow('ezOwn', 'EzOwn', true)}
        {renderKpiRow('deviceBundle', 'Device Bundle', true)}

        {/* SECTION 2: SME */}
        <div className="bg-[#FFC000] text-[#0B1F3A] px-4 py-2 text-xs font-extrabold uppercase tracking-widest flex items-center justify-between">
          <span>Section 2: SME</span>
          <span className="text-[11px] font-bold opacity-80">3 Main KPIs</span>
        </div>
        {renderKpiRow('ufSme', 'UF SME')}
        {renderKpiRow('businessSolution', 'Business Solution')}
        {renderKpiRow('umSme', 'UM SME (SS+LS)')}

        {/* SECTION 3: SMART DEVICES / SMART HOME */}
        <div className="bg-[#FFC000] text-[#0B1F3A] px-4 py-2 text-xs font-extrabold uppercase tracking-widest flex items-center justify-between">
          <span>Section 3: Smart Devices / Smart Home</span>
          <span className="text-[11px] font-bold opacity-80">2 Main KPIs</span>
        </div>
        {renderKpiRow('smartHome', 'Smart Home')}
        {renderKpiRow('smartDevices', 'Smart Devices')}

        {/* SECTION 4: SUMMARY & CONVERSION */}
        <div className="bg-[#0B1F3A] text-white px-4 py-2.5 text-xs font-extrabold uppercase tracking-widest">
          Section 4: Summary &amp; Conversion
        </div>

        <div className="divide-y divide-slate-200 bg-slate-50/70">
          {/* Total Sales Row */}
          <div className="grid grid-cols-12 items-center gap-2 px-4 py-3.5 bg-white">
            <div className="col-span-12 sm:col-span-4">
              <p className="text-base font-extrabold text-[#0B1F3A]">Total Sales</p>
              <p className="text-[11px] text-slate-500">Auto-sum of 11 main KPI rows</p>
            </div>
            <div className="col-span-4 sm:col-span-2 text-left sm:text-center">
              <span className="text-[10px] font-bold uppercase text-slate-400 block sm:hidden">Target</span>
              <span className="font-mono text-lg font-extrabold text-slate-800 tabular-nums">
                {totals.totalTarget}
              </span>
            </div>
            <div className="col-span-4 sm:col-span-4 text-center">
              <span className="text-[10px] font-bold uppercase text-slate-400 block sm:hidden">Actual</span>
              <span className="font-mono text-xl font-extrabold text-[#0052CC] tabular-nums">
                {totals.totalActual}
              </span>
            </div>
            <div className="col-span-4 sm:col-span-2 flex justify-end sm:justify-center">
              <span
                className="px-3.5 py-1.5 rounded-xl font-mono text-base font-extrabold border tabular-nums"
                style={{
                  backgroundColor: totalAchBadge.bg,
                  color: totalAchBadge.text,
                  borderColor: totalAchBadge.border,
                }}
              >
                {totals.totalAchievement}%
              </span>
            </div>
          </div>

          {/* Total Walk In Row */}
          <div className="grid grid-cols-12 items-center gap-2 px-4 py-3.5">
            <div className="col-span-12 sm:col-span-6">
              <p className="text-base font-extrabold text-[#0B1F3A]">Total Walk In</p>
              <p className="text-[11px] text-slate-500">Tap +1 for every customer walk-in</p>
            </div>
            <div className="col-span-12 sm:col-span-6 flex items-center sm:justify-center gap-2">
              <button
                type="button"
                disabled={isLocked || record.totalWalkIn <= 0}
                onClick={() => updateWalkIn(record.totalWalkIn - 1)}
                aria-label="Decrease Total Walk In"
                className="w-12 h-11 rounded-xl bg-white hover:bg-red-50 hover:text-red-600 disabled:opacity-35 border border-slate-300 flex items-center justify-center text-slate-700 font-bold cursor-pointer"
              >
                <Minus className="w-4 h-4 stroke-[2.5]" />
              </button>
              <input
                type="number"
                min={0}
                disabled={isLocked}
                aria-label="Total Walk In"
                value={record.totalWalkIn}
                onChange={(e) => updateWalkIn(parseInt(e.target.value, 10))}
                className="w-20 h-11 text-center font-mono font-extrabold text-lg bg-white border border-slate-300 rounded-xl text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#FF6B00] tabular-nums"
              />
              <button
                type="button"
                disabled={isLocked}
                onClick={() => updateWalkIn(record.totalWalkIn + 1)}
                aria-label="Increase Total Walk In"
                className="w-12 h-11 rounded-xl bg-[#FF6B00] hover:bg-[#E05A00] disabled:opacity-35 text-white flex items-center justify-center font-bold shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.75]" />
              </button>
            </div>
          </div>

          {/* Sales Conversion % Row */}
          <div className="grid grid-cols-12 items-center gap-2 px-4 py-3.5 bg-white">
            <div className="col-span-7 sm:col-span-6">
              <p className="text-base font-extrabold text-[#0B1F3A]">Sales Conversion %</p>
              <p className="text-[11px] text-slate-500">
                Total Sales Actual ({totals.totalActual}) ÷ Total Walk In ({record.totalWalkIn})
              </p>
            </div>
            <div className="col-span-5 sm:col-span-6 flex justify-end sm:justify-center">
              <span className="px-4 py-1.5 rounded-xl font-mono text-lg font-extrabold bg-[#0B1F3A] text-white tabular-nums">
                {totals.salesConversion}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* EOD Declaration Action Bar */}
      {!isLocked && (
        <div className="bg-gradient-to-r from-[#0B1F3A] to-[#003D99] rounded-2xl p-4 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold">Ready to close the day for {outlet.name}?</p>
            <p className="text-xs text-blue-200">
              Declaring EOD locks all figures and updates the URSELPJ Regional Master Dashboard to Declared.
            </p>
          </div>
          {!confirmDeclare ? (
            <button
              type="button"
              id="btn-declare-eod"
              disabled={isSaving}
              onClick={() => setConfirmDeclare(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-extrabold bg-[#FF6B00] hover:bg-[#E05A00] disabled:opacity-55 disabled:cursor-not-allowed text-white shadow-md transition-all cursor-pointer shrink-0"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              {isSaving ? 'Syncing...' : 'Declare End-of-Day Sales'}
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setConfirmDeclare(false)}
                className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/15 hover:bg-white/25 disabled:opacity-50 text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                id="btn-confirm-declare-eod"
                disabled={isSaving}
                onClick={handleDeclareEod}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-600 disabled:opacity-55 disabled:cursor-not-allowed text-white shadow-md cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {isSaving ? 'Syncing to Firestore...' : 'Confirm EOD Lock'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* EOD Export Toolbar (Outlet View) */}
      <ExportToolbar
        reportCardOptions={{
          titleLabel: `Outlet Name: ${outlet.name}`,
          dateKey,
          record,
          subtitleNote:
            record.eodStatus === 'declared'
              ? `EOD DECLARED • ${formatTimestampReadable(record.eodDeclaredAt)}`
              : 'STATUS: IN PROGRESS',
        }}
        fileSlug={outlet.id}
        whatsAppText={generateOutletWhatsAppReport(
          outlet.name,
          record,
          yesterdayDateKey,
          yesterdayRecord
        )}
        dateKey={dateKey}
        allRecordsByOutlet={allRecordsByOutlet}
      />

      {/* Yesterday vs Today Outlet Performance Comparison & Highest/Lowest KPI Elements */}
      <OutletPerformanceAnalytics
        outletId={outlet.id}
        outletName={outlet.name}
        dateKey={dateKey}
        yesterdayDateKey={yesterdayDateKey}
        record={record}
        yesterdayRecord={yesterdayRecord}
      />

      {/* Live Audit Trail */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#0052CC]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
              Live Audit Trail
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {record.auditTrail.length} recent {record.auditTrail.length === 1 ? 'update' : 'updates'}
          </span>
        </div>

        {record.auditTrail.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-400">
            No sales or walk-in taps logged yet for {formatDisplayDate(dateKey)}. Tap +1 on any KPI to start tracking.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {record.auditTrail.map((entry) => {
              const deltaText =
                entry.actionType === 'sale' ||
                entry.actionType === 'breakdown' ||
                entry.actionType === 'walkin'
                  ? `${entry.delta > 0 ? `+${entry.delta}` : entry.delta} ${entry.kpiLabel}`
                  : entry.kpiLabel;
              const isPositive = entry.delta > 0;
              const isNegative = entry.delta < 0;

              return (
                <li
                  key={entry.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-slate-500 shrink-0 tabular-nums">
                      {entry.timeLabel}
                    </span>
                    <span className="text-slate-300">—</span>
                    <span
                      className={`font-bold truncate ${
                        isPositive
                          ? 'text-emerald-700'
                          : isNegative
                            ? 'text-red-600'
                            : 'text-[#0052CC]'
                      }`}
                    >
                      {deltaText}
                    </span>
                    {entry.note && (
                      <span className="text-slate-400 hidden sm:inline">({entry.note})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold text-[11px]">
                      {entry.staffName}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
