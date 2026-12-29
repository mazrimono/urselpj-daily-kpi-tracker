import {
  OUTLETS,
  KPI_DEFINITIONS,
  MAIN_KPI_KEYS,
  aggregateRegionalRecords,
  calcAchievement,
  calcRecordTotals,
  createEmptyRecord,
  getOutletsByZone,
  type AuthSession,
  type OutletConfig,
  type OutletDayRecord,
} from '../types/kpi';
import {
  formatDisplayDate,
  formatMonthLabel,
  getDaysInMonth,
  getMonthKeyFromDate,
  getYesterdayDateKey,
  shiftMonthKey,
} from './dateUtils';
import { fetchDateRecordsOnce, fetchMonthRecordsOnce, fetchOutletRecordOnce } from './storage';

interface KpiLineSummary {
  kpi: string;
  actual: number;
  target: number;
  achPct: number;
  vsPrevActual?: number;
}

interface TotalsSummary {
  salesActual: number;
  salesTarget: number;
  achPct: number;
  walkIn: number;
  conversionPct: number;
  uni5g3969: number;
  simContract30: number;
  simContractPct: number;
  hasData: boolean;
}

interface OutletDailyComparison {
  outlet: string;
  zone: string;
  eodStatus: string;
  todaySales: number;
  todayTarget: number;
  todayAchPct: number;
  todayWalkIn: number;
  todayConvPct: number;
  yesterdaySales: number;
  salesDiffVsYesterday: number;
  walkInDiffVsYesterday: number;
  convDiffVsYesterday: number;
}

interface OutletMonthComparison {
  outlet: string;
  zone: string;
  activeDays: number;
  mtdSales: number;
  mtdTarget: number;
  mtdAchPct: number;
  mtdWalkIn: number;
  mtdConvPct: number;
  prevSameDaySales: number;
  momSalesDiff: number;
  momSalesPct: number | null;
  prevFullMonthSales: number;
}

export interface AiKpiContextSnapshot {
  generatedAt: string;
  role: 'outlet' | 'regional_admin';
  scopeLabel: string;
  selectedDate: string;
  yesterdayDate: string;
  currentMonthLabel: string;
  previousMonthLabel: string;
  mtdCutoffDay: number;
  dailyComparison: {
    today: TotalsSummary;
    yesterday: TotalsSummary;
    deltas: {
      salesDiff: number;
      salesDiffPct: number | null;
      walkInDiff: number;
      conversionDiffPts: number;
      achDiffPts: number;
    };
    eodBreakdown?: {
      declared: number;
      inProgress: number;
      noData: number;
    };
    eodStatus?: string;
    zones?: {
      selangor: { today: TotalsSummary; yesterday: TotalsSummary; salesDiff: number };
      petalingJaya: { today: TotalsSummary; yesterday: TotalsSummary; salesDiff: number };
    };
    kpiBreakdown: KpiLineSummary[];
    outlets?: OutletDailyComparison[];
  };
  monthlyMtd: {
    period: string;
    activeDays: number;
    totals: TotalsSummary;
    zones?: {
      selangor: TotalsSummary;
      petalingJaya: TotalsSummary;
    };
    kpiBreakdown: KpiLineSummary[];
    recentDailyTrend: Array<{
      date: string;
      sales: number;
      target: number;
      achPct: number;
      walkIn: number;
      convPct: number;
    }>;
    bestDay: { date: string; sales: number; achPct: number } | null;
    slowestActiveDay: { date: string; sales: number; achPct: number } | null;
  };
  monthToMonth: {
    sameDayWindowLabel: string;
    currentMtd: TotalsSummary;
    previousMonthSameDayMtd: TotalsSummary;
    previousMonthFull: TotalsSummary;
    deltasVsPrevSameDay: {
      salesDiff: number;
      salesDiffPct: number | null;
      targetDiff: number;
      achDiffPts: number;
      walkInDiff: number;
      conversionDiffPts: number;
    };
    progressVsPrevFullMonthSalesPct: number | null;
    kpiBreakdownVsPrevSameDay: KpiLineSummary[];
    outlets?: OutletMonthComparison[];
  };
}

