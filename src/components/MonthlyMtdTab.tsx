import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Building2,
  TrendingUp,
  Users,
  Percent,
  CalendarDays,
  Download,
  Eye,
  MessageSquareText,
  FileSpreadsheet,
  Check,
  X,
  Trophy,
  ArrowUpRight,
  Filter,
} from 'lucide-react';
import {
  OUTLETS,
  MAIN_KPI_KEYS,
  createEmptyRecord,
  calcAchievement,
  calcRecordTotals,
  aggregateRegionalRecords,
  getAchievementBadgeStyle,
  getSimContractBadgeStyle,
  getOutletsByZone,
  type AuthSession,
  type OutletDayRecord,
  type MainKpiKey,
} from '../types/kpi';
import {
  formatDisplayDate,
  formatMonthLabel,
  formatShortWeekday,
  getDaysInMonth,
  getMonthDateKeys,
  getMonthKeyFromDate,
  getTodayDateKey,
  shiftMonthKey,
} from '../lib/dateUtils';
import { subscribeMonthRecords } from '../lib/storage';
import {
  downloadOfficialReportCardPng,
  renderOfficialReportCardDataUrl,
  generateMtdWhatsAppReport,
  exportMonthlyMtdCsv,
  type MtdOutletBreakdownItem,
} from '../lib/exporters';

interface MonthlyMtdTabProps {
  session: AuthSession;
  initialDateKey: string;
  selectedOutletId: string;
  syncVersion: number;
  onJumpToDate: (dateKey: string, outletId?: string) => void;
}

