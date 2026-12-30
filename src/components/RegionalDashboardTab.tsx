import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CircleDashed,
  ArrowUpRight,
  TrendingUp,
  Users,
  Percent,
  Store,
  Copy,
} from 'lucide-react';
import {
  aggregateRegionalRecords,
  calcAchievement,
  calcRecordTotals,
  getAchievementBadgeStyle,
  getSimContractBadgeStyle,
  getOutletsByZone,
  getZoneMeta,
  type RegionalZone,
  type AuthSession,
  type OutletConfig,
  type OutletDayRecord,
  type MainKpiKey,
} from '../types/kpi';
import {
  formatDisplayDate,
  formatMonthLabel,
  getMonthKeyFromDate,
  isLastDayOfMonth,
  isOutletClosedDay,
} from '../lib/dateUtils';
import { generateRegionalWhatsAppReport } from '../lib/exporters';
import { ExportToolbar } from './ExportToolbar';
import { RegionalPerformanceAnalytics } from './RegionalPerformanceAnalytics';
import { RegionalChartsPanel } from './RegionalChartsPanel';
import { DatePickerCalendar } from './DatePickerCalendar';

interface RegionalDashboardTabProps {
  session: AuthSession;
  dateKey: string;
  yesterdayDateKey: string;
  onChangeDate: (dateKey: string) => void;
  recordsByOutlet: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet: Record<string, OutletDayRecord>;
  monthRecordsByDate?: Record<string, Record<string, OutletDayRecord>>;
  onJumpToOutlet: (outletId: string) => void;
  onFillMissingTargets?: (outletsToFill: OutletConfig[]) => Promise<{ filledCount: number }>;
}