function pctChange(current: number, prev: number): number | null {
  if (prev <= 0) return current > 0 ? 100 : null;
  return Math.round(((current - prev) / prev) * 1000) / 10;
}

function toTotalsSummary(rec: OutletDayRecord): TotalsSummary {
  const t = calcRecordTotals(rec);
  return {
    salesActual: t.totalActual,
    salesTarget: t.totalTarget,
    achPct: t.totalAchievement,
    walkIn: rec.totalWalkIn,
    conversionPct: t.salesConversion,
    uni5g3969: rec.breakdown.uni5g3969,
    simContract30: rec.breakdown.simContract30,
    simContractPct: t.simContractPct,
    hasData: t.hasData,
  };
}

function toKpiBreakdown(current: OutletDayRecord, prev?: OutletDayRecord): KpiLineSummary[] {
  return KPI_DEFINITIONS.map((def) => {
    const cur = current.kpis[def.key] || { target: 0, actual: 0 };
    const line: KpiLineSummary = {
      kpi: def.label,
      actual: cur.actual,
      target: cur.target,
      achPct: calcAchievement(cur.actual, cur.target),
    };
    if (prev) {
      const prevActual = prev.kpis[def.key]?.actual || 0;
      line.vsPrevActual = cur.actual - prevActual;
    }
    return line;
  });
}

function sumRecordsList(records: OutletDayRecord[], labelId: string, dateKey: string): OutletDayRecord {
  const sum = createEmptyRecord(labelId, dateKey);
  for (const rec of records) {
    for (const key of MAIN_KPI_KEYS) {
      sum.kpis[key].target += Number(rec.kpis[key]?.target || 0);
      sum.kpis[key].actual += Number(rec.kpis[key]?.actual || 0);
    }
    sum.breakdown.uni5g3969 += Number(rec.breakdown?.uni5g3969 || 0);
    sum.breakdown.simContract30 += Number(rec.breakdown?.simContract30 || 0);
    sum.totalWalkIn += Number(rec.totalWalkIn || 0);
  }
  return sum;
}

function collectMonthSubset(
  monthRecordsByDate: Record<string, Record<string, OutletDayRecord>>,
  outletsSubset: OutletConfig[],
  maxDayInclusive?: number
): { aggregate: OutletDayRecord; activeDays: number; dailySeries: Array<{ dateKey: string; agg: OutletDayRecord }> } {
  const outletIds = new Set(outletsSubset.map((o) => o.id));
  const dateKeys = Object.keys(monthRecordsByDate).sort();
  const dailyAggs: Array<{ dateKey: string; agg: OutletDayRecord }> = [];
  const allRecs: OutletDayRecord[] = [];

  for (const dKey of dateKeys) {
    const dayNum = Number(dKey.slice(8, 10));
    if (maxDayInclusive && dayNum > maxDayInclusive) continue;
    const byOutlet = monthRecordsByDate[dKey] || {};
    const filtered: Record<string, OutletDayRecord> = {};
    for (const o of outletsSubset) {
      if (byOutlet[o.id] && outletIds.has(o.id)) {
        filtered[o.id] = byOutlet[o.id];
        allRecs.push(byOutlet[o.id]);
      }
    }
    const dayAgg = aggregateRegionalRecords(dKey, filtered, outletsSubset);
    if (calcRecordTotals(dayAgg).hasData) {
      dailyAggs.push({ dateKey: dKey, agg: dayAgg });
    }
  }

  return {
    aggregate: sumRecordsList(allRecs, 'month-agg', dateKeys[dateKeys.length - 1] || ''),
    activeDays: dailyAggs.length,
    dailySeries: dailyAggs,
  };
}

/**
 * Fetches and compiles a compact, grounded KPI snapshot for Gemini covering:
 * 1. Daily comparison (selected date vs yesterday)
 * 2. Current Month MTD
 * 3. Month-to-Month comparison (same-day MTD pace + previous full month)
 *
 * Automatically enforces role scoping:
 * - State Head / Regional Admin: All 9 outlets + Selangor (7) & PJ (2) zones
 * - Outlet PIN: Strictly locked to the logged-in outlet
 */
