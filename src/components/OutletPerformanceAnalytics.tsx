import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Trophy,
  AlertTriangle,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  Eye,
  X,
} from 'lucide-react';
import {
  KPI_DEFINITIONS,
  calcAchievement,
  calcRecordTotals,
  getAchievementBadgeStyle,
  type OutletDayRecord,
  type MainKpiKey,
} from '../types/kpi';
import { formatDisplayDate } from '../lib/dateUtils';
import {
  downloadOutletComparisonPng,
  renderOutletComparisonPngDataUrl,
} from '../lib/comparisonPng';

interface OutletPerformanceAnalyticsProps {
  outletId: string;
  outletName: string;
  dateKey: string;
  yesterdayDateKey: string;
  record: OutletDayRecord;
  yesterdayRecord: OutletDayRecord;
}

type RankMode = 'actual' | 'achievement';

interface RankedKpiItem {
  key: MainKpiKey;
  label: string;
  metricValue: number;
  actual: number;
  target: number;
  pct: number;
  diff: number;
}

function findHighestAndLowest(items: RankedKpiItem[]): {
  highest: RankedKpiItem[];
  lowest: RankedKpiItem[];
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

function formatKpiGroup(list: RankedKpiItem[]): { primary: string; title: string } {
  if (list.length === 0) return { primary: '—', title: '' };
  const allNames = list.map((i) => i.label).join(', ');
  const primary =
    list.length <= 2
      ? allNames
      : `${list[0].label}, ${list[1].label} +${list.length - 2}`;
  return { primary, title: allNames };
}

export const OutletPerformanceAnalytics: React.FC<OutletPerformanceAnalyticsProps> = ({
  outletId,
  outletName,
  dateKey,
  yesterdayDateKey,
  record,
  yesterdayRecord,
}) => {
  const [rankMode, setRankMode] = useState<RankMode>('actual');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const pngOpts = {
    outletId,
    outletName,
    dateKey,
    yesterdayDateKey,
    record,
    yesterdayRecord,
    rankMode,
  };

  const todayTotals = calcRecordTotals(record);
  const yestTotals = calcRecordTotals(yesterdayRecord);

  const todayShort = formatDisplayDate(dateKey).slice(0, 5);
  const yestShort = formatDisplayDate(yesterdayDateKey).slice(0, 5);

  const kpiItems: RankedKpiItem[] = KPI_DEFINITIONS.map((def) => {
    const t = record.kpis[def.key];
    const y = yesterdayRecord.kpis[def.key];
    const pct = calcAchievement(t.actual, t.target);
    return {
      key: def.key,
      label: def.label,
      metricValue: rankMode === 'actual' ? t.actual : pct,
      actual: t.actual,
      target: t.target,
      pct,
      diff: t.actual - y.actual,
    };
  });

  const { highest: highestKpis, lowest: lowestKpis } = findHighestAndLowest(kpiItems);
  const highestKeySet = new Set(highestKpis.map((k) => k.key));
  const lowestKeySet = new Set(lowestKpis.map((k) => k.key));

  // Biggest Gain and Biggest Drop vs Yesterday across the 11 main KPIs
  const sortedByDiffDesc = [...kpiItems].sort((a, b) => b.diff - a.diff);
  const maxDiff = sortedByDiffDesc[0]?.diff ?? 0;
  const minDiff = sortedByDiffDesc[sortedByDiffDesc.length - 1]?.diff ?? 0;
  const biggestGains = kpiItems.filter((k) => k.diff === maxDiff);
  const biggestDrops = kpiItems.filter((k) => k.diff === minDiff);

  const highInfo = formatKpiGroup(highestKpis);
  const lowInfo = formatKpiGroup(lowestKpis);
  const gainInfo = formatKpiGroup(biggestGains);
  const dropInfo = formatKpiGroup(biggestDrops);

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

  const renderStatusHighlight = (key: MainKpiKey, pct: number) => {
    const isHigh = highestKeySet.has(key);
    const isLow = lowestKeySet.has(key);
    const badge = getAchievementBadgeStyle(pct);

    if (isHigh && !isLow) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
          <Trophy className="w-3 h-3 text-emerald-700 shrink-0" />
          Highest KPI
        </span>
      );
    }
    if (isLow && !isHigh) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-red-100 text-red-900 border border-red-300">
          <AlertTriangle className="w-3 h-3 text-red-700 shrink-0" />
          Lowest KPI
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border"
        style={{
          backgroundColor: badge.bg,
          color: badge.text,
          borderColor: badge.border,
        }}
      >
        {badge.label}
      </span>
    );
  };

  const renderMainKpiRow = (key: MainKpiKey, label: string, indented = false) => {
    const tVal = record.kpis[key];
    const yVal = yesterdayRecord.kpis[key];
    const tPct = calcAchievement(tVal.actual, tVal.target);
    const yPct = calcAchievement(yVal.actual, yVal.target);
    const diff = tVal.actual - yVal.actual;
    const tBadge = getAchievementBadgeStyle(tPct);

    return (
      <tr key={key} className="border-b border-slate-100 hover:bg-blue-50/30 transition-colors">
        <td
          className={`py-2.5 px-3 text-xs sm:text-sm ${
            indented ? 'pl-6 text-slate-700 font-medium' : 'font-bold text-slate-900'
          }`}
        >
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
        <td className="py-2.5 px-2.5 text-center">{renderStatusHighlight(key, tPct)}</td>
      </tr>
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
              Performance Comparison &amp; Highest / Lowest KPI Elements
            </h3>
            <p className="text-[11px] text-blue-200">
              {outletName} • Yesterday ({formatDisplayDate(yesterdayDateKey)}) vs Today ({formatDisplayDate(dateKey)})
            </p>
          </div>
        </div>

        {/* Ranking Mode Toggle + PNG Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center bg-white/10 rounded-xl p-1 border border-white/15">
            <button
              type="button"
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
            onClick={() => setPreviewUrl(renderOutletComparisonPngDataUrl(pngOpts))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
            title="Preview Outlet Performance Comparison PNG"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>

          <button
            type="button"
            id="btn-download-outlet-comparison-png"
            onClick={() => downloadOutletComparisonPng(pngOpts)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
        </div>
      </div>

      {/* Top 4 Executive Spotlight Cards (Highest / Lowest KPI & Biggest Gain / Drop vs Yesterday) */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/50">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Highest KPI */}
          <div
            title={highInfo.title}
            className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1 mb-1.5">
              <Trophy className="w-3.5 h-3.5" />
              {rankMode === 'actual' ? 'Highest KPI (Actual)' : 'Highest KPI (Ach %)'}
            </span>
            <p className="text-sm font-extrabold text-[#0B1F3A] truncate">{highInfo.primary}</p>
            <p className="font-mono text-xs font-bold text-emerald-700 mt-0.5 tabular-nums">
              {highestKpis[0]
                ? `${highestKpis[0].actual}/${highestKpis[0].target} • ${highestKpis[0].pct}% Ach`
                : '—'}
            </p>
          </div>

          {/* Lowest KPI */}
          <div
            title={lowInfo.title}
            className="rounded-xl border border-red-200 bg-red-50/60 p-3.5"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-800 flex items-center gap-1 mb-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {rankMode === 'actual' ? 'Lowest KPI (Actual)' : 'Lowest KPI (Ach %)'}
            </span>
            <p className="text-sm font-extrabold text-[#0B1F3A] truncate">{lowInfo.primary}</p>
            <p className="font-mono text-xs font-bold text-red-700 mt-0.5 tabular-nums">
              {lowestKpis[0]
                ? `${lowestKpis[0].actual}/${lowestKpis[0].target} • ${lowestKpis[0].pct}% Ach`
                : '—'}
            </p>
          </div>

          {/* Biggest Gain vs Yesterday */}
          <div
            title={gainInfo.title}
            className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0052CC] flex items-center gap-1 mb-1.5">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Top Gain vs {yestShort}
            </span>
            <p className="text-sm font-extrabold text-[#0B1F3A] truncate">
              {yestTotals.hasData ? gainInfo.primary : 'No yesterday data'}
            </p>
            <p className="font-mono text-xs font-bold text-[#0052CC] mt-0.5 tabular-nums">
              {yestTotals.hasData
                ? `${maxDiff > 0 ? `+${maxDiff}` : maxDiff} sales vs ${yestShort}`
                : '—'}
            </p>
          </div>

          {/* Biggest Drop vs Yesterday */}
          <div
            title={dropInfo.title}
            className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1 mb-1.5">
              <ArrowDownRight className="w-3.5 h-3.5" />
              Biggest Drop vs {yestShort}
            </span>
            <p className="text-sm font-extrabold text-[#0B1F3A] truncate">
              {yestTotals.hasData ? dropInfo.primary : 'No yesterday data'}
            </p>
            <p className="font-mono text-xs font-bold text-amber-800 mt-0.5 tabular-nums">
              {yestTotals.hasData
                ? `${minDiff > 0 ? `+${minDiff}` : minDiff} sales vs ${yestShort}`
                : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* KPI-by-KPI Performance Comparison Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-600 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
              <th className="py-2.5 px-3 text-left w-[34%]">KPI Element</th>
              <th className="py-2.5 px-2.5 text-center w-[15%]">Yest ({yestShort})</th>
              <th className="py-2.5 px-2.5 text-center w-[16%]">Today ({todayShort})</th>
              <th className="py-2.5 px-2.5 text-center w-[15%]">Diff</th>
              <th className="py-2.5 px-2.5 text-center w-[20%]">Status / Rank</th>
            </tr>
          </thead>
          <tbody>
            {/* CONSUMER */}
            <tr className="bg-[#FFC000]/25 border-b border-amber-200">
              <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 1: Consumer
              </td>
            </tr>
            {consumerKpis.slice(0, 4).map((def) =>
              renderMainKpiRow(def.key, def.label, Boolean(def.subGroup))
            )}

            {/* Breakdown rows under UM Consumer */}
            <tr className="border-b border-slate-100 bg-blue-50/30">
              <td className="py-2 px-3 pl-6 text-xs font-semibold text-slate-700">
                UNI5G 39 &amp; 69 <span className="text-[10px] text-slate-400">(Breakdown)</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                {yesterdayRecord.breakdown.uni5g3969}
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs font-extrabold text-[#0B1F3A] tabular-nums">
                {record.breakdown.uni5g3969}
              </td>
              <td className="py-2 px-2.5 text-center">
                {renderDeltaPill(record.breakdown.uni5g3969 - yesterdayRecord.breakdown.uni5g3969)}
              </td>
              <td className="py-2 px-2.5 text-center">
                <span className="text-[11px] font-semibold text-slate-400">Breakdown</span>
              </td>
            </tr>
            <tr className="border-b border-slate-100 bg-blue-50/30">
              <td className="py-2 px-3 pl-6 text-xs font-semibold text-slate-700">
                SIM Contract (30%) <span className="text-[10px] text-slate-400">(Breakdown)</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                <span className="font-bold">{yesterdayRecord.breakdown.simContract30}</span>
                <span className="block text-[10px] text-slate-400">{yestTotals.simContractPct}%</span>
              </td>
              <td className="py-2 px-2.5 text-center font-mono text-xs text-[#0B1F3A] tabular-nums">
                <span className="font-extrabold">{record.breakdown.simContract30}</span>
                <span className="block text-[10px] font-bold text-[#0052CC]">{todayTotals.simContractPct}%</span>
              </td>
              <td className="py-2 px-2.5 text-center">
                {renderDeltaPill(record.breakdown.simContract30 - yesterdayRecord.breakdown.simContract30)}
              </td>
              <td className="py-2 px-2.5 text-center">
                <span className="text-[11px] font-semibold text-slate-400">
                  {todayTotals.simContractPct >= 30 ? 'On Target (≥30%)' : 'Below 30%'}
                </span>
              </td>
            </tr>

            {consumerKpis.slice(4).map((def) =>
              renderMainKpiRow(def.key, def.label, Boolean(def.subGroup))
            )}

            {/* SME */}
            <tr className="bg-[#FFC000]/25 border-y border-amber-200">
              <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 2: SME
              </td>
            </tr>
            {smeKpis.map((def) => renderMainKpiRow(def.key, def.label))}

            {/* SMART DEVICES / SMART HOME */}
            <tr className="bg-[#FFC000]/25 border-y border-amber-200">
              <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
                Section 3: Smart Devices / Smart Home
              </td>
            </tr>
            {smartKpis.map((def) => renderMainKpiRow(def.key, def.label))}

            {/* SUMMARY & CONVERSION */}
            <tr className="bg-[#0B1F3A]/8 border-y border-slate-200">
              <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold uppercase tracking-widest text-[#0B1F3A]">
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
              <td className="py-3 px-2.5 text-center">
                {renderDeltaPill(todayTotals.totalAchievement - yestTotals.totalAchievement, '% Ach')}
              </td>
            </tr>

            {/* Total Walk In */}
            <tr className="border-b border-slate-200 bg-white font-bold">
              <td className="py-2.5 px-3 text-sm text-[#0B1F3A]">Total Walk In</td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs text-slate-700 tabular-nums">
                {yesterdayRecord.totalWalkIn}
              </td>
              <td className="py-2.5 px-2.5 text-center font-mono text-xs font-extrabold text-[#0B1F3A] tabular-nums">
                {record.totalWalkIn}
              </td>
              <td className="py-2.5 px-2.5 text-center">
                {renderDeltaPill(record.totalWalkIn - yesterdayRecord.totalWalkIn)}
              </td>
              <td className="py-2.5 px-2.5 text-center text-[11px] font-medium text-slate-400">
                Footfall
              </td>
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
              <td className="py-2.5 px-2.5 text-center text-[11px] font-medium text-slate-400">
                Conversion
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* High-Res Outlet Comparison PNG Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F3A] text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-sm font-bold">
                {outletName} — Performance Comparison PNG Preview
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadOutletComparisonPng(pngOpts)}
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
                alt={`${outletName} Performance Comparison PNG`}
                className="max-w-full h-auto rounded-md shadow-md border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
