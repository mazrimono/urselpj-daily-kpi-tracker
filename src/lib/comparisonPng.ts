import {
  OUTLETS,
  KPI_DEFINITIONS,
  aggregateRegionalRecords,
  calcAchievement,
  calcRecordTotals,
  getAchievementBadgeStyle,
  type OutletDayRecord,
} from '../types/kpi';
import { formatDisplayDate } from './dateUtils';

export type ComparisonRankMode = 'actual' | 'achievement';

const FONT_SANS =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  border: string,
  textColor: string,
  text: string,
  font = `700 12px ${FONT_SANS}`,
  align: 'center' | 'left' = 'center'
) {
  roundRectPath(ctx, x, y, w, h, 6);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  if (align === 'center') {
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, text, w - 10), x + w / 2, y + h / 2 + 0.5);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, text, w - 12), x + 7, y + h / 2 + 0.5);
  }
}

function drawDeltaBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  diff: number,
  hasYestData: boolean,
  suffix = ''
) {
  const w = 66;
  const h = 22;
  const x = cx - w / 2;
  const y = cy - h / 2;

  if (!hasYestData && diff === 0) {
    drawPill(ctx, x, y, w, h, '#F1F5F9', '#E2E8F0', '#94A3B8', '—');
    return;
  }
  if (diff > 0) {
    drawPill(ctx, x, y, w, h, '#D1FAE5', '#A7F3D0', '#065F46', `▲ +${diff}${suffix}`, `800 12px ${FONT_SANS}`);
    return;
  }
  if (diff < 0) {
    drawPill(ctx, x, y, w, h, '#FEE2E2', '#FECACA', '#991B1B', `▼ ${diff}${suffix}`, `800 12px ${FONT_SANS}`);
    return;
  }
  drawPill(ctx, x, y, w, h, '#F1F5F9', '#CBD5E1', '#475569', `0${suffix}`, `700 12px ${FONT_SANS}`);
}

interface HighLowEntry {
  name: string;
  metricValue: number;
  displayValue: string;
  subText?: string;
}

function pickHighLow(items: HighLowEntry[]): { high: HighLowEntry[]; low: HighLowEntry[] } {
  if (items.length === 0) return { high: [], low: [] };
  let maxV = -Infinity;
  let minV = Infinity;
  for (const it of items) {
    if (it.metricValue > maxV) maxV = it.metricValue;
    if (it.metricValue < minV) minV = it.metricValue;
  }
  return {
    high: items.filter((i) => i.metricValue === maxV),
    low: items.filter((i) => i.metricValue === minV),
  };
}

function summarizeGroup(list: HighLowEntry[]): string {
  if (list.length === 0) return '—';
  if (list.length === 1) return list[0].name;
  if (list.length === 2) return `${list[0].name}, ${list[1].name}`;
  return `${list[0].name}, ${list[1].name} +${list.length - 2}`;
}