export async function buildAiKpiContext(params: {
  session: AuthSession;
  dateKey: string;
  selectedOutletId: string;
  recordsByOutlet?: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet?: Record<string, OutletDayRecord>;
}): Promise<AiKpiContextSnapshot> {
  const { session, dateKey, selectedOutletId } = params;
  const isRegional = session.role === 'regional_admin';
  const targetOutletId = isRegional ? selectedOutletId : session.outletId;
  const targetOutlet = OUTLETS.find((o) => o.id === targetOutletId) || OUTLETS[0];
  const scopeOutlets = isRegional ? OUTLETS : [targetOutlet];

  const yesterdayDateKey = getYesterdayDateKey(dateKey);
  const currentMonthKey = getMonthKeyFromDate(dateKey);
  const prevMonthKey = shiftMonthKey(currentMonthKey, -1);
  const currentMonthDays = getDaysInMonth(currentMonthKey);
  const prevMonthDays = getDaysInMonth(prevMonthKey);
  const mtdCutoffDay = Number(dateKey.slice(8, 10)) || 1;
  const prevSameDayCutoff = Math.min(mtdCutoffDay, prevMonthDays);

  // Fetch daily + current month + previous month in parallel
  const [todayMap, yesterdayMap, currentMonthMap, prevMonthMap] = await Promise.all([
    isRegional
      ? params.recordsByOutlet && Object.keys(params.recordsByOutlet).length > 0
        ? Promise.resolve(params.recordsByOutlet)
        : fetchDateRecordsOnce(dateKey)
      : fetchOutletRecordOnce(targetOutlet.id, dateKey).then((rec) => ({
          [targetOutlet.id]: rec || createEmptyRecord(targetOutlet.id, dateKey),
        })),
    isRegional
      ? params.yesterdayRecordsByOutlet && Object.keys(params.yesterdayRecordsByOutlet).length > 0
        ? Promise.resolve(params.yesterdayRecordsByOutlet)
        : fetchDateRecordsOnce(yesterdayDateKey)
      : fetchOutletRecordOnce(targetOutlet.id, yesterdayDateKey).then((rec) => ({
          [targetOutlet.id]: rec || createEmptyRecord(targetOutlet.id, yesterdayDateKey),
        })),
    fetchMonthRecordsOnce(currentMonthKey, currentMonthDays, isRegional ? undefined : targetOutlet.id),
    fetchMonthRecordsOnce(prevMonthKey, prevMonthDays, isRegional ? undefined : targetOutlet.id),
  ]);

  // --- 1. Daily Comparison ---
  const todayAgg = aggregateRegionalRecords(dateKey, todayMap, scopeOutlets);
  const yestAgg = aggregateRegionalRecords(yesterdayDateKey, yesterdayMap, scopeOutlets);
  const todayTotals = toTotalsSummary(todayAgg);
  const yestTotals = toTotalsSummary(yestAgg);

  let eodBreakdown: { declared: number; inProgress: number; noData: number } | undefined;
  let singleEodStatus: string | undefined;
  let dailyOutlets: OutletDailyComparison[] | undefined;
  let dailyZones: AiKpiContextSnapshot['dailyComparison']['zones'];

  if (isRegional) {
    let declared = 0;
    let inProgress = 0;
    let noData = 0;

    dailyOutlets = OUTLETS.map((o) => {
      const tRec = todayMap[o.id] || createEmptyRecord(o.id, dateKey);
      const yRec = yesterdayMap[o.id] || createEmptyRecord(o.id, yesterdayDateKey);
      const tTot = calcRecordTotals(tRec);
      const yTot = calcRecordTotals(yRec);
      const status =
        tRec.eodStatus === 'declared' ? 'declared' : tTot.hasData ? 'in_progress' : 'no_data';
      if (status === 'declared') declared++;
      else if (status === 'in_progress') inProgress++;
      else noData++;

      return {
        outlet: o.shortName,
        zone: o.zone === 'selangor' ? 'Selangor' : 'Petaling Jaya',
        eodStatus: status,
        todaySales: tTot.totalActual,
        todayTarget: tTot.totalTarget,
        todayAchPct: tTot.totalAchievement,
        todayWalkIn: tRec.totalWalkIn,
        todayConvPct: tTot.salesConversion,
        yesterdaySales: yTot.totalActual,
        salesDiffVsYesterday: tTot.totalActual - yTot.totalActual,
        walkInDiffVsYesterday: tRec.totalWalkIn - yRec.totalWalkIn,
        convDiffVsYesterday: tTot.salesConversion - yTot.salesConversion,
      };
    });

    eodBreakdown = { declared, inProgress, noData };

    const selOutlets = getOutletsByZone('selangor');
    const pjOutlets = getOutletsByZone('petaling-jaya');
    const selToday = toTotalsSummary(aggregateRegionalRecords(dateKey, todayMap, selOutlets));
    const selYest = toTotalsSummary(aggregateRegionalRecords(yesterdayDateKey, yesterdayMap, selOutlets));
    const pjToday = toTotalsSummary(aggregateRegionalRecords(dateKey, todayMap, pjOutlets));
    const pjYest = toTotalsSummary(aggregateRegionalRecords(yesterdayDateKey, yesterdayMap, pjOutlets));

    dailyZones = {
      selangor: {
        today: selToday,
        yesterday: selYest,
        salesDiff: selToday.salesActual - selYest.salesActual,
      },
      petalingJaya: {
        today: pjToday,
        yesterday: pjYest,
        salesDiff: pjToday.salesActual - pjYest.salesActual,
      },
    };
  } else {
    const rec = todayMap[targetOutlet.id];
    singleEodStatus =
      rec?.eodStatus === 'declared' ? 'declared' : todayTotals.hasData ? 'in_progress' : 'no_data';
  }

  // --- 2. Current Month MTD ---
  const curMtd = collectMonthSubset(currentMonthMap, scopeOutlets, mtdCutoffDay);
  const curMtdTotals = toTotalsSummary(curMtd.aggregate);

  let mtdZones: AiKpiContextSnapshot['monthlyMtd']['zones'];
  if (isRegional) {
    const selMtd = collectMonthSubset(currentMonthMap, getOutletsByZone('selangor'), mtdCutoffDay);
    const pjMtd = collectMonthSubset(currentMonthMap, getOutletsByZone('petaling-jaya'), mtdCutoffDay);
    mtdZones = {
      selangor: toTotalsSummary(selMtd.aggregate),
      petalingJaya: toTotalsSummary(pjMtd.aggregate),
    };
  }

  const dailyTrendPoints = curMtd.dailySeries.map(({ dateKey: dKey, agg }) => {
    const tot = calcRecordTotals(agg);
    return {
      date: formatDisplayDate(dKey),
      sales: tot.totalActual,
      target: tot.totalTarget,
      achPct: tot.totalAchievement,
      walkIn: agg.totalWalkIn,
      convPct: tot.salesConversion,
    };
  });

  const activeSalesDays = dailyTrendPoints.filter((d) => d.sales > 0);
  const bestDay =
    activeSalesDays.length > 0
      ? activeSalesDays.reduce((best, cur) => (cur.sales > best.sales ? cur : best))
      : null;
  const slowestActiveDay =
    activeSalesDays.length > 0
      ? activeSalesDays.reduce((low, cur) => (cur.sales < low.sales ? cur : low))
      : null;

  // --- 3. Month-to-Month Comparison ---
  const prevSameDayMtd = collectMonthSubset(prevMonthMap, scopeOutlets, prevSameDayCutoff);
  const prevFullMonth = collectMonthSubset(prevMonthMap, scopeOutlets);
  const prevSameDayTotals = toTotalsSummary(prevSameDayMtd.aggregate);
  const prevFullTotals = toTotalsSummary(prevFullMonth.aggregate);

  let momOutlets: OutletMonthComparison[] | undefined;
  if (isRegional) {
    momOutlets = OUTLETS.map((o) => {
      const cSub = collectMonthSubset(currentMonthMap, [o], mtdCutoffDay);
      const pSame = collectMonthSubset(prevMonthMap, [o], prevSameDayCutoff);
      const pFull = collectMonthSubset(prevMonthMap, [o]);
      const cTot = toTotalsSummary(cSub.aggregate);
      const pSameTot = toTotalsSummary(pSame.aggregate);
      const pFullTot = toTotalsSummary(pFull.aggregate);

      return {
        outlet: o.shortName,
        zone: o.zone === 'selangor' ? 'Selangor' : 'Petaling Jaya',
        activeDays: cSub.activeDays,
        mtdSales: cTot.salesActual,
        mtdTarget: cTot.salesTarget,
        mtdAchPct: cTot.achPct,
        mtdWalkIn: cTot.walkIn,
        mtdConvPct: cTot.conversionPct,
        prevSameDaySales: pSameTot.salesActual,
        momSalesDiff: cTot.salesActual - pSameTot.salesActual,
        momSalesPct: pctChange(cTot.salesActual, pSameTot.salesActual),
        prevFullMonthSales: pFullTot.salesActual,
      };
    });
  }

  const currentMonthLabel = formatMonthLabel(currentMonthKey);
  const previousMonthLabel = formatMonthLabel(prevMonthKey);

  return {
    generatedAt: new Date().toISOString(),
    role: session.role,
    scopeLabel: isRegional ? 'All URSELPJ (9 Outlets: Selangor 7 + Petaling Jaya 2)' : targetOutlet.name,
    selectedDate: formatDisplayDate(dateKey),
    yesterdayDate: formatDisplayDate(yesterdayDateKey),
    currentMonthLabel,
    previousMonthLabel,
    mtdCutoffDay,
    dailyComparison: {
      today: todayTotals,
      yesterday: yestTotals,
      deltas: {
        salesDiff: todayTotals.salesActual - yestTotals.salesActual,
        salesDiffPct: pctChange(todayTotals.salesActual, yestTotals.salesActual),
        walkInDiff: todayTotals.walkIn - yestTotals.walkIn,
        conversionDiffPts: todayTotals.conversionPct - yestTotals.conversionPct,
        achDiffPts: todayTotals.achPct - yestTotals.achPct,
      },
      eodBreakdown,
      eodStatus: singleEodStatus,
      zones: dailyZones,
      kpiBreakdown: toKpiBreakdown(todayAgg, yestAgg),
      outlets: dailyOutlets,
    },
    monthlyMtd: {
      period: `${currentMonthLabel} (Day 1–${mtdCutoffDay})`,
      activeDays: curMtd.activeDays,
      totals: curMtdTotals,
      zones: mtdZones,
      kpiBreakdown: toKpiBreakdown(curMtd.aggregate),
      recentDailyTrend: dailyTrendPoints.slice(-10),
      bestDay: bestDay ? { date: bestDay.date, sales: bestDay.sales, achPct: bestDay.achPct } : null,
      slowestActiveDay: slowestActiveDay
        ? { date: slowestActiveDay.date, sales: slowestActiveDay.sales, achPct: slowestActiveDay.achPct }
        : null,
    },
    monthToMonth: {
      sameDayWindowLabel: `${currentMonthLabel} (Day 1–${mtdCutoffDay}) vs ${previousMonthLabel} (Day 1–${prevSameDayCutoff})`,
      currentMtd: curMtdTotals,
      previousMonthSameDayMtd: prevSameDayTotals,
      previousMonthFull: prevFullTotals,
      deltasVsPrevSameDay: {
        salesDiff: curMtdTotals.salesActual - prevSameDayTotals.salesActual,
        salesDiffPct: pctChange(curMtdTotals.salesActual, prevSameDayTotals.salesActual),
        targetDiff: curMtdTotals.salesTarget - prevSameDayTotals.salesTarget,
        achDiffPts: curMtdTotals.achPct - prevSameDayTotals.achPct,
        walkInDiff: curMtdTotals.walkIn - prevSameDayTotals.walkIn,
        conversionDiffPts: curMtdTotals.conversionPct - prevSameDayTotals.conversionPct,
      },
      progressVsPrevFullMonthSalesPct:
        prevFullTotals.salesActual > 0
          ? Math.round((curMtdTotals.salesActual / prevFullTotals.salesActual) * 100)
          : null,
      kpiBreakdownVsPrevSameDay: toKpiBreakdown(curMtd.aggregate, prevSameDayMtd.aggregate),
      outlets: momOutlets,
    },
  };
}