export const RegionalDashboardTab: React.FC<RegionalDashboardTabProps> = ({
  session,
  dateKey,
  yesterdayDateKey,
  onChangeDate,
  recordsByOutlet,
  yesterdayRecordsByOutlet,
  monthRecordsByDate,
  onJumpToOutlet,
  onFillMissingTargets,
}) => {
  const [activeZone, setActiveZone] = useState<RegionalZone>('all');
  const [fillingTargets, setFillingTargets] = useState(false);
  const [fillNotice, setFillNotice] = useState<string | null>(null);

  const zoneOutlets = getOutletsByZone(activeZone);
  const zoneMeta = getZoneMeta(activeZone);

  const openMissingTargetOutlets = zoneOutlets.filter((o) => {
    if (isOutletClosedDay(o.id, dateKey)) return false;
    const rec = recordsByOutlet[o.id];
    if (rec?.eodStatus === 'declared') return false;
    return !rec || calcRecordTotals(rec).totalTarget === 0;
  });

  const handleClickFillTargets = async () => {
    if (!onFillMissingTargets || openMissingTargetOutlets.length === 0) return;
    setFillingTargets(true);
    setFillNotice(null);
    try {
      const { filledCount } = await onFillMissingTargets(openMissingTargetOutlets);
      setFillNotice(
        filledCount > 0
          ? `Copied previous open day targets to ${filledCount} open ${filledCount === 1 ? 'outlet' : 'outlets'}!`
          : 'No previous targets found in the past 7 days.'
      );
      setTimeout(() => setFillNotice(null), 4000);
    } finally {
      setFillingTargets(false);
    }
  };

  const zoneRecordsByOutlet: Record<string, OutletDayRecord> = {};
  for (const o of zoneOutlets) {
    if (recordsByOutlet[o.id]) zoneRecordsByOutlet[o.id] = recordsByOutlet[o.id];
  }

  const agg = aggregateRegionalRecords(dateKey, recordsByOutlet, zoneOutlets);
  const aggTotals = calcRecordTotals(agg);
  const yestAgg = aggregateRegionalRecords(yesterdayDateKey, yesterdayRecordsByOutlet, zoneOutlets);
  const yestTotals = calcRecordTotals(yestAgg);
  const totalAchBadge = getAchievementBadgeStyle(aggTotals.totalAchievement);
  const simBadge = getSimContractBadgeStyle(aggTotals.simContractPct);
  const yestShort = formatDisplayDate(yesterdayDateKey).slice(0, 5);

  const salesDiff = aggTotals.totalActual - yestTotals.totalActual;
  const walkInDiff = agg.totalWalkIn - yestAgg.totalWalkIn;
  const convDiff = aggTotals.salesConversion - yestTotals.salesConversion;

  const renderMiniDelta = (diff: number, yestLabel: string, suffix = '') => {
    if (!yestTotals.hasData) {
      return <span className="text-[11px] font-medium text-slate-400">No data on {yestShort}</span>;
    }
    const isUp = diff > 0;
    const isDown = diff < 0;
    return (
      <span
        className={`text-[11px] font-bold font-mono tabular-nums ${
          isUp ? 'text-emerald-700' : isDown ? 'text-red-600' : 'text-slate-500'
        }`}
      >
        {isUp ? `▲ +${diff}${suffix}` : isDown ? `▼ ${diff}${suffix}` : `— 0${suffix}`}{' '}
        <span className="font-sans font-medium text-slate-400">vs {yestLabel}</span>
      </span>
    );
  };

  let declaredCount = 0;
  let inProgressCount = 0;
  let noDataCount = 0;

  const outletSummaries = zoneOutlets.map((outlet) => {
    const rec = recordsByOutlet[outlet.id];
    const totals = rec ? calcRecordTotals(rec) : null;
    const status: 'declared' | 'in_progress' | 'no_data' =
      rec?.eodStatus === 'declared'
        ? 'declared'
        : totals?.hasData
          ? 'in_progress'
          : 'no_data';

    if (status === 'declared') declaredCount++;
    else if (status === 'in_progress') inProgressCount++;
    else noDataCount++;

    return { outlet, rec, totals, status };
  });

  const renderConsolidatedRow = (key: MainKpiKey, label: string, isPrimary: boolean) => {
    const val = agg.kpis[key];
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
      {/* Header Strip with Date Picker & Zone Switcher (All URSELPJ / SELANGOR / PETALING JAYA) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0B1F3A] tracking-tight">
              {activeZone === 'selangor'
                ? 'UR SELANGOR Regional Dashboard (7 Outlets)'
                : activeZone === 'petaling-jaya'
                  ? 'UR PETALING JAYA Regional Dashboard (2 Outlets)'
                  : 'URSELPJ Regional Master Dashboard (9 Outlets)'}
            </h2>
            <p className="text-xs text-slate-500">
              {activeZone === 'selangor'
                ? 'Shah Alam, Setapak, Kepong, Bukit Raja, Kuala Selangor, Kuala Kubu Bharu & Banting'
                : activeZone === 'petaling-jaya'
                  ? 'Kajang & Damansara Utama'
                  : 'Real-time consolidated KPI performance across all 9 Selangor & Petaling Jaya outlets'}
            </p>
          </div>

          <div className="self-start sm:self-auto">
            <DatePickerCalendar
              dateKey={dateKey}
              onChangeDate={onChangeDate}
              align="right"
            />
          </div>
        </div>

        {/* 3-Way Regional Zone Filter Pills + One-Click Fill Missing Targets */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
              Region View:
            </span>
            {(
              [
                { id: 'all', label: 'All URSELPJ (9 Outlets)' },
                { id: 'selangor', label: 'SELANGOR (7 Outlets)' },
                { id: 'petaling-jaya', label: 'PETALING JAYA (2 Outlets)' },
              ] as const
            ).map((z) => {
              const active = activeZone === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  id={`btn-zone-${z.id}`}
                  onClick={() => setActiveZone(z.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    active
                      ? z.id === 'selangor'
                        ? 'bg-[#0052CC] text-white border-[#0052CC] shadow-xs'
                        : z.id === 'petaling-jaya'
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00] shadow-xs'
                          : 'bg-[#0B1F3A] text-white border-[#0B1F3A] shadow-xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {z.label}
                </button>
              );
            })}
          </div>

          {onFillMissingTargets && openMissingTargetOutlets.length > 0 && (
            <button
              type="button"
              id="btn-fill-open-targets"
              disabled={fillingTargets}
              onClick={handleClickFillTargets}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-[#0052CC] border border-blue-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {fillingTargets
                ? 'Filling Targets...'
                : `Fill Open Outlets' Targets (${openMissingTargetOutlets.length})`}
            </button>
          )}
        </div>

        {fillNotice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3 py-2 text-xs font-bold">
            {fillNotice}
          </div>
        )}
      </div>

      {/* Top Regional KPI Summary Cards (with Yesterday vs Today deltas) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Regional Sales</span>
            <TrendingUp className="w-4 h-4 text-[#0052CC]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
              {aggTotals.totalActual}
            </span>
            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
              / {aggTotals.totalTarget}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-lg font-mono text-[11px] font-extrabold border tabular-nums"
              style={{
                backgroundColor: totalAchBadge.bg,
                color: totalAchBadge.text,
                borderColor: totalAchBadge.border,
              }}
            >
              {aggTotals.totalAchievement}% Ach
            </span>
            {renderMiniDelta(salesDiff, `${yestTotals.totalActual} (${yestShort})`)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Walk-In</span>
            <Users className="w-4 h-4 text-[#FF6B00]" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
            {agg.totalWalkIn}
          </p>
          <div className="mt-2">
            {renderMiniDelta(walkInDiff, `${yestAgg.totalWalkIn} (${yestShort})`)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">Sales Conversion</span>
            <Percent className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0052CC] tabular-nums">
            {aggTotals.salesConversion}%
          </p>
          <div className="mt-2">
            {renderMiniDelta(convDiff, `${yestTotals.salesConversion}% (${yestShort})`, '%')}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider">EOD Submissions</span>
            <Store className="w-4 h-4 text-[#0B1F3A]" />
          </div>
          <p className="font-mono text-2xl font-extrabold text-[#0B1F3A] tabular-nums">
            {declaredCount}
            <span className="text-sm font-bold text-slate-400"> / {zoneOutlets.length}</span>
          </p>
          <p className="text-[11px] font-medium text-slate-500 mt-2">
            <span className="text-amber-700 font-bold">{inProgressCount} live</span> •{' '}
            <span className="text-slate-400 font-bold">{noDataCount} no data</span>
          </p>
        </div>
      </div>

      {/* Outlet Submission Tracker */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F3A]">
              Outlet Submission Tracker — {zoneMeta.label}
            </h3>
            <p className="text-[11px] text-slate-500">
              {session.role === 'regional_admin'
                ? 'Click any outlet card to inspect or amend its live tracker'
                : 'Live submission status across URSELPJ stores'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Declared ({declaredCount})
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> In Progress ({inProgressCount})
            </span>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <span className="w-2 h-2 rounded-full bg-slate-300" /> No Data ({noDataCount})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {outletSummaries.map(({ outlet, rec, totals, status }) => {
            const achBadge = getAchievementBadgeStyle(totals?.totalAchievement ?? 0);
            const canClick = session.role === 'regional_admin' || session.outletId === outlet.id;

            const statusConfig =
              status === 'declared'
                ? {
                    pillBg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
                    cardBorder: 'border-emerald-200/80 hover:border-emerald-400',
                    label: 'Declared',
                    Icon: CheckCircle2,
                  }
                : status === 'in_progress'
                  ? {
                      pillBg: 'bg-amber-100 text-amber-900 border-amber-200',
                      cardBorder: 'border-amber-200/80 hover:border-amber-400',
                      label: 'In Progress',
                      Icon: Clock,
                    }
                  : {
                      pillBg: 'bg-slate-100 text-slate-500 border-slate-200',
                      cardBorder: 'border-slate-200 hover:border-slate-300',
                      label: 'No Data',
                      Icon: CircleDashed,
                    };

            const StatusIcon = statusConfig.Icon;

            return (
              <button
                key={outlet.id}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onJumpToOutlet(outlet.id)}
                className={`text-left rounded-xl border p-3.5 transition-all bg-slate-50/40 hover:bg-white hover:shadow-xs ${statusConfig.cardBorder} ${
                  canClick ? 'cursor-pointer group' : 'cursor-default opacity-90'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0B1F3A] truncate flex items-center gap-1">
                      {outlet.shortName}
                      {canClick && (
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0052CC] transition-colors shrink-0" />
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">{outlet.name}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${statusConfig.pillBg}`}
                  >
                    <StatusIcon className="w-3 h-3" />
                    {statusConfig.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Sales</span>
                    <span className="font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                      {totals?.totalActual ?? 0}
                      <span className="text-slate-400 font-semibold">/{totals?.totalTarget ?? 0}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Ach %</span>
                    <span
                      className="inline-block font-mono text-[11px] font-extrabold px-1.5 py-0.2 rounded tabular-nums"
                      style={{ backgroundColor: achBadge.bg, color: achBadge.text }}
                    >
                      {totals?.totalAchievement ?? 0}%
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Conv %</span>
                    <span className="font-mono text-xs font-extrabold text-[#0052CC] tabular-nums">
                      {totals?.salesConversion ?? 0}%
                    </span>
                    <span className="block text-[10px] font-mono text-slate-400 tabular-nums">
                      {rec?.totalWalkIn ?? 0} WI
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* EOD Export Toolbar (Zone-Aware Regional Master View) */}
      <ExportToolbar
        reportCardOptions={{
          titleLabel: zoneMeta.reportTitle,
          dateKey,
          record: agg,
          subtitleNote: `EOD DECLARED: ${declaredCount}/${zoneOutlets.length} OUTLETS`,
        }}
        fileSlug={zoneMeta.slug}
        whatsAppText={generateRegionalWhatsAppReport(
          dateKey,
          recordsByOutlet,
          zoneOutlets,
          zoneMeta.reportTitle,
          yesterdayDateKey,
          yesterdayRecordsByOutlet,
          monthRecordsByDate
        )}
        dateKey={dateKey}
        allRecordsByOutlet={zoneRecordsByOutlet}
        monthEndNote={
          isLastDayOfMonth(dateKey)
            ? `Full-Month ${formatMonthLabel(getMonthKeyFromDate(dateKey))} Executive Summary (Achieved, Gap, Moving Forward)`
            : undefined
        }
      />

      {/* Interactive Visual Analytics & Charts (Zone-Aware) */}
      <RegionalChartsPanel
        zone={activeZone}
        dateKey={dateKey}
        yesterdayDateKey={yesterdayDateKey}
        recordsByOutlet={recordsByOutlet}
        yesterdayRecordsByOutlet={yesterdayRecordsByOutlet}
        onJumpToOutlet={onJumpToOutlet}
      />

      {/* Yesterday vs Today Performance Comparison & Highest/Lowest by KPI Element */}
      <RegionalPerformanceAnalytics
        zone={activeZone}
        dateKey={dateKey}
        yesterdayDateKey={yesterdayDateKey}
        recordsByOutlet={recordsByOutlet}
        yesterdayRecordsByOutlet={yesterdayRecordsByOutlet}
        onJumpToOutlet={onJumpToOutlet}
      />

      {/* High-Contrast Official Spreadsheet Consolidated KPI Table */}
      <div className="bg-white rounded-2xl border-2 border-[#0B1F3A] shadow-sm overflow-hidden">
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-extrabold text-[#0B1F3A]">
            {activeZone === 'selangor'
              ? 'UR SELANGOR Consolidated KPI Summary (7 Outlets)'
              : activeZone === 'petaling-jaya'
                ? 'UR PETALING JAYA Consolidated KPI Summary (2 Outlets)'
                : 'URSELPJ Consolidated KPI Summary (9 Outlets)'}
          </span>
          <span className="font-mono text-sm font-extrabold text-[#0B1F3A]">
            Date: {formatDisplayDate(dateKey)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse">
            <thead>
              <tr className="bg-[#00B050] text-white text-xs sm:text-sm font-extrabold">
                <th className="py-2.5 px-3.5 text-left w-[40%]">KPI</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">Target</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">Actual</th>
                <th className="py-2.5 px-3 text-center w-[20%] border-l border-white/70">Achievement</th>
              </tr>
            </thead>
            <tbody>
              {/* CONSUMER */}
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

              {/* Breakdown Rows under UM Consumer */}
              <tr className="border-t-2 border-slate-900 border-b border-white">
                <td className="bg-[#D9E1F2] text-slate-900 px-3.5 py-2 text-sm font-medium">
                  UNI5G 39 &amp; 69
                </td>
                <td
                  colSpan={2}
                  className="bg-[#D9E1F2] text-slate-900 text-center font-mono text-sm font-bold border-l border-white tabular-nums"
                >
                  {agg.breakdown.uni5g3969}
                </td>
                <td
                  rowSpan={2}
                  className="text-center font-mono text-base font-extrabold border-l border-white border-b-2 border-b-slate-900 tabular-nums"
                  style={{ backgroundColor: simBadge.bg, color: simBadge.text }}
                >
                  {aggTotals.simContractPct}%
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
                  {agg.breakdown.simContract30}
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

              {/* SME */}
              <tr className="bg-[#FFC000] text-[#0B1F3A] border-y border-slate-900">
                <td colSpan={4} className="py-2 text-center text-xs sm:text-sm font-extrabold tracking-wide">
                  SME
                </td>
              </tr>
              {renderConsolidatedRow('ufSme', 'UF SME', true)}
              {renderConsolidatedRow('businessSolution', 'Business Solution', true)}
              {renderConsolidatedRow('umSme', 'UM SME (SS+LS)', true)}

              {/* SMART DEVICES / SMART HOME */}
              <tr className="bg-[#FFC000] text-[#0B1F3A] border-y border-slate-900">
                <td colSpan={4} className="py-2 text-center text-xs sm:text-sm font-extrabold tracking-wide">
                  SMART DEVICES / SMART HOME
                </td>
              </tr>
              {renderConsolidatedRow('smartHome', 'Smart Home', true)}
              {renderConsolidatedRow('smartDevices', 'Smart Devices', true)}

              {/* SUMMARY FOOTER */}
              <tr className="border-t-2 border-slate-900 bg-white font-extrabold text-slate-900">
                <td className="px-3.5 py-3 text-sm sm:text-base">Total Sales:</td>
                <td className="px-3 py-3 text-center font-mono text-base tabular-nums">
                  {aggTotals.totalTarget}
                </td>
                <td className="px-3 py-3 text-center font-mono text-base tabular-nums">
                  {aggTotals.totalActual}
                </td>
                <td
                  className="px-3 py-3 text-center font-mono text-base font-extrabold tabular-nums"
                  style={{ backgroundColor: totalAchBadge.bg, color: totalAchBadge.text }}
                >
                  {aggTotals.totalAchievement}%
                </td>
              </tr>
              <tr className="bg-white font-extrabold text-slate-900 border-t border-slate-100">
                <td className="px-3.5 py-2.5 text-sm sm:text-base">Total Walk In:</td>
                <td className="px-3 py-2.5 text-center font-mono text-base tabular-nums">
                  {agg.totalWalkIn}
                </td>
                <td colSpan={2} />
              </tr>
              <tr className="bg-white font-extrabold text-slate-900 border-t border-slate-100">
                <td className="px-3.5 py-2.5 text-sm sm:text-base">Sales Conversion %:</td>
                <td className="px-3 py-2.5 text-center font-mono text-base text-[#0052CC] tabular-nums">
                  {aggTotals.salesConversion}%
                </td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
