import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Trophy,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Download,
  Eye,
  X,
} from 'lucide-react';
import {
  KPI_DEFINITIONS,
  aggregateRegionalRecords,
  calcAchievement,
  calcRecordTotals,
  getAchievementBadgeStyle,
  getOutletsByZone,
  getZoneMeta,
  type RegionalZone,
  type OutletDayRecord,
  type MainKpiKey,
} from '../types/kpi';
import { formatDisplayDate } from '../lib/dateUtils';
import {
  downloadRegionalComparisonPng,
  renderRegionalComparisonPngDataUrl,
} from '../lib/comparisonPng';

interface RegionalPerformanceAnalyticsProps {
  zone?: RegionalZone;
  dateKey: string;
  yesterdayDateKey: string;
  recordsByOutlet: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet: Record<string, OutletDayRecord>;
  onJumpToOutlet: (outletId: string) => void;
}

type RankMode = 'actual' | 'achievement';

interface RankedOutlet {
  outletId: string;
  shortName: string;
  metricValue: number;
  displayValue: string;
  subText?: string;
}

function findHighestAndLowest(items: RankedOutlet[]): {
  highest: RankedOutlet[];
  lowest: RankedOutlet[];
} {
  if (items.length === 0) return { highest: [], lowest: [] };
  let maxVal = -Infinity;
  let minVal = Infinity;
  for (const item of items) {
    if (item.metricValue > maxVal) maxVal = item.metricValue;
    if (item.metricValue < minVal) minVal = item.metricValue;
  }
  return {
    highest: items.filter((i) => i.metricValue === maxVal),
    lowest: items.filter((i) => i.metricValue === minVal),
  };
}

function formatOutletGroup(list: RankedOutlet[]): { primary: string; title: string; firstId: string } {
  if (list.length === 0) return { primary: '—', title: '', firstId: '' };
  const allNames = list.map((i) => i.shortName).join(', ');
  const primary =
    list.length <= 2
      ? allNames
      : `${list[0].shortName}, ${list[1].shortName} +${list.length - 2}`;
  return {
    primary,
    title: `${allNames} (${list[0].displayValue})`,
    firstId: list[0].outletId,
  };
}