function triggerPngDownload(dataUrl: string, filename: string) {
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ============================================================================
// 1. REGIONAL MASTER PERFORMANCE COMPARISON PNG (9 OUTLETS)
// ============================================================================

export interface RegionalComparisonPngOptions {
  dateKey: string;
  yesterdayDateKey: string;
  recordsByOutlet: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet: Record<string, OutletDayRecord>;
  rankMode: ComparisonRankMode;
  outletsSubset?: typeof OUTLETS;
  titleOverride?: string;
  slugOverride?: string;
}

export function renderRegionalComparisonPngDataUrl(opts: RegionalComparisonPngOptions): string {
  const {
    dateKey,
    yesterdayDateKey,
    recordsByOutlet,
    yesterdayRecordsByOutlet,
    rankMode,
    outletsSubset = OUTLETS,
    titleOverride,
  } = opts;

  const todayAgg = aggregateRegionalRecords(dateKey, recordsByOutlet, outletsSubset);
  const yestAgg = aggregateRegionalRecords(yesterdayDateKey, yesterdayRecordsByOutlet, outletsSubset);
  const todayTotals = calcRecordTotals(todayAgg);
  const yestTotals = calcRecordTotals(yestAgg);

  const todayDisplay = formatDisplayDate(dateKey);
  const yestDisplay = formatDisplayDate(yesterdayDateKey);
  const todayShort = todayDisplay.slice(0, 5);
  const yestShort = yestDisplay.slice(0, 5);

  const outletMetrics = outletsSubset.map((outlet) => {
    const rec = recordsByOutlet[outlet.id];
    const totals = rec ? calcRecordTotals(rec) : null;
    return {
      outlet,
      rec,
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

  const salesHL = pickHighLow(
    outletMetrics.map((m) => ({
      name: m.outlet.shortName,
      metricValue: rankMode === 'actual' ? m.totalActual : m.totalAch,
      displayValue: rankMode === 'actual' ? String(m.totalActual) : `${m.totalAch}%`,
      subText: `${m.totalActual}/${m.totalTarget} • ${m.totalAch}% Ach`,
    }))
  );

  const convHL = pickHighLow(
    outletMetrics.map((m) => ({
      name: m.outlet.shortName,
      metricValue: m.conversion,
      displayValue: `${m.conversion}%`,
      subText: `${m.totalActual} sales ÷ ${m.walkIn} WI`,
    }))
  );

  // Canvas dimensions (2x Retina)
  const scale = 2;
  const width = 1040;
  const headerH = 74;
  const spotlightH = 92;
  const tableHeaderH = 34;
  const sectionH = 28;
  const rowH = 36;
  const footerPad = 24;

  // 4 section banners + 16 data rows (11 main + 2 breakdown + 3 summary)
  const totalHeight = headerH + spotlightH + tableHeaderH + sectionH * 4 + rowH * 16 + footerPad;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(scale, scale);

  // White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalHeight);

  // 1. Dark Navy Header Banner
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(0, 0, width, headerH);
  ctx.fillStyle = '#FF6B00';
  ctx.fillRect(0, 0, 8, headerH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 20px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    titleOverride || `URSELPJ REGIONAL PERFORMANCE COMPARISON (${outletsSubset.length} OUTLETS)`,
    24,
    28
  );

  ctx.fillStyle = '#93C5FD';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText(
    `Yesterday (${yestDisplay}) vs Today (${todayDisplay})  •  Highest & Lowest Outlet by Every KPI Element`,
    24,
    52
  );

  // Rank mode pill on top right
  drawPill(
    ctx,
    width - 178,
    22,
    158,
    28,
    rankMode === 'actual' ? '#FF6B00' : '#0052CC',
    'rgba(255,255,255,0.25)',
    '#FFFFFF',
    rankMode === 'actual' ? 'Ranked by Actual' : 'Ranked by Ach %',
    `800 12px ${FONT_SANS}`
  );

  let y = headerH;

  // 2. Top 4 Executive Spotlight Cards
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, y, width, spotlightH);

  const cards = [
    {
      label: rankMode === 'actual' ? 'HIGHEST TOTAL SALES' : 'HIGHEST SALES ACH %',
      name: summarizeGroup(salesHL.high),
      sub: salesHL.high[0]?.subText ?? '—',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      labelColor: '#065F46',
      subColor: '#047857',
    },
    {
      label: rankMode === 'actual' ? 'LOWEST TOTAL SALES' : 'LOWEST SALES ACH %',
      name: summarizeGroup(salesHL.low),
      sub: salesHL.low[0]?.subText ?? '—',
      bg: '#FEF2F2',
      border: '#FECACA',
      labelColor: '#991B1B',
      subColor: '#B91C1C',
    },
    {
      label: 'HIGHEST CONVERSION %',
      name: summarizeGroup(convHL.high),
      sub: `${convHL.high[0]?.displayValue ?? '0%'} • ${convHL.high[0]?.subText ?? ''}`,
      bg: '#ECFDF5',
      border: '#A7F3D0',
      labelColor: '#065F46',
      subColor: '#047857',
    },
    {
      label: 'LOWEST CONVERSION %',
      name: summarizeGroup(convHL.low),
      sub: `${convHL.low[0]?.displayValue ?? '0%'} • ${convHL.low[0]?.subText ?? ''}`,
      bg: '#FEF2F2',
      border: '#FECACA',
      labelColor: '#991B1B',
      subColor: '#B91C1C',
    },
  ];

  const cardGap = 12;
  const padX = 16;
  const cardW = (width - padX * 2 - cardGap * 3) / 4;
  const cardH = 68;
  const cardY = y + 12;

  cards.forEach((c, idx) => {
    const cx = padX + idx * (cardW + cardGap);
    roundRectPath(ctx, cx, cardY, cardW, cardH, 10);
    ctx.fillStyle = c.bg;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.labelColor;
    ctx.font = `800 10px ${FONT_SANS}`;
    ctx.fillText(c.label, cx + 12, cardY + 16);

    ctx.fillStyle = '#0B1F3A';
    ctx.font = `800 14px ${FONT_SANS}`;
    ctx.fillText(fitText(ctx, c.name, cardW - 24), cx + 12, cardY + 36);

    ctx.fillStyle = c.subColor;
    ctx.font = `700 11px ${FONT_SANS}`;
    ctx.fillText(fitText(ctx, c.sub, cardW - 24), cx + 12, cardY + 54);
  });

  y += spotlightH;

  // 3. Table Column Layout
  const colKpi = 250;
  const colYest = 120;
  const colToday = 136;
  const colDiff = 94;
  const colHigh = 220;
  const colLow = width - colKpi - colYest - colToday - colDiff - colHigh; // 220

  const x0 = 0;
  const x1 = x0 + colKpi;
  const x2 = x1 + colYest;
  const x3 = x2 + colToday;
  const x4 = x3 + colDiff;
  const x5 = x4 + colHigh;

  // Table Header Row
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, y, width, tableHeaderH);
  ctx.fillStyle = '#334155';
  ctx.font = `800 11px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('KPI ELEMENT', 16, y + tableHeaderH / 2);
  ctx.textAlign = 'center';
  ctx.fillText(`YEST (${yestShort})`, x1 + colYest / 2, y + tableHeaderH / 2);
  ctx.fillText(`TODAY (${todayShort})`, x2 + colToday / 2, y + tableHeaderH / 2);
  ctx.fillText('DIFF', x3 + colDiff / 2, y + tableHeaderH / 2);
  ctx.textAlign = 'left';
  ctx.fillText('HIGHEST OUTLET', x4 + 10, y + tableHeaderH / 2);
  ctx.fillText('LOWEST OUTLET', x5 + 10, y + tableHeaderH / 2);
  y += tableHeaderH;

  const drawSection = (title: string, isSummary = false) => {
    ctx.fillStyle = isSummary ? '#E2E8F0' : '#FEF08A';
    ctx.fillRect(0, y, width, sectionH);
    ctx.strokeStyle = isSummary ? '#CBD5E1' : '#FDE047';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + sectionH);
    ctx.lineTo(width, y + sectionH);
    ctx.stroke();

    ctx.fillStyle = '#0B1F3A';
    ctx.font = `800 11px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 16, y + sectionH / 2);
    y += sectionH;
  };

  const drawOutletPill = (x: number, w: number, list: HighLowEntry[], tone: 'high' | 'low') => {
    const isHigh = tone === 'high';
    const label = `${summarizeGroup(list)} (${list[0]?.displayValue ?? '0'})`;
    drawPill(
      ctx,
      x + 6,
      y + 6,
      w - 14,
      rowH - 12,
      isHigh ? '#ECFDF5' : '#FEF2F2',
      isHigh ? '#A7F3D0' : '#FECACA',
      isHigh ? '#065F46' : '#991B1B',
      label,
      `700 11.5px ${FONT_SANS}`,
      'left'
    );
  };

  const drawDataRow = (params: {
    label: string;
    indented?: boolean;
    yestMain: string;
    yestSub?: string;
    todayMain: string;
    todayBadgeText?: string;
    todayBadgeBg?: string;
    todayBadgeColor?: string;
    diff: number;
    diffSuffix?: string;
    high: HighLowEntry[];
    low: HighLowEntry[];
    bg?: string;
    bold?: boolean;
  }) => {
    ctx.fillStyle = params.bg || '#FFFFFF';
    ctx.fillRect(0, y, width, rowH);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + rowH);
    ctx.lineTo(width, y + rowH);
    ctx.stroke();

    // KPI Element
    ctx.fillStyle = params.indented ? '#334155' : '#0F172A';
    ctx.font = `${params.bold ? '800' : params.indented ? '500' : '700'} 12.5px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      fitText(ctx, params.label, colKpi - (params.indented ? 34 : 22)),
      params.indented ? 28 : 16,
      y + rowH / 2
    );

    // Yesterday
    ctx.textAlign = 'center';
    if (params.yestSub) {
      ctx.fillStyle = '#334155';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillText(params.yestMain, x1 + colYest / 2, y + 12);
      ctx.fillStyle = '#64748B';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(params.yestSub, x1 + colYest / 2, y + 26);
    } else {
      ctx.fillStyle = '#334155';
      ctx.font = `700 12.5px ${FONT_SANS}`;
      ctx.fillText(params.yestMain, x1 + colYest / 2, y + rowH / 2);
    }

    // Today
    if (params.todayBadgeText) {
      ctx.fillStyle = '#0B1F3A';
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.fillText(params.todayMain, x2 + colToday / 2, y + 11);
      drawPill(
        ctx,
        x2 + colToday / 2 - 26,
        y + 18,
        52,
        15,
        params.todayBadgeBg || '#E2E8F0',
        params.todayBadgeBg || '#E2E8F0',
        params.todayBadgeColor || '#0F172A',
        params.todayBadgeText,
        `800 10px ${FONT_SANS}`
      );
    } else {
      ctx.fillStyle = '#0B1F3A';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillText(params.todayMain, x2 + colToday / 2, y + rowH / 2);
    }

    // Diff
    drawDeltaBadge(ctx, x3 + colDiff / 2, y + rowH / 2, params.diff, yestTotals.hasData, params.diffSuffix);

    // High & Low Outlet Pills
    drawOutletPill(x4, colHigh, params.high, 'high');
    drawOutletPill(x5, colLow, params.low, 'low');

    y += rowH;
  };

  const drawMainDef = (def: (typeof KPI_DEFINITIONS)[number]) => {
    const tVal = todayAgg.kpis[def.key];
    const yVal = yestAgg.kpis[def.key];
    const tPct = calcAchievement(tVal.actual, tVal.target);
    const yPct = calcAchievement(yVal.actual, yVal.target);
    const tBadge = getAchievementBadgeStyle(tPct);

    const hl = pickHighLow(
      outletMetrics.map((m) => {
        const k = m.rec?.kpis?.[def.key] ?? { target: 0, actual: 0 };
        const pct = calcAchievement(k.actual, k.target);
        return {
          name: m.outlet.shortName,
          metricValue: rankMode === 'actual' ? k.actual : pct,
          displayValue: rankMode === 'actual' ? String(k.actual) : `${pct}%`,
        };
      })
    );

    drawDataRow({
      label: def.label,
      indented: Boolean(def.subGroup),
      yestMain: `${yVal.actual}/${yVal.target}`,
      yestSub: `${yPct}%`,
      todayMain: `${tVal.actual}/${tVal.target}`,
      todayBadgeText: `${tPct}%`,
      todayBadgeBg: tBadge.bg,
      todayBadgeColor: tBadge.text,
      diff: tVal.actual - yVal.actual,
      high: hl.high,
      low: hl.low,
    });
  };

  const consumerKpis = KPI_DEFINITIONS.filter((k) => k.section === 'CONSUMER');
  const smeKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SME');
  const smartKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SMART DEVICES / SMART HOME');

  // Section 1: CONSUMER
  drawSection('SECTION 1: CONSUMER');
  consumerKpis.slice(0, 4).forEach(drawMainDef);

  const uni5gHL = pickHighLow(
    outletMetrics.map((m) => ({
      name: m.outlet.shortName,
      metricValue: m.uni5g,
      displayValue: String(m.uni5g),
    }))
  );
  drawDataRow({
    label: 'UNI5G 39 & 69 (Breakdown)',
    indented: true,
    yestMain: String(yestAgg.breakdown.uni5g3969),
    todayMain: String(todayAgg.breakdown.uni5g3969),
    diff: todayAgg.breakdown.uni5g3969 - yestAgg.breakdown.uni5g3969,
    high: uni5gHL.high,
    low: uni5gHL.low,
    bg: '#F8FAFC',
  });

  const simHL = pickHighLow(
    outletMetrics.map((m) => ({
      name: m.outlet.shortName,
      metricValue: rankMode === 'actual' ? m.simContract : m.simPct,
      displayValue: rankMode === 'actual' ? String(m.simContract) : `${m.simPct}%`,
    }))
  );
  drawDataRow({
    label: 'SIM Contract (30%) (Breakdown)',
    indented: true,
    yestMain: String(yestAgg.breakdown.simContract30),
    yestSub: `${yestTotals.simContractPct}%`,
    todayMain: String(todayAgg.breakdown.simContract30),
    todayBadgeText: `${todayTotals.simContractPct}%`,
    todayBadgeBg: '#DBEAFE',
    todayBadgeColor: '#1E40AF',
    diff: todayAgg.breakdown.simContract30 - yestAgg.breakdown.simContract30,
    high: simHL.high,
    low: simHL.low,
    bg: '#F8FAFC',
  });

  consumerKpis.slice(4).forEach(drawMainDef);

  // Section 2: SME
  drawSection('SECTION 2: SME');
  smeKpis.forEach(drawMainDef);

  // Section 3: SMART DEVICES / SMART HOME
  drawSection('SECTION 3: SMART DEVICES / SMART HOME');
  smartKpis.forEach(drawMainDef);

  // Section 4: SUMMARY & CONVERSION
  drawSection('SECTION 4: SUMMARY & CONVERSION', true);
  const totalBadge = getAchievementBadgeStyle(todayTotals.totalAchievement);
  drawDataRow({
    label: 'Total Sales',
    yestMain: `${yestTotals.totalActual}/${yestTotals.totalTarget}`,
    yestSub: `${yestTotals.totalAchievement}%`,
    todayMain: `${todayTotals.totalActual}/${todayTotals.totalTarget}`,
    todayBadgeText: `${todayTotals.totalAchievement}%`,
    todayBadgeBg: totalBadge.bg,
    todayBadgeColor: totalBadge.text,
    diff: todayTotals.totalActual - yestTotals.totalActual,
    high: salesHL.high,
    low: salesHL.low,
    bg: '#F8FAFC',
    bold: true,
  });

  const walkInHL = pickHighLow(
    outletMetrics.map((m) => ({
      name: m.outlet.shortName,
      metricValue: m.walkIn,
      displayValue: String(m.walkIn),
    }))
  );
  drawDataRow({
    label: 'Total Walk In',
    yestMain: String(yestAgg.totalWalkIn),
    todayMain: String(todayAgg.totalWalkIn),
    diff: todayAgg.totalWalkIn - yestAgg.totalWalkIn,
    high: walkInHL.high,
    low: walkInHL.low,
    bold: true,
  });

  drawDataRow({
    label: 'Sales Conversion %',
    yestMain: `${yestTotals.salesConversion}%`,
    todayMain: `${todayTotals.salesConversion}%`,
    diff: todayTotals.salesConversion - yestTotals.salesConversion,
    diffSuffix: '%',
    high: convHL.high,
    low: convHL.low,
    bg: '#F8FAFC',
    bold: true,
  });

  // Footer note
  ctx.fillStyle = '#64748B';
  ctx.font = `600 11px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `URSELPJ Daily Sales & KPI System • Generated ${todayDisplay}`,
    width - 14,
    totalHeight - footerPad / 2
  );

  // Crisp outer border
  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, totalHeight - 2);

  return canvas.toDataURL('image/png');
}