export const MonthlyMtdTab: React.FC<MonthlyMtdTabProps> = ({
  session,
  initialDateKey,
  selectedOutletId,
  syncVersion,
  onJumpToDate,
}) => {
  const isAdmin = session.role === 'regional_admin';
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKeyFromDate(initialDateKey));
  const [scope, setScope] = useState<string>(() => (isAdmin ? 'state-all' : selectedOutletId));

  const daysInMonth = getDaysInMonth(monthKey);
  const [fromDay, setFromDay] = useState<number>(1);
  const [toDay, setToDay] = useState<number>(() => getDaysInMonth(getMonthKeyFromDate(initialDateKey)));
  const [showActiveDaysOnly, setShowActiveDaysOnly] = useState<boolean>(false);

  const [recordsByDate, setRecordsByDate] = useState<Record<string, Record<string, OutletDayRecord>>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Keep non-admin locked to their outlet
  useEffect(() => {
    if (!isAdmin) {
      setScope(session.outletId);
    }
  }, [isAdmin, session.outletId]);

  // Reset full month day range (1 to 28/29/30/31) whenever month changes
  useEffect(() => {
    const maxD = getDaysInMonth(monthKey);
    setFromDay(1);
    setToDay(maxD);
  }, [monthKey]);

  // Real-time Firestore / Local subscription for the selected month (Day 1 to last day)
  useEffect(() => {
    setLoading(true);
    const unsub = subscribeMonthRecords(
      monthKey,
      daysInMonth,
      (data) => {
        setRecordsByDate(data);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [monthKey, daysInMonth, syncVersion]);

  const effectiveScope = isAdmin ? scope : session.outletId;
  const isMultiOutletScope =
    isAdmin &&
    (effectiveScope === 'state-all' ||
      effectiveScope === 'zone-selangor' ||
      effectiveScope === 'zone-petaling-jaya');
  const isStateScope = isMultiOutletScope;

  const groupOutlets = useMemo(() => {
    if (effectiveScope === 'zone-selangor') return getOutletsByZone('selangor');
    if (effectiveScope === 'zone-petaling-jaya') return getOutletsByZone('petaling-jaya');
    return OUTLETS;
  }, [effectiveScope]);

  const activeOutlet = OUTLETS.find((o) => o.id === effectiveScope) || OUTLETS[0];

  const allMonthDateKeys = useMemo(() => getMonthDateKeys(monthKey), [monthKey]);
  const clampedFrom = Math.min(Math.max(1, fromDay), daysInMonth);
  const clampedTo = Math.min(Math.max(clampedFrom, toDay), daysInMonth);

  const rangeDateKeys = useMemo(
    () => allMonthDateKeys.slice(clampedFrom - 1, clampedTo),
    [allMonthDateKeys, clampedFrom, clampedTo]
  );

  // Build daily records & MTD cumulative total across the selected range
  const { dailyRows, mtdRecord, activeDays, outletBreakdown } = useMemo(() => {
    const cumulative = createEmptyRecord(isStateScope ? effectiveScope : effectiveScope, monthKey);
    const rows: Array<{
      dateKey: string;
      record: OutletDayRecord;
      totals: ReturnType<typeof calcRecordTotals>;
      statusLabel: string;
      declaredOutlets: number;
    }> = [];

    let activeDayCount = 0;

    // Per-outlet accumulators (used for State / Zone MTD ranking)
    const perOutletMap: Record<
      string,
      { rec: OutletDayRecord; activeDays: number }
    > = {};
    if (isStateScope) {
      for (const o of groupOutlets) {
        perOutletMap[o.id] = { rec: createEmptyRecord(o.id, monthKey), activeDays: 0 };
      }
    }

    for (const dKey of rangeDateKeys) {
      const dayMap = recordsByDate[dKey] || {};
      let dayRec: OutletDayRecord;
      let statusLabel = 'No Data';
      let declaredOutlets = 0;

      if (isStateScope) {
        dayRec = aggregateRegionalRecords(dKey, dayMap, groupOutlets);
        for (const o of groupOutlets) {
          const oRec = dayMap[o.id];
          if (!oRec) continue;
          const oTotals = calcRecordTotals(oRec);
          if (oRec.eodStatus === 'declared') declaredOutlets++;
          if (oTotals.hasData) {
            perOutletMap[o.id].activeDays++;
            for (const k of MAIN_KPI_KEYS) {
              perOutletMap[o.id].rec.kpis[k].target += oRec.kpis[k].target;
              perOutletMap[o.id].rec.kpis[k].actual += oRec.kpis[k].actual;
            }
            perOutletMap[o.id].rec.breakdown.uni5g3969 += oRec.breakdown.uni5g3969;
            perOutletMap[o.id].rec.breakdown.simContract30 += oRec.breakdown.simContract30;
            perOutletMap[o.id].rec.totalWalkIn += oRec.totalWalkIn;
          }
        }
        const dayTotals = calcRecordTotals(dayRec);
        statusLabel =
          declaredOutlets > 0
            ? `${declaredOutlets}/${groupOutlets.length} Declared`
            : dayTotals.hasData
              ? 'In Progress'
              : 'No Data';
      } else {
        dayRec = dayMap[effectiveScope] || createEmptyRecord(effectiveScope, dKey);
        const dayTotals = calcRecordTotals(dayRec);
        statusLabel =
          dayRec.eodStatus === 'declared'
            ? 'Declared'
            : dayTotals.hasData
              ? 'In Progress'
              : 'No Data';
      }

      const dayTotals = calcRecordTotals(dayRec);
      if (dayTotals.hasData) {
        activeDayCount++;
        for (const k of MAIN_KPI_KEYS) {
          cumulative.kpis[k].target += dayRec.kpis[k].target;
          cumulative.kpis[k].actual += dayRec.kpis[k].actual;
        }
        cumulative.breakdown.uni5g3969 += dayRec.breakdown.uni5g3969;
        cumulative.breakdown.simContract30 += dayRec.breakdown.simContract30;
        cumulative.totalWalkIn += dayRec.totalWalkIn;
      }

      rows.push({
        dateKey: dKey,
        record: dayRec,
        totals: dayTotals,
        statusLabel,
        declaredOutlets,
      });
    }

    const breakdown: MtdOutletBreakdownItem[] | undefined = isStateScope
      ? groupOutlets.map((o) => {
          const item = perOutletMap[o.id];
          const t = calcRecordTotals(item.rec);
          return {
            outletName: o.name,
            shortName: o.shortName,
            totalActual: t.totalActual,
            totalTarget: t.totalTarget,
            totalAchievement: t.totalAchievement,
            totalWalkIn: item.rec.totalWalkIn,
            salesConversion: t.salesConversion,
            activeDays: item.activeDays,
          };
        }).sort((a, b) => b.totalActual - a.totalActual || b.totalAchievement - a.totalAchievement)
      : undefined;

    return {
      dailyRows: rows,
      mtdRecord: cumulative,
      activeDays: activeDayCount,
      outletBreakdown: breakdown,
    };
  }, [rangeDateKeys, recordsByDate, isStateScope, groupOutlets, effectiveScope, monthKey]);

  const mtdTotals = calcRecordTotals(mtdRecord);
  const totalAchBadge = getAchievementBadgeStyle(mtdTotals.totalAchievement);
  const simBadge = getSimContractBadgeStyle(mtdTotals.simContractPct);
  const dailyAvgSales = activeDays > 0 ? Math.round(mtdTotals.totalActual / activeDays) : 0;

  const startDateDisplay = formatDisplayDate(rangeDateKeys[0] || `${monthKey}-01`);
  const endDateDisplay = formatDisplayDate(
    rangeDateKeys[rangeDateKeys.length - 1] || `${monthKey}-${String(daysInMonth).padStart(2, '0')}`
  );
  const rangeLabel = `${startDateDisplay.slice(0, 5)} – ${endDateDisplay}`;
  const scopeTitle =
    effectiveScope === 'zone-selangor'
      ? 'UR SELANGOR MTD (7 OUTLETS)'
      : effectiveScope === 'zone-petaling-jaya'
        ? 'UR PETALING JAYA MTD (2 OUTLETS)'
        : isStateScope
          ? 'URSELPJ STATE MTD (9 OUTLETS)'
          : `${activeOutlet.name} (MTD)`;
  const scopeSlug =
    effectiveScope === 'zone-selangor'
      ? 'selangor-7outlets'
      : effectiveScope === 'zone-petaling-jaya'
        ? 'petaling-jaya-2outlets'
        : isStateScope
          ? 'state-9outlets'
          : activeOutlet.id;

  const reportCardOptions = {
    titleLabel: isStateScope ? scopeTitle : `Outlet: ${activeOutlet.name} (MTD)`,
    dateKey: `${monthKey}-${String(clampedFrom).padStart(2, '0')}_to_${String(clampedTo).padStart(2, '0')}`,
    dateLabelOverride: rangeLabel,
    record: mtdRecord,
    subtitleNote: `${formatMonthLabel(monthKey)} • ${activeDays} active ${activeDays === 1 ? 'day' : 'days'} recorded`,
  };

  const handleSetMtdUpToToday = () => {
    const todayKey = getTodayDateKey();
    const todayMonth = getMonthKeyFromDate(todayKey);
    if (todayMonth === monthKey) {
      const todayDay = Math.min(daysInMonth, parseInt(todayKey.slice(8, 10), 10) || daysInMonth);
      setFromDay(1);
      setToDay(todayDay);
    } else {
      setFromDay(1);
      setToDay(daysInMonth);
    }
  };

  const handleCopyWhatsApp = async () => {
    const text = generateMtdWhatsAppReport({
      scopeTitle,
      monthLabel: formatMonthLabel(monthKey),
      rangeLabel,
      activeDays,
      totalRangeDays: rangeDateKeys.length,
      mtdRecord,
      outletBreakdown,
    });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const visibleDailyRows = showActiveDaysOnly
    ? dailyRows.filter((r) => r.totals.hasData)
    : dailyRows;

  const renderConsolidatedRow = (key: MainKpiKey, label: string, isPrimary: boolean) => {
    const val = mtdRecord.kpis[key];
    const pct = calcAchievement(val.actual, val.target);
    const badge = getAchievementBadgeStyle(pct);

    return (
      <tr key={key} className="border-b border-white/80">
        <td
          className={`px-3.5 py-2.5 text-sm ${
            isPrimary
              ? 'bg-[#4472C4] text-white font-semibold'
              : 'bg-[#D9E1F2] text-slate-900 font-medium pl-6'
          }`}
        >
          {label}
        </td>
        <td
          className={`px-3 py-2.5 text-center font-mono text-sm font-bold tabular-nums border-l border-white/60 ${
            isPrimary ? 'bg-[#4472C4] text-white' : 'bg-[#D9E1F2] text-slate-900'
          }`}
        >
          {val.target}
        </td>
        <td
          className={`px-3 py-2.5 text-center font-mono text-sm font-bold tabular-nums border-l border-white/60 ${
            isPrimary ? 'bg-[#4472C4] text-white' : 'bg-[#D9E1F2] text-slate-900'
          }`}
        >
          {val.actual}
        </td>
        <td
          className="px-3 py-2.5 text-center font-mono text-sm font-extrabold tabular-nums border-l border-white/60"
          style={{ backgroundColor: badge.bg, color: badge.text }}
        >
          {pct}%
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Month / Day Range Filter Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0B1F3A] tracking-tight">
              Monthly Month-to-Date (MTD) Report
            </h2>
            <p className="text-xs text-slate-500">
              Cumulative KPI totals from Day 1 to Day {daysInMonth} ({formatMonthLabel(monthKey)})
              {loading ? ' • Loading Firestore data...' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Scope Selector (State vs Individual Outlet for Admin; locked Outlet for Store PIN) */}
            <div className="relative min-w-[220px]">
              <Building2 className="w-4 h-4 text-[#0052CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="mtd-scope-select"
                value={effectiveScope}
                disabled={!isAdmin}
                onChange={(e) => setScope(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052CC] disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              >
                {isAdmin && (
                  <optgroup label="Regional / Zone Consolidated">
                    <option value="state-all">★ URSELPJ State (All 9 Outlets)</option>
                    <option value="zone-selangor">★ UR SELANGOR (7 Outlets)</option>
                    <option value="zone-petaling-jaya">★ UR PETALING JAYA (2 Outlets)</option>
                  </optgroup>
                )}
                <optgroup label="Individual Outlets">
                  {OUTLETS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {/* Month Picker */}
            <div className="flex items-center bg-slate-50 border border-slate-300 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, -1))}
                aria-label="Previous month"
                className="px-2.5 py-2 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <label className="relative flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer">
                <Calendar className="w-4 h-4 text-[#FF6B00] shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                  {formatMonthLabel(monthKey)}
                </span>
                <input
                  type="month"
                  value={monthKey}
                  onChange={(e) => e.target.value && setMonthKey(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  aria-label="Select month"
                />
              </label>
              <button
                type="button"
                onClick={() => setMonthKey(shiftMonthKey(monthKey, 1))}
                aria-label="Next month"
                className="px-2.5 py-2 hover:bg-slate-200/70 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Day Range Controls (Day 1 to Day 30/31 or custom MTD window like 14 Dec – 16 Dec) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Filter className="w-3.5 h-3.5 text-[#0052CC]" />
              Date Range:
            </span>

            <select
              aria-label="From Day"
              value={clampedFrom}
              onChange={(e) => {
                const nextFrom = Number(e.target.value);
                setFromDay(nextFrom);
                if (nextFrom > toDay) setToDay(nextFrom);
              }}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 cursor-pointer"
            >
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d} ({String(d).padStart(2, '0')}/{monthKey.slice(5, 7)})
                </option>
              ))}
            </select>

            <span className="text-xs font-bold text-slate-400">to</span>

            <select
              aria-label="To Day"
              value={clampedTo}
              onChange={(e) => {
                const nextTo = Number(e.target.value);
                setToDay(nextTo);
                if (nextTo < fromDay) setFromDay(nextTo);
              }}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 cursor-pointer"
            >
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d} ({String(d).padStart(2, '0')}/{monthKey.slice(5, 7)})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFromDay(1);
                setToDay(daysInMonth);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                clampedFrom === 1 && clampedTo === daysInMonth
                  ? 'bg-[#0052CC] text-white border-[#0052CC]'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
              }`}
            >
              Full Month (1 – {daysInMonth})
            </button>
            <button
              type="button"
              onClick={handleSetMtdUpToToday}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-50 hover:bg-orange-100 text-[#E05A00] border border-orange-200 transition-colors cursor-pointer"
            >
              MTD up to Today
            </button>
          </div>
        </div>
      </div>

      {/* Top 4 MTD Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">MTD Total Sales</span>
            <TrendingUp className="w-4 h-4 text-[#0052CC]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
              {mtdTotals.totalActual}
            </span>
            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
              / {mtdTotals.totalTarget}
            </span>
          </div>
          <div className="mt-2">
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-lg font-mono text-xs font-extrabold border tabular-nums"
              style={{
                backgroundColor: totalAchBadge.bg,
                color: totalAchBadge.text,
                borderColor: totalAchBadge.border,
              }}
            >
              {mtdTotals.totalAchievement}% Ach
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">MTD Walk-In</span>
            <Users className="w-4 h-4 text-[#FF6B00]" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
            {mtdRecord.totalWalkIn}
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-2">{rangeLabel}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">MTD Conversion</span>
            <Percent className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0052CC] tabular-nums">
            {mtdTotals.salesConversion}%
          </p>
          <p className="text-[11px] font-medium text-slate-400 mt-2">
            {mtdTotals.totalActual} sales ÷ {mtdRecord.totalWalkIn} WI
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Days Recorded</span>
            <CalendarDays className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
            {activeDays}
            <span className="text-sm font-bold text-slate-400"> / {rangeDateKeys.length}</span>
          </p>
          <p className="text-[11px] font-medium text-slate-500 mt-2">
            Avg <strong className="font-mono text-[#0B1F3A]">{dailyAvgSales}</strong> sales / active day
          </p>
        </div>
      </div>

      {/* One-Click Monthly MTD Export Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
              One-Click Monthly MTD Exports ({rangeLabel})
            </p>
            <p className="text-[11px] text-slate-500">
              Download MTD PNG report card, copy WhatsApp summary, or export Day 1–{daysInMonth} CSV
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewUrl(renderOfficialReportCardDataUrl(reportCardOptions))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
            <button
              type="button"
              id="btn-download-mtd-png"
              onClick={() => downloadOfficialReportCardPng(reportCardOptions, `MTD_${scopeSlug}`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#0052CC] hover:bg-[#003D99] text-white shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              MTD Report Card (PNG)
            </button>
            <button
              type="button"
              id="btn-copy-mtd-wa"
              onClick={handleCopyWhatsApp}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition-colors cursor-pointer ${
                copied ? 'bg-emerald-600' : 'bg-[#16A34A] hover:bg-[#15803D]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <MessageSquareText className="w-3.5 h-3.5" />}
              {copied ? 'Copied MTD Report!' : 'Copy WhatsApp MTD'}
            </button>
            <button
              type="button"
              id="btn-export-mtd-csv"
              onClick={() =>
                exportMonthlyMtdCsv({
                  scopeSlug,
                  scopeTitle,
                  monthKey,
                  dailyRows: dailyRows.map((r) => ({
                    dateKey: r.dateKey,
                    record: r.record,
                    statusLabel: r.statusLabel,
                  })),
                  mtdRecord,
                  outletBreakdown,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#FF6B00] hover:bg-[#E05A00] text-white shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Monthly CSV
            </button>
          </div>
        </div>
      </div>

      {/* State View Only: 9-Outlet MTD Performance Ranking */}
      {isStateScope && outletBreakdown && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-[#0B1F3A] text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#FF6B00]" />
              <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                {groupOutlets.length}-Outlet MTD Performance Ranking ({rangeLabel})
              </h3>
            </div>
            <span className="text-[11px] text-blue-200 hidden sm:inline">
              Click any store to view its Day 1–{daysInMonth} breakdown
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                  <th className="py-2.5 px-3 text-center w-12">#</th>
                  <th className="py-2.5 px-3 text-left">Outlet Name</th>
                  <th className="py-2.5 px-3 text-center">Days</th>
                  <th className="py-2.5 px-3 text-center">MTD Target</th>
                  <th className="py-2.5 px-3 text-center">MTD Actual</th>
                  <th className="py-2.5 px-3 text-center">Ach %</th>
                  <th className="py-2.5 px-3 text-center">MTD Walk-In</th>
                  <th className="py-2.5 px-3 text-center">Conv %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outletBreakdown.map((item, idx) => {
                  const outletObj = OUTLETS.find((o) => o.name === item.outletName);
                  const badge = getAchievementBadgeStyle(item.totalAchievement);
                  return (
                    <tr
                      key={item.outletName}
                      onClick={() => outletObj && setScope(outletObj.id)}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-extrabold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-xs sm:text-sm font-bold text-[#0B1F3A] flex items-center gap-1.5">
                        <span>{item.outletName}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs text-slate-600 tabular-nums">
                        {item.activeDays}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {item.totalTarget}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-sm font-extrabold text-[#0052CC] tabular-nums">
                        {item.totalActual}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className="inline-block px-2 py-0.5 rounded-md font-mono text-xs font-extrabold tabular-nums"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          {item.totalAchievement}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {item.totalWalkIn}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-extrabold text-[#0B1F3A] tabular-nums">
                        {item.salesConversion}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Consolidated MTD KPI Summary Table (Official Spreadsheet Layout) */}
      <div className="bg-white rounded-2xl border-2 border-[#0B1F3A] shadow-sm overflow-hidden">
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-extrabold text-[#0B1F3A]">
            {scopeTitle} — Consolidated KPI Summary
          </span>
          <span className="font-mono text-xs sm:text-sm font-extrabold text-[#0052CC]">
            Period: {rangeLabel}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse">
            <thead>
              <tr className="bg-[#00B050] text-white text-xs sm:text-sm font-extrabold">
                <th className="py-2.5 px-3.5 text-left w-[40%]">KPI</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">MTD Target</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">MTD Actual</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">Achievement</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#FFC000] text-[#0B1F3A] border-y border-slate-900">
                <td colSpan={4} className="py-2 text-center text-xs sm:text-sm font-extrabold tracking-wide">
                  CONSUMER
                </td>
              </tr>
              {renderConsolidatedRow('ufConsumer', 'UF Consumer', true)}
              <tr className="border-b border-white/80">
                <td colSpan={3} className="bg-[#4472C4] text-white px-3.5 py-2 text-sm font-semibold">
                  Content
                </td>
                <td className="bg-[#7F7F7F] border-l border-white/60" />
              </tr>
              {renderConsolidatedRow('ufTvPack', 'UF TV Pack (NI + Inbased)', false)}
              {renderConsolidatedRow('ufOtt', 'UF OTT (NI + Inbased)', false)}
              {renderConsolidatedRow('umConsumer', 'UM Consumer', true)}

              <tr className="border-t-2 border-slate-900 border-b border-white">
                <td className="bg-[#D9E1F2] text-slate-900 px-3.5 py-2 text-sm font-medium">
                  UNI5G 39 &amp; 69
                </td>
                <td
                  colSpan={2}
                  className="bg-[#D9E1F2] text-slate-900 text-center font-mono text-sm font-bold border-l border-white tabular-nums"
                >
                  {mtdRecord.breakdown.uni5g3969}
                </td>
                <td
                  rowSpan={2}
                  className="text-center font-mono text-base font-extrabold border-l border-white border-b-2 border-b-slate-900 tabular-nums"
                  style={{ backgroundColor: simBadge.bg, color: simBadge.text }}
                >
                  {mtdTotals.simContractPct}%
                </td>
              </tr>
              <tr className="border-b-2 border-slate-900">
                <td className="bg-[#D9E1F2] text-slate-900 px-3.5 py-2 text-sm font-medium">
                  SIM Contract (30%)
                </td>
                <td
                  colSpan={2}
                  className="bg-[#D9E1F2] text-slate-900 text-center font-mono text-sm font-bold border-l border-white tabular-nums"
                >
                  {mtdRecord.breakdown.simContract30}
                </td>
              </tr>

              <tr className="border-b border-white/80">
                <td colSpan={3} className="bg-[#4472C4] text-white px-3.5 py-2 text-sm font-semibold">
                  Mobile Device
                </td>
                <td className="bg-[#7F7F7F] border-l border-white/60" />
              </tr>
              {renderConsolidatedRow('ezOwn', 'EzOwn', false)}
              {renderConsolidatedRow('deviceBundle', 'Device Bundle', false)}

              <tr className="bg-[#FFC000] text-[#0B1F3A] border-y border-slate-900">
                <td colSpan={4} className="py-2 text-center text-xs sm:text-sm font-extrabold tracking-wide">
                  SME
                </td>
              </tr>
              {renderConsolidatedRow('ufSme', 'UF SME', true)}
              {renderConsolidatedRow('businessSolution', 'Business Solution', true)}
              {renderConsolidatedRow('umSme', 'UM SME (SS+LS)', true)}

              <tr className="bg-[#FFC000] text-[#0B1F3A] border-y border-slate-900">
                <td colSpan={4} className="py-2 text-center text-xs sm:text-sm font-extrabold tracking-wide">
                  SMART DEVICES / SMART HOME
                </td>
              </tr>
              {renderConsolidatedRow('smartHome', 'Smart Home', true)}
              {renderConsolidatedRow('smartDevices', 'Smart Devices', true)}

              <tr className="border-t-2 border-slate-900 bg-white font-extrabold text-slate-900">
                <td className="px-3.5 py-3 text-sm sm:text-base">MTD Total Sales:</td>
                <td className="px-3 py-3 text-center font-mono text-base tabular-nums">
                  {mtdTotals.totalTarget}
                </td>
                <td className="px-3 py-3 text-center font-mono text-base tabular-nums">
                  {mtdTotals.totalActual}
                </td>
                <td
                  className="px-3 py-3 text-center font-mono text-base font-extrabold tabular-nums"
                  style={{ backgroundColor: totalAchBadge.bg, color: totalAchBadge.text }}
                >
                  {mtdTotals.totalAchievement}%
                </td>
              </tr>
              <tr className="bg-white font-extrabold text-slate-900 border-t border-slate-100">
                <td className="px-3.5 py-2.5 text-sm sm:text-base">MTD Total Walk In:</td>
                <td className="px-3 py-2.5 text-center font-mono text-base tabular-nums">
                  {mtdRecord.totalWalkIn}
                </td>
                <td colSpan={2} />
              </tr>
              <tr className="bg-white font-extrabold text-slate-900 border-t border-slate-100">
                <td className="px-3.5 py-2.5 text-sm sm:text-base">MTD Sales Conversion %:</td>
                <td className="px-3 py-2.5 text-center font-mono text-base text-[#0052CC] tabular-nums">
                  {mtdTotals.salesConversion}%
                </td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Day-by-Day Calendar Breakdown Table (Day 1 to Day 31/30) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-[#0B1F3A] text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
              Daily Breakdown ({rangeLabel})
            </h3>
            <p className="text-[11px] text-blue-200">
              Click any date row to open that day&apos;s live tracker
            </p>
          </div>
          <div className="inline-flex items-center bg-white/10 rounded-xl p-1 border border-white/15">
            <button
              type="button"
              onClick={() => setShowActiveDaysOnly(false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                !showActiveDaysOnly ? 'bg-[#FF6B00] text-white' : 'text-blue-200 hover:text-white'
              }`}
            >
              All Days ({dailyRows.length})
            </button>
            <button
              type="button"
              onClick={() => setShowActiveDaysOnly(true)}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                showActiveDaysOnly ? 'bg-[#0052CC] text-white' : 'text-blue-200 hover:text-white'
              }`}
            >
              Active Days ({activeDays})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                <th className="py-2.5 px-3 text-left">Date &amp; Day</th>
                <th className="py-2.5 px-2.5 text-center">Target</th>
                <th className="py-2.5 px-2.5 text-center">Actual</th>
                <th className="py-2.5 px-2.5 text-center">Ach %</th>
                <th className="py-2.5 px-2.5 text-center">Walk-In</th>
                <th className="py-2.5 px-2.5 text-center">Conv %</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDailyRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    No sales records found for {rangeLabel}.
                  </td>
                </tr>
              ) : (
                visibleDailyRows.map((row) => {
                  const badge = getAchievementBadgeStyle(row.totals.totalAchievement);
                  const isToday = row.dateKey === getTodayDateKey();
                  const weekday = formatShortWeekday(row.dateKey);
                  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
                  return (
                    <tr
                      key={row.dateKey}
                      onClick={() =>
                        onJumpToDate(row.dateKey, isStateScope ? undefined : effectiveScope)
                      }
                      className={`hover:bg-blue-50/40 cursor-pointer transition-colors ${
                        !row.totals.hasData ? 'opacity-55' : ''
                      } ${isToday ? 'bg-blue-50/30' : ''}`}
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                            {formatDisplayDate(row.dateKey)}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              isWeekend
                                ? 'bg-orange-100 text-[#E05A00]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {weekday}
                          </span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FF6B00] text-white text-[9px] font-sans font-extrabold uppercase">
                              Today
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {row.totals.totalTarget}
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono text-xs font-extrabold text-[#0052CC] tabular-nums">
                        {row.totals.totalActual}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        {row.totals.hasData ? (
                          <span
                            className="inline-block px-2 py-0.5 rounded font-mono text-[11px] font-extrabold tabular-nums"
                            style={{ backgroundColor: badge.bg, color: badge.text }}
                          >
                            {row.totals.totalAchievement}%
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                        {row.record.totalWalkIn}
                      </td>
                      <td className="py-2 px-2.5 text-center font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                        {row.totals.hasData ? `${row.totals.salesConversion}%` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            row.statusLabel.includes('Declared')
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.statusLabel === 'In Progress'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-[#0B1F3A] font-extrabold text-[#0B1F3A]">
                <td className="py-3 px-3 text-xs sm:text-sm">
                  MTD TOTAL ({rangeLabel})
                </td>
                <td className="py-3 px-2.5 text-center font-mono text-sm tabular-nums">
                  {mtdTotals.totalTarget}
                </td>
                <td className="py-3 px-2.5 text-center font-mono text-sm text-[#0052CC] tabular-nums">
                  {mtdTotals.totalActual}
                </td>
                <td className="py-3 px-2.5 text-center">
                  <span
                    className="inline-block px-2 py-0.5 rounded font-mono text-xs font-extrabold tabular-nums"
                    style={{ backgroundColor: totalAchBadge.bg, color: totalAchBadge.text }}
                  >
                    {mtdTotals.totalAchievement}%
                  </span>
                </td>
                <td className="py-3 px-2.5 text-center font-mono text-sm tabular-nums">
                  {mtdRecord.totalWalkIn}
                </td>
                <td className="py-3 px-2.5 text-center font-mono text-sm text-[#0052CC] tabular-nums">
                  {mtdTotals.salesConversion}%
                </td>
                <td className="py-3 px-3 text-right text-xs font-bold text-slate-600">
                  {activeDays} active days
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* High-Res MTD Report Card PNG Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-bold">
                {scopeTitle} — Report Card Preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadOfficialReportCardPng(reportCardOptions, `MTD_${scopeSlug}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FF6B00] hover:bg-[#E05A00] text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 max-h-[80vh] overflow-auto flex justify-center">
              <img
                src={previewUrl}
                alt="URSELPJ Monthly MTD Report Card"
                className="max-w-full h-auto rounded-md shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