export const RegionalPerformanceAnalytics: React.FC<RegionalPerformanceAnalyticsProps> = ({
  zone = 'all',
  dateKey,
  yesterdayDateKey,
  recordsByOutlet,
  yesterdayRecordsByOutlet,
  onJumpToOutlet,
}) => {
  const [rankMode, setRankMode] = useState<RankMode>('actual');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const zoneOutlets = getOutletsByZone(zone);
  const zoneMeta = getZoneMeta(zone);

  const pngOpts = {
    dateKey,
    yesterdayDateKey,
    recordsByOutlet,
    yesterdayRecordsByOutlet,
    rankMode,
    outletsSubset: zoneOutlets,
    titleOverride: `${zoneMeta.reportTitle.replace('REGIONAL MASTER', 'PERFORMANCE COMPARISON')}`,
    slugOverride: zoneMeta.slug,
  };

  const todayAgg = aggregateRegionalRecords(dateKey, recordsByOutlet, zoneOutlets);
  const yestAgg = aggregateRegionalRecords(yesterdayDateKey, yesterdayRecordsByOutlet, zoneOutlets);
  const todayTotals = calcRecordTotals(todayAgg);
  const yestTotals = calcRecordTotals(yestAgg);

  const todayShort = formatDisplayDate(dateKey).slice(0, 5);
  const yestShort = formatDisplayDate(yesterdayDateKey).slice(0, 5);

  // Per-outlet calculated snapshots for Today (filtered to active zone)
  const outletMetrics = zoneOutlets.map((outlet) => {
    const rec = recordsByOutlet[outlet.id];
    const totals = rec ? calcRecordTotals(rec) : null;
    return {
      outlet,
      rec,
      totals,
      totalActual: totals?.totalActual ?? 0,
      totalTarget: totals?.totalTarget ?? 0,
      totalAch: totals?.totalAchievement ?? 0,
      walkIn: rec?.totalWalkIn ?? 0,
      conversion: totals?.salesConversion ?? 0,
      uni5g: rec?.breakdown?.uni5g3969 ?? 0,
      simContract: rec?.breakdown?.simContract30 ?? 0,
      simPct: totals?.simContractPct ?? 0,
    };
  });

  // Top-level Outlet Highlights (Highest/Lowest Total Sales & Conversion)
  const salesRankings: RankedOutlet[] = outletMetrics.map((m) => ({
    outletId: m.outlet.id,
    shortName: m.outlet.shortName,
    metricValue: rankMode === 'actual' ? m.totalActual : m.totalAch,
    displayValue:
      rankMode === 'actual'
        ? `${m.totalActual} sales (${m.totalAch}%)`
        : `${m.totalAch}% (${m.totalActual}/${m.totalTarget})`,
    subText: `${m.totalActual}/${m.totalTarget} • ${m.totalAch}% Ach`,
  }));

  const convRankings: RankedOutlet[] = outletMetrics.map((m) => ({
    outletId: m.outlet.id,
    shortName: m.outlet.shortName,
    metricValue: m.conversion,
    displayValue: `${m.conversion}%`,
    subText: `${m.totalActual} sales ÷ ${m.walkIn} WI`,
  }));

  const salesHL = findHighestAndLowest(salesRankings);
  const convHL = findHighestAndLowest(convRankings);

  const renderDeltaPill = (diff: number, suffix = '') => {
    if (!yestTotals.hasData && diff === 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-100 text-slate-400">
          —
        </span>
      );
    }
    if (diff > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 tabular-nums">
          <TrendingUp className="w-3 h-3" />+{diff}
          {suffix}
        </span>
      );
    }
    if (diff < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-extrabold bg-red-100 text-red-800 border border-red-200 tabular-nums">
          <TrendingDown className="w-3 h-3" />
          {diff}
          {suffix}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 tabular-nums">
        <Minus className="w-3 h-3" />0{suffix}
      </span>
    );
  };

  const renderOutletBadge = (list: RankedOutlet[], tone: 'high' | 'low') => {
    const info = formatOutletGroup(list);
    const valStr = list[0]?.displayValue ?? '0';
    const isHigh = tone === 'high';

    return (
      <button
        type="button"
        title={info.title}
        onClick={() => info.firstId && onJumpToOutlet(info.firstId)}
        className={`inline-flex items-center justify-between gap-1.5 w-full max-w-[195px] px-2.5 py-1 rounded-lg border text-left transition-colors cursor-pointer group ${
          isHigh
            ? 'bg-emerald-50/90 hover:bg-emerald-100 border-emerald-200 text-emerald-900'
            : 'bg-red-50/90 hover:bg-red-100 border-red-200 text-red-900'
        }`}
      >
        <span className="text-[11px] font-bold truncate">{info.primary}</span>
        <span
          className={`font-mono text-[11px] font-extrabold shrink-0 tabular-nums px-1.5 py-0.2 rounded ${
            isHigh ? 'bg-emerald-200/70 text-emerald-950' : 'bg-red-200/70 text-red-950'
          }`}
        >
          {valStr}
        </span>
      </button>
    );
  };

  const renderMainKpiComparisonRow = (key: MainKpiKey, label: string, indented = false) => {
    const tVal = todayAgg.kpis[key];
    const yVal = yestAgg.kpis[key];
    const tPct = calcAchievement(tVal.actual, tVal.target);
    const yPct = calcAchievement(yVal.actual, yVal.target);
    const diff = tVal.actual - yVal.actual;
    const tBadge = getAchievementBadgeStyle(tPct);

    const perOutlet: RankedOutlet[] = outletMetrics.map((m) => {
      const k = m.rec?.kpis?.[key] ?? { target: 0, actual: 0 };
      const pct = calcAchievement(k.actual, k.target);
      return {
        outletId: m.outlet.id,
        shortName: m.outlet.shortName,
        metricValue: rankMode === 'actual' ? k.actual : pct,
        displayValue: rankMode === 'actual' ? String(k.actual) : `${pct}%`,
      };
    });

    const { highest, lowest } = findHighestAndLowest(perOutlet);

    return (
      <tr key={key} className="border-b border-slate-100 hover:bg-blue-50/30 transition-colors">
        <td className={`py-2.5 px-3 text-xs sm:text-sm ${indented ? 'pl-6 text-slate-700 font-medium' : 'font-bold text-slate-900'}`}>
          {label}
        </td>
        <td className="py-2.5 px-2.5 text-center font-mono text-xs text-slate-600 tabular-nums">
          <span className="font-bold text-slate-800">{yVal.actual}</span>
          <span className="text-slate-400">/{yVal.target}</span>
          <span className="block text-[10px] text-slate-400">{yPct}%</span>
        </td>
        <td className="py-2.5 px-2.5 text-center font-mono text-xs tabular-nums">
          <span className="font-extrabold text-[#0B1F3A]">{tVal.actual}</span>
          <span className="text-slate-400">/{tVal.target}</span>
          <span
            className="block mt-0.5 mx-auto w-fit px-1.5 rounded text-[10px] font-extrabold"
            style={{ backgroundColor: tBadge.bg, color: tBadge.text }}
          >
            {tPct}%
          </span>
        </td>
        <td className="py-2.5 px-2.5 text-center">{renderDeltaPill(diff)}</td>
        <td className="py-2.5 px-2.5">{renderOutletBadge(highest, 'high')}</td>
        <td className="py-2.5 px-2.5">{renderOutletBadge(lowest, 'low')}</td>
      </tr>
    );
  };

  // Breakdown rows (UNI5G 39 & 69, SIM Contract 30%)
  const uni5gHL = findHighestAndLowest(
    outletMetrics.map((m) => ({
      outletId: m.outlet.id,
      shortName: m.outlet.shortName,
      metricValue: m.uni5g,
      displayValue: String(m.uni5g),
    }))
  );

  const simContractHL = findHighestAndLowest(
    outletMetrics.map((m) => ({
      outletId: m.outlet.id,
      shortName: m.outlet.shortName,
      metricValue: rankMode === 'actual' ? m.simContract : m.simPct,
      displayValue: rankMode === 'actual' ? String(m.simContract) : `${m.simPct}%`,
    }))
  );

  const walkInHL = findHighestAndLowest(
    outletMetrics.map((m) => ({
      outletId: m.outlet.id,
      shortName: m.outlet.shortName,
      metricValue: m.walkIn,
      displayValue: String(m.walkIn),
    }))
  );

  const totalSalesRowHL = findHighestAndLowest(
    outletMetrics.map((m) => ({
      outletId: m.outlet.id,
      shortName: m.outlet.shortName,
      metricValue: rankMode === 'actual' ? m.totalActual : m.totalAch,
      displayValue: rankMode === 'actual' ? String(m.totalActual) : `${m.totalAch}%`,
    }))
  );

  const renderSpotlightCard = (
    title: string,
    list: RankedOutlet[],
    tone: 'high' | 'low',
    icon: React.ReactNode
  ) => {
    const info = formatOutletGroup(list);
    const isHigh = tone === 'high';
    return (
      <button
        type="button"
        onClick={() => info.firstId && onJumpToOutlet(info.firstId)}
        title={info.title}
        className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer group ${
          isHigh
            ? 'bg-emerald-50/60 hover:bg-emerald-50 border-emerald-200'
            : 'bg-red-50/60 hover:bg-red-50 border-red-200'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
              isHigh ? 'text-emerald-800' : 'text-red-800'
            }`}
          >
            {icon}
            {title}
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0052CC] shrink-0" />
        </div>
        <p className="text-sm font-extrabold text-[#0B1F3A] truncate">{info.primary}</p>
        <p
          className={`font-mono text-xs font-bold mt-0.5 tabular-nums ${
            isHigh ? 'text-emerald-700' : 'text-red-700'
          }`}
        >
          {list[0]?.subText || list[0]?.displayValue || '—'}
        </p>
      </button>
    );
  };

  const consumerKpis = KPI_DEFINITIONS.filter((k) => k.section === 'CONSUMER');
  const smeKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SME');
  const smartKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SMART DEVICES / SMART HOME');

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="px-4 py-3.5 bg-[#0B1F3A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FF6B00] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              Performance Comparison &amp; Highest / Lowest by KPI Element
            </h3>
            <p className="text-[11px] text-blue-200">
              Yesterday ({formatDisplayDate(yesterdayDateKey)}) vs Today ({formatDisplayDate(dateKey)}) • {zoneMeta.label}
            </p>
          </div>
        </div>

        {/* Ranking Mode Toggle + PNG Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center bg-white/10 rounded-xl p-1 border border-white/15">
            <button
              type="button"
              id="btn-rank-actual"
              onClick={() => setRankMode('actual')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                rankMode === 'actual'
                  ? 'bg-[#FF6B00] text-white shadow-xs'
                  : 'text-blue-200 hover:text-white'
              }`}
            >
              Rank by Actual
            </button>
            <button
              type="button"
              id="btn-rank-achievement"
              onClick={() => setRankMode('achievement')}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                rankMode === 'achievement'
                  ? 'bg-[#0052CC] text-white shadow-xs'
                  : 'text-blue-200 hover:text-white'
              }`}
            >
              Rank by Ach %
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPreviewUrl(renderRegionalComparisonPngDataUrl(pngOpts))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
            title="Preview Performance Comparison PNG"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>

          <button
            type="button"
            id="btn-download-regional-comparison-png"
            onClick={() => downloadRegionalComparisonPng(pngOpts)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        </div>
      </div>

      {/* Top 4 Executive Highlights (Highest / Lowest Overall Sales & Conversion) */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/50">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {renderSpotlightCard(
            rankMode === 'actual' ? 'Highest Total Sales' : 'Highest Sales Ach %',
            salesHL.highest,
            'high',
            <Trophy className="w-3.5 h-3.5" />
          )}
          {renderSpotlightCard(
            rankMode === 'actual' ? 'Lowest Total Sales' : 'Lowest Sales Ach %',
            salesHL.lowest,
            'low',
            <AlertTriangle className="w-3.5 h-3.5" />
          )}
          {renderSpotlightCard(
            'Highest Conversion %',
            convHL.highest,
            'high',
            <Trophy className="w-3.5 h-3.5" />
          )}
          {renderSpotlightCard(
            'Lowest Conversion %',
            convHL.lowest,
            'low',
            <AlertTriangle className="w-3.5 h-3.5" />
          )}
        </div>
      </div>

      {/* KPI-by-KPI Performance Comparison & High/Low Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-600 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
              <th className="py-2.5 px-3 text-left w-[25%]">KPI Element</th>
              <th className="py-2.5 px-2.5 text-center w-[12%]">Yest ({yestShort})</th>
              <th className="py-2.5 px-2.5 text-center w-[13%]">Today ({todayShort})</th>
              <th className="py-2.5 px-2.5 text-center w-[12%]">Diff</th>
              <th className="py-2.5 px-2.5 text-left w-[19%]">Highest Outlet</th>
              <th className="py-2.5 px-2.5 text-left w-[19%]">Lowest Outlet</th>
            </tr>
          </thead>
          <tbody>
            {/* CONSUMER */}
            <tr className="bg-[#FFC000]/25 border-b border-amber-200">
              <td colSpan={6} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 1: Consumer
              </td>
            </tr>
            {consumerKpis.slice(0, 4).map((def) =>
              renderMainKpiComparisonRow(def.key, def.label, Boolean(def.subGroup))
            )}

            {/* Breakdown rows under UM Consumer */}
            <tr className="border-b border-slate-100 bg-blue-50/30">
              <td className="py-2 px-3 pl-6 text-xs font-semibold text-slate-700">
                UNI5G 39 &amp; 69 <span className="text-[10px] text-slate-400">(Breakdown)</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                {yestAgg.breakdown.uni5g3969}
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs font-extrabold text-[#0B1F3A] tabular-nums">
                {todayAgg.breakdown.uni5g3969}
              </td>
              <td className="py-2 px-2.5 text-center">
                {renderDeltaPill(todayAgg.breakdown.uni5g3969 - yestAgg.breakdown.uni5g3969)}
              </td>
              <td className="py-2 px-2.5">{renderOutletBadge(uni5gHL.highest, 'high')}</td>
              <td className="py-2 px-2.5">{renderOutletBadge(uni5gHL.lowest, 'low')}</td>
            </tr>
            <tr className="border-b border-slate-100 bg-blue-50/30">
              <td className="py-2 px-3 pl-6 text-xs font-semibold text-slate-700">
                SIM Contract (30%) <span className="text-[10px] text-slate-400">(Breakdown)</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                <span className="font-bold">{yestAgg.breakdown.simContract30}</span>
                <span className="block text-[10px] text-slate-400">{yestTotals.simContractPct}%</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs text-[#0B1F3A] tabular-nums">
                <span className="font-extrabold">{todayAgg.breakdown.simContract30}</span>
                <span className="block text-[10px] font-bold text-[#0052CC]">{todayTotals.simContractPct}%</span>
              </td>
              <td className="py-2 px-2.5 text-center">
                {renderDeltaPill(todayAgg.breakdown.simContract30 - yestAgg.breakdown.simContract30)}
              </td>
              <td className="py-2 px-2.5">{renderOutletBadge(simContractHL.highest, 'high')}</td>
              <td className="py-2 px-2.5">{renderOutletBadge(simContractHL.lowest, 'low')}</td>
            </tr>

            {consumerKpis.slice(4).map((def) =>
              renderMainKpiComparisonRow(def.key, def.label, Boolean(def.subGroup))
            )}

            {/* SME */}
            <tr className="bg-[#FFC000]/25 border-y border-amber-200">
              <td colSpan={6} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 2: SME
              </td>
            </tr>
            {smeKpis.map((def) => renderMainKpiComparisonRow(def.key, def.label))}

            {/* SMART DEVICES / SMART HOME */}
            <tr className="bg-[#FFC000]/25 border-y border-amber-200">
              <td colSpan={6} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 3: Smart Devices / Smart Home
              </td>
            </tr>
            {smartKpis.map((def) => renderMainKpiComparisonRow(def.key, def.label))}

            {/* SUMMARY & CONVERSION */}
            <tr className="bg-[#0B1F3A]/8 border-y border-slate-200">
              <td colSpan={6} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 4: Summary &amp; Conversion
              </td>
            </tr>

            {/* Total Sales */}
            <tr className="border-b border-slate-200 bg-slate-50/70 font-extrabold">
              <td className="py-3 px-3 text-sm text-[#0B1F3A]">Total Sales</td>
              <td className="py-3 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                <span>{yestTotals.totalActual}</span>
                <span className="text-slate-400">/{yestTotals.totalTarget}</span>
                <span className="block text-[10px] text-slate-400">{yestTotals.totalAchievement}%</span>
              </td>
              <td className="py-3 px-2.5 text-center font-mono text-xs text-[#0052CC] tabular-nums">
                <span>{todayTotals.totalActual}</span>
                <span className="text-slate-400">/{todayTotals.totalTarget}</span>
                <span className="block text-[10px] font-extrabold">{todayTotals.totalAchievement}%</span>
              </td>
              <td className="py-3 px-2.5 text-center">
                {renderDeltaPill(todayTotals.totalActual - yestTotals.totalActual)}
              </td>
              <td className="py-3 px-2.5">{renderOutletBadge(totalSalesRowHL.highest, 'high')}</td>
              <td className="py-3 px-2.5">{renderOutletBadge(totalSalesRowHL.lowest, 'low')}</td>
            </tr>

            {/* Total Walk In */}
            <tr className="border-b border-slate-200 bg-white font-bold">
              <td className="py-2.5 px-3 text-sm text-[#0B1F3A]">Total Walk In</td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                {yestAgg.totalWalkIn}
              </td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs font-extrabold text-[#0B1F3A] tabular-nums">
                {todayAgg.totalWalkIn}
              </td>
              <td className="py-2.5 px-2.5 text-center">
                {renderDeltaPill(todayAgg.totalWalkIn - yestAgg.totalWalkIn)}
              </td>
              <td className="py-2.5 px-2.5">{renderOutletBadge(walkInHL.highest, 'high')}</td>
              <td className="py-2.5 px-2.5">{renderOutletBadge(walkInHL.lowest, 'low')}</td>
            </tr>

            {/* Sales Conversion % */}
            <tr className="bg-slate-50/70 font-bold">
              <td className="py-2.5 px-3 text-sm text-[#0B1F3A]">Sales Conversion %</td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                {yestTotals.salesConversion}%
              </td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs font-extrabold text-[#0052CC] tabular-nums">
                {todayTotals.salesConversion}%
              </td>
              <td className="py-2.5 px-2.5 text-center">
                {renderDeltaPill(todayTotals.salesConversion - yestTotals.salesConversion, '%')}
              </td>
              <td className="py-2.5 px-2.5">{renderOutletBadge(convHL.highest, 'high')}</td>
              <td className="py-2.5 px-2.5">{renderOutletBadge(convHL.lowest, 'low')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* High-Res Comparison PNG Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full overflow-hidden animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-bold">
                URSELPJ Regional Performance Comparison PNG Preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadRegionalComparisonPng(pngOpts)}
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
            <div className="p-4 bg-slate-100 max-h-[82vh] overflow-auto flex justify-center">
              <img
                src={previewUrl}
                alt="URSELPJ Regional Performance Comparison PNG"
                className="max-w-full h-auto rounded-md shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