export function downloadRegionalComparisonPng(opts: RegionalComparisonPngOptions): void {
  const url = renderRegionalComparisonPngDataUrl(opts);
  const slug = opts.slugOverride || 'Regional';
  triggerPngDownload(url, `URSELPJ_${slug}_Comparison_${opts.dateKey}.png`);
}

// ============================================================================
// 2. INDIVIDUAL OUTLET PERFORMANCE COMPARISON PNG
// ============================================================================

export interface OutletComparisonPngOptions {
  outletId: string;
  outletName: string;
  dateKey: string;
  yesterdayDateKey: string;
  record: OutletDayRecord;
  yesterdayRecord: OutletDayRecord;
  rankMode: ComparisonRankMode;
}

export function renderOutletComparisonPngDataUrl(opts: OutletComparisonPngOptions): string {
  const { outletName, dateKey, yesterdayDateKey, record, yesterdayRecord, rankMode } = opts;

  const todayTotals = calcRecordTotals(record);
  const yestTotals = calcRecordTotals(yesterdayRecord);

  const todayDisplay = formatDisplayDate(dateKey);
  const yestDisplay = formatDisplayDate(yesterdayDateKey);
  const todayShort = todayDisplay.slice(0, 5);
  const yestShort = yestDisplay.slice(0, 5);

  const kpiItems = KPI_DEFINITIONS.map((def) => {
    const t = record.kpis[def.key];
    const y = yesterdayRecord.kpis[def.key];
    const pct = calcAchievement(t.actual, t.target);
    return {
      key: def.key,
      name: def.label,
      metricValue: rankMode === 'actual' ? t.actual : pct,
      displayValue: rankMode === 'actual' ? `${t.actual}/${t.target}` : `${pct}%`,
      subText: `${t.actual}/${t.target} • ${pct}% Ach`,
      diff: t.actual - y.actual,
    };
  });

  const kpiHL = pickHighLow(kpiItems);
  const highKeys = new Set(kpiHL.high.map((i) => i.name));
  const lowKeys = new Set(kpiHL.low.map((i) => i.name));

  const sortedDiff = [...kpiItems].sort((a, b) => b.diff - a.diff);
  const maxDiff = sortedDiff[0]?.diff ?? 0;
  const minDiff = sortedDiff[sortedDiff.length - 1]?.diff ?? 0;
  const topGains = kpiItems.filter((k) => k.diff === maxDiff);
  const topDrops = kpiItems.filter((k) => k.diff === minDiff);

  const scale = 2;
  const width = 860;
  const headerH = 74;
  const spotlightH = 92;
  const tableHeaderH = 34;
  const sectionH = 28;
  const rowH = 36;
  const footerPad = 24;

  const totalHeight = headerH + spotlightH + tableHeaderH + sectionH * 4 + rowH * 16 + footerPad;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(scale, scale);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalHeight);

  // Header
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(0, 0, width, headerH);
  ctx.fillStyle = '#FF6B00';
  ctx.fillRect(0, 0, 8, headerH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 19px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    fitText(ctx, `${outletName.toUpperCase()} — PERFORMANCE COMPARISON`, width - 210),
    24,
    28
  );

  ctx.fillStyle = '#93C5FD';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText(
    `Yesterday (${yestDisplay}) vs Today (${todayDisplay})  •  Highest & Lowest KPI Elements`,
    24,
    52
  );

  drawPill(
    ctx,
    width - 172,
    22,
    152,
    28,
    rankMode === 'actual' ? '#FF6B00' : '#0052CC',
    'rgba(255,255,255,0.25)',
    '#FFFFFF',
    rankMode === 'actual' ? 'Ranked by Actual' : 'Ranked by Ach %',
    `800 12px ${FONT_SANS}`
  );

  let y = headerH;

  // Spotlight Cards
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, y, width, spotlightH);

  const cards = [
    {
      label: rankMode === 'actual' ? 'HIGHEST KPI (ACTUAL)' : 'HIGHEST KPI (ACH %)',
      name: summarizeGroup(kpiHL.high),
      sub: kpiHL.high[0]?.subText ?? '—',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      labelColor: '#065F46',
      subColor: '#047857',
    },
    {
      label: rankMode === 'actual' ? 'LOWEST KPI (ACTUAL)' : 'LOWEST KPI (ACH %)',
      name: summarizeGroup(kpiHL.low),
      sub: kpiHL.low[0]?.subText ?? '—',
      bg: '#FEF2F2',
      border: '#FECACA',
      labelColor: '#991B1B',
      subColor: '#B91C1C',
    },
    {
      label: `TOP GAIN VS ${yestShort}`,
      name: yestTotals.hasData ? summarizeGroup(topGains) : 'No yest data',
      sub: yestTotals.hasData ? `${maxDiff > 0 ? `+${maxDiff}` : maxDiff} sales vs ${yestShort}` : '—',
      bg: '#EFF6FF',
      border: '#BFDBFE',
      labelColor: '#0052CC',
      subColor: '#1D4ED8',
    },
    {
      label: `BIGGEST DROP VS ${yestShort}`,
      name: yestTotals.hasData ? summarizeGroup(topDrops) : 'No yest data',
      sub: yestTotals.hasData ? `${minDiff > 0 ? `+${minDiff}` : minDiff} sales vs ${yestShort}` : '—',
      bg: '#FFFBEB',
      border: '#FDE68A',
      labelColor: '#92400E',
      subColor: '#B45309',
    },
  ];

  const cardGap = 10;
  const padX = 16;
  const cardW = (width - padX * 2 - cardGap * 3) / 4;
  const cardH = 68;
  const cardY = y + 12;

  cards.forEach((c, idx) => {
    const cx = padX + idx * (cardW + cardGap);
    roundRectPath(ctx, cx, cardY, cardW, cardH, 10);
    ctx.fillStyle = c.bg;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.labelColor;
    ctx.font = `800 9.5px ${FONT_SANS}`;
    ctx.fillText(c.label, cx + 10, cardY + 16);

    ctx.fillStyle = '#0B1F3A';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillText(fitText(ctx, c.name, cardW - 20), cx + 10, cardY + 36);

    ctx.fillStyle = c.subColor;
    ctx.font = `700 11px ${FONT_SANS}`;
    ctx.fillText(fitText(ctx, c.sub, cardW - 20), cx + 10, cardY + 54);
  });

  y += spotlightH;

  // Table columns
  const colKpi = 300;
  const colYest = 130;
  const colToday = 140;
  const colDiff = 110;
  const colStatus = width - colKpi - colYest - colToday - colDiff; // 180

  const x1 = colKpi;
  const x2 = x1 + colYest;
  const x3 = x2 + colToday;
  const x4 = x3 + colDiff;

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, y, width, tableHeaderH);
  ctx.fillStyle = '#334155';
  ctx.font = `800 11px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('KPI ELEMENT', 16, y + tableHeaderH / 2);
  ctx.textAlign = 'center';
  ctx.fillText(`YEST (${yestShort})`, x1 + colYest / 2, y + tableHeaderH / 2);
  ctx.fillText(`TODAY (${todayShort})`, x2 + colToday / 2, y + tableHeaderH / 2);
  ctx.fillText('DIFF', x3 + colDiff / 2, y + tableHeaderH / 2);
  ctx.fillText('STATUS / RANK', x4 + colStatus / 2, y + tableHeaderH / 2);
  y += tableHeaderH;

  const drawSection = (title: string, isSummary = false) => {
    ctx.fillStyle = isSummary ? '#E2E8F0' : '#FEF08A';
    ctx.fillRect(0, y, width, sectionH);
    ctx.strokeStyle = isSummary ? '#CBD5E1' : '#FDE047';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + sectionH);
    ctx.lineTo(width, y + sectionH);
    ctx.stroke();

    ctx.fillStyle = '#0B1F3A';
    ctx.font = `800 11px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 16, y + sectionH / 2);
    y += sectionH;
  };

  const drawRow = (params: {
    label: string;
    indented?: boolean;
    yestMain: string;
    yestSub?: string;
    todayMain: string;
    todayBadgeText?: string;
    todayBadgeBg?: string;
    todayBadgeColor?: string;
    diff: number;
    diffSuffix?: string;
    statusText: string;
    statusBg: string;
    statusBorder: string;
    statusColor: string;
    bg?: string;
    bold?: boolean;
  }) => {
    ctx.fillStyle = params.bg || '#FFFFFF';
    ctx.fillRect(0, y, width, rowH);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + rowH);
    ctx.lineTo(width, y + rowH);
    ctx.stroke();

    ctx.fillStyle = params.indented ? '#334155' : '#0F172A';
    ctx.font = `${params.bold ? '800' : params.indented ? '500' : '700'} 12.5px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      fitText(ctx, params.label, colKpi - (params.indented ? 34 : 22)),
      params.indented ? 28 : 16,
      y + rowH / 2
    );

    ctx.textAlign = 'center';
    if (params.yestSub) {
      ctx.fillStyle = '#334155';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillText(params.yestMain, x1 + colYest / 2, y + 12);
      ctx.fillStyle = '#64748B';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(params.yestSub, x1 + colYest / 2, y + 26);
    } else {
      ctx.fillStyle = '#334155';
      ctx.font = `700 12.5px ${FONT_SANS}`;
      ctx.fillText(params.yestMain, x1 + colYest / 2, y + rowH / 2);
    }

    if (params.todayBadgeText) {
      ctx.fillStyle = '#0B1F3A';
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.fillText(params.todayMain, x2 + colToday / 2, y + 11);
      drawPill(
        ctx,
        x2 + colToday / 2 - 26,
        y + 18,
        52,
        15,
        params.todayBadgeBg || '#E2E8F0',
        params.todayBadgeBg || '#E2E8F0',
        params.todayBadgeColor || '#0F172A',
        params.todayBadgeText,
        `800 10px ${FONT_SANS}`
      );
    } else {
      ctx.fillStyle = '#0B1F3A';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillText(params.todayMain, x2 + colToday / 2, y + rowH / 2);
    }

    drawDeltaBadge(ctx, x3 + colDiff / 2, y + rowH / 2, params.diff, yestTotals.hasData, params.diffSuffix);

    drawPill(
      ctx,
      x4 + 20,
      y + 7,
      colStatus - 40,
      rowH - 14,
      params.statusBg,
      params.statusBorder,
      params.statusColor,
      params.statusText,
      `800 11px ${FONT_SANS}`
    );

    y += rowH;
  };

  const drawMainDef = (def: (typeof KPI_DEFINITIONS)[number]) => {
    const tVal = record.kpis[def.key];
    const yVal = yesterdayRecord.kpis[def.key];
    const tPct = calcAchievement(tVal.actual, tVal.target);
    const yPct = calcAchievement(yVal.actual, yVal.target);
    const tBadge = getAchievementBadgeStyle(tPct);

    const isHigh = highKeys.has(def.label);
    const isLow = lowKeys.has(def.label);

    let statusText = tBadge.label;
    let statusBg = tBadge.bg;
    let statusBorder = tBadge.border;
    let statusColor = tBadge.text;

    if (isHigh && !isLow) {
      statusText = '★ Highest KPI';
      statusBg = '#D1FAE5';
      statusBorder = '#6EE7B7';
      statusColor = '#065F46';
    } else if (isLow && !isHigh) {
      statusText = '▼ Lowest KPI';
      statusBg = '#FEE2E2';
      statusBorder = '#FCA5A5';
      statusColor = '#991B1B';
    }

    drawRow({
      label: def.label,
      indented: Boolean(def.subGroup),
      yestMain: `${yVal.actual}/${yVal.target}`,
      yestSub: `${yPct}%`,
      todayMain: `${tVal.actual}/${tVal.target}`,
      todayBadgeText: `${tPct}%`,
      todayBadgeBg: tBadge.bg,
      todayBadgeColor: tBadge.text,
      diff: tVal.actual - yVal.actual,
      statusText,
      statusBg,
      statusBorder,
      statusColor,
    });
  };

  const consumerKpis = KPI_DEFINITIONS.filter((k) => k.section === 'CONSUMER');
  const smeKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SME');
  const smartKpis = KPI_DEFINITIONS.filter((k) => k.section === 'SMART DEVICES / SMART HOME');

  drawSection('SECTION 1: CONSUMER');
  consumerKpis.slice(0, 4).forEach(drawMainDef);

  drawRow({
    label: 'UNI5G 39 & 69 (Breakdown)',
    indented: true,
    yestMain: String(yesterdayRecord.breakdown.uni5g3969),
    todayMain: String(record.breakdown.uni5g3969),
    diff: record.breakdown.uni5g3969 - yesterdayRecord.breakdown.uni5g3969,
    statusText: 'Breakdown',
    statusBg: '#F1F5F9',
    statusBorder: '#E2E8F0',
    statusColor: '#64748B',
    bg: '#F8FAFC',
  });

  drawRow({
    label: 'SIM Contract (30%) (Breakdown)',
    indented: true,
    yestMain: String(yesterdayRecord.breakdown.simContract30),
    yestSub: `${yestTotals.simContractPct}%`,
    todayMain: String(record.breakdown.simContract30),
    todayBadgeText: `${todayTotals.simContractPct}%`,
    todayBadgeBg: '#DBEAFE',
    todayBadgeColor: '#1E40AF',
    diff: record.breakdown.simContract30 - yesterdayRecord.breakdown.simContract30,
    statusText: todayTotals.simContractPct >= 30 ? 'On Target (≥30%)' : 'Below 30%',
    statusBg: todayTotals.simContractPct >= 30 ? '#D1FAE5' : '#FEF3C7',
    statusBorder: todayTotals.simContractPct >= 30 ? '#A7F3D0' : '#FDE68A',
    statusColor: todayTotals.simContractPct >= 30 ? '#065F46' : '#92400E',
    bg: '#F8FAFC',
  });

  consumerKpis.slice(4).forEach(drawMainDef);

  drawSection('SECTION 2: SME');
  smeKpis.forEach(drawMainDef);

  drawSection('SECTION 3: SMART DEVICES / SMART HOME');
  smartKpis.forEach(drawMainDef);

  drawSection('SECTION 4: SUMMARY & CONVERSION', true);
  const totalBadge = getAchievementBadgeStyle(todayTotals.totalAchievement);
  const achDiff = todayTotals.totalAchievement - yestTotals.totalAchievement;
  drawRow({
    label: 'Total Sales',
    yestMain: `${yestTotals.totalActual}/${yestTotals.totalTarget}`,
    yestSub: `${yestTotals.totalAchievement}%`,
    todayMain: `${todayTotals.totalActual}/${todayTotals.totalTarget}`,
    todayBadgeText: `${todayTotals.totalAchievement}%`,
    todayBadgeBg: totalBadge.bg,
    todayBadgeColor: totalBadge.text,
    diff: todayTotals.totalActual - yestTotals.totalActual,
    statusText: yestTotals.hasData
      ? `${achDiff >= 0 ? `+${achDiff}` : achDiff}% Ach`
      : totalBadge.label,
    statusBg: totalBadge.bg,
    statusBorder: totalBadge.border,
    statusColor: totalBadge.text,
    bg: '#F8FAFC',
    bold: true,
  });

  drawRow({
    label: 'Total Walk In',
    yestMain: String(yesterdayRecord.totalWalkIn),
    todayMain: String(record.totalWalkIn),
    diff: record.totalWalkIn - yesterdayRecord.totalWalkIn,
    statusText: 'Footfall',
    statusBg: '#F1F5F9',
    statusBorder: '#E2E8F0',
    statusColor: '#475569',
    bold: true,
  });

  drawRow({
    label: 'Sales Conversion %',
    yestMain: `${yestTotals.salesConversion}%`,
    todayMain: `${todayTotals.salesConversion}%`,
    diff: todayTotals.salesConversion - yestTotals.salesConversion,
    diffSuffix: '%',
    statusText: 'Conversion',
    statusBg: '#DBEAFE',
    statusBorder: '#BFDBFE',
    statusColor: '#1E40AF',
    bg: '#F8FAFC',
    bold: true,
  });

  ctx.fillStyle = '#64748B';
  ctx.font = `600 11px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `URSELPJ Daily Sales & KPI System • Generated ${todayDisplay}`,
    width - 14,
    totalHeight - footerPad / 2
  );

  ctx.strokeStyle = '#0B1F3A';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, totalHeight - 2);

  return canvas.toDataURL('image/png');
}

export function downloadOutletComparisonPng(opts: OutletComparisonPngOptions): void {
  const url = renderOutletComparisonPngDataUrl(opts);
  triggerPngDownload(url, `URSELPJ_${opts.outletId}_Comparison_${opts.dateKey}.png`);
}
