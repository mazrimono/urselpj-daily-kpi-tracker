import {
  OUTLETS,
  KPI_DEFINITIONS,
  MAIN_KPI_KEYS,
  createEmptyRecord,
  calcAchievement,
  calcRecordTotals,
  aggregateRegionalRecords,
  getAchievementBadgeStyle,
  getSimContractBadgeStyle,
  type OutletDayRecord,
} from '../types/kpi';
import {
  formatDisplayDate,
  formatMonthLabel,
  formatShortWeekday,
  formatTimestampReadable,
  getDaysInMonth,
  getMonthDateKeys,
  getMonthKeyFromDate,
  getNextMonthLabel,
  isLastDayOfMonth,
} from './dateUtils';

export interface ReportCardOptions {
  titleLabel: string; // e.g., "Outlet Name: Unifi Store KAJANG" or "URSELPJ Regional Master (9 Outlets)"
  dateKey: string;
  dateLabelOverride?: string; // e.g., "01/12 – 31/12/2026" for MTD reports
  record: OutletDayRecord;
  subtitleNote?: string;
}

export function renderOfficialReportCardDataUrl(opts: ReportCardOptions): string {
  const { titleLabel, dateKey, dateLabelOverride, record, subtitleNote } = opts;
  const totals = calcRecordTotals(record);
  const displayDate = dateLabelOverride || formatDisplayDate(dateKey);

  const scale = 2; // 2x high-resolution PNG
  const width = 760;
  const rowH = 38;
  const headerTopH = 44;
  const colHeaderH = 40;
  const sectionH = 36;
  const footerRowH = 38;
  const bottomPad = subtitleNote ? 30 : 12;

  // Row count breakdown:
  // Top bar (1) + Col header (1)
  // CONSUMER banner (1) + UF Consumer (1) + Content sub (1) + UF TV Pack (1) + UF OTT (1)
  // + UM Consumer (1) + UNI5G (1) + SIM Contract (1) + Mobile Device sub (1) + EzOwn (1) + Device Bundle (1)
  // SME banner (1) + UF SME (1) + Business Solution (1) + UM SME (1)
  // SMART DEVICES banner (1) + Smart Home (1) + Smart Devices (1)
  // Summary: Total Sales (1) + Total Walk In (1) + Sales Conversion % (1)
  const totalHeight =
    headerTopH +
    colHeaderH +
    sectionH * 3 +
    rowH * 15 +
    footerRowH * 3 +
    bottomPad;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  // Column widths
  const colKpi = 290;
  const colTarget = 148;
  const colActual = 148;
  const colAch = width - colKpi - colTarget - colActual; // 174

  const x0 = 0;
  const x1 = colKpi;
  const x2 = x1 + colTarget;
  const x3 = x2 + colActual;

  const fontSans = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';

  // White canvas background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalHeight);

  let y = 0;

  // 1. Top Header Bar (Outlet Name & Date)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, y, width, headerTopH);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 18px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleLabel, 12, y + headerTopH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.fillText(`Date: ${displayDate}`, width - 12, y + headerTopH / 2 + 1);
  y += headerTopH;

  // 2. Green Column Header Row (#00B050)
  ctx.fillStyle = '#00B050';
  ctx.fillRect(0, y, width, colHeaderH);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  [x1, x2, x3].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + colHeaderH);
    ctx.stroke();
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 17px ${fontSans}`;
  ctx.textAlign = 'center';
  ctx.fillText('KPI', x0 + colKpi / 2, y + colHeaderH / 2);
  ctx.fillText('Target', x1 + colTarget / 2, y + colHeaderH / 2);
  ctx.fillText('Actual', x2 + colActual / 2, y + colHeaderH / 2);
  ctx.fillText('Achievement', x3 + colAch / 2, y + colHeaderH / 2);
  y += colHeaderH;

  const drawSectionBanner = (label: string) => {
    ctx.fillStyle = '#FFC000';
    ctx.fillRect(0, y, width, sectionH);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.moveTo(0, y + sectionH);
    ctx.lineTo(width, y + sectionH);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 17px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, width / 2, y + sectionH / 2 + 1);
    y += sectionH;
  };

  const drawSubHeader = (label: string) => {
    ctx.fillStyle = '#4472C4';
    ctx.fillRect(0, y, x3, rowH);
    ctx.fillStyle = '#7F7F7F';
    ctx.fillRect(x3, y, colAch, rowH);

    // Subtle dividers
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + rowH);
    ctx.lineTo(width, y + rowH);
    ctx.moveTo(x1, y);
    ctx.lineTo(x1, y + rowH);
    ctx.moveTo(x3, y);
    ctx.lineTo(x3, y + rowH);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 16px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, 12, y + rowH / 2);
    y += rowH;
  };

  const drawKpiRow = (label: string, target: number, actual: number, isPrimary: boolean) => {
    const pct = calcAchievement(actual, target);
    const badge = getAchievementBadgeStyle(pct);

    ctx.fillStyle = isPrimary ? '#4472C4' : '#D9E1F2';
    ctx.fillRect(0, y, x3, rowH);

    // Achievement cell with conditional badge fill
    ctx.fillStyle = badge.bg;
    ctx.fillRect(x3, y, colAch, rowH);

    // Gridlines
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    [x1, x2, x3].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(0, y + rowH);
    ctx.lineTo(width, y + rowH);
    ctx.stroke();

    // Text
    ctx.fillStyle = isPrimary ? '#FFFFFF' : '#0F172A';
    ctx.font = `500 16px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, 12, y + rowH / 2);

    ctx.font = `600 17px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(target), x1 + colTarget / 2, y + rowH / 2);
    ctx.fillText(String(actual), x2 + colActual / 2, y + rowH / 2);

    ctx.fillStyle = badge.text;
    ctx.font = `800 17px ${fontSans}`;
    ctx.fillText(`${pct}%`, x3 + colAch / 2, y + rowH / 2);

    y += rowH;
  };

  // --- SECTION 1: CONSUMER ---
  drawSectionBanner('CONSUMER');
  drawKpiRow('UF Consumer', record.kpis.ufConsumer.target, record.kpis.ufConsumer.actual, true);
  drawSubHeader('Content');
  drawKpiRow('UF TV Pack (NI + Inbased)', record.kpis.ufTvPack.target, record.kpis.ufTvPack.actual, false);
  drawKpiRow('UF OTT (NI + Inbased)', record.kpis.ufOtt.target, record.kpis.ufOtt.actual, false);
  drawKpiRow('UM Consumer', record.kpis.umConsumer.target, record.kpis.umConsumer.actual, true);

  // Breakdown sub-rows under UM Consumer (2 rows merged on right for combined %)
  const breakdownStartY = y;
  const breakdownH = rowH * 2;
  const simBadge = getSimContractBadgeStyle(totals.simContractPct);

  ctx.fillStyle = '#D9E1F2';
  ctx.fillRect(0, breakdownStartY, x3, breakdownH);
  ctx.fillStyle = simBadge.bg;
  ctx.fillRect(x3, breakdownStartY, colAch, breakdownH);

  // Borders for breakdown rows
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x1, breakdownStartY);
  ctx.lineTo(x1, breakdownStartY + breakdownH);
  ctx.moveTo(x3, breakdownStartY);
  ctx.lineTo(x3, breakdownStartY + breakdownH);
  ctx.moveTo(0, breakdownStartY + rowH);
  ctx.lineTo(x3, breakdownStartY + rowH);
  ctx.stroke();

  // Top & bottom black separator lines around UM Consumer breakdown (like reference image)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, breakdownStartY);
  ctx.lineTo(width, breakdownStartY);
  ctx.moveTo(0, breakdownStartY + breakdownH);
  ctx.lineTo(width, breakdownStartY + breakdownH);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = `500 16px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText('UNI5G 39 & 69', 12, breakdownStartY + rowH / 2);
  ctx.fillText('SIM Contract (30%)', 12, breakdownStartY + rowH + rowH / 2);

  ctx.font = `600 17px ${fontSans}`;
  ctx.textAlign = 'center';
  const mergedCenterX = x1 + (colTarget + colActual) / 2;
  ctx.fillText(String(record.breakdown.uni5g3969), mergedCenterX, breakdownStartY + rowH / 2);
  ctx.fillText(String(record.breakdown.simContract30), mergedCenterX, breakdownStartY + rowH + rowH / 2);

  ctx.fillStyle = simBadge.text;
  ctx.font = `800 18px ${fontSans}`;
  ctx.fillText(`${totals.simContractPct}%`, x3 + colAch / 2, breakdownStartY + breakdownH / 2);

  y += breakdownH;

  drawSubHeader('Mobile Device');
  drawKpiRow('EzOwn', record.kpis.ezOwn.target, record.kpis.ezOwn.actual, false);
  drawKpiRow('Device Bundle', record.kpis.deviceBundle.target, record.kpis.deviceBundle.actual, false);

  // --- SECTION 2: SME ---
  drawSectionBanner('SME');
  drawKpiRow('UF SME', record.kpis.ufSme.target, record.kpis.ufSme.actual, true);
  drawKpiRow('Business Solution', record.kpis.businessSolution.target, record.kpis.businessSolution.actual, true);
  drawKpiRow('UM SME (SS+LS)', record.kpis.umSme.target, record.kpis.umSme.actual, true);

  // --- SECTION 3: SMART DEVICES / SMART HOME ---
  drawSectionBanner('SMART DEVICES / SMART HOME');
  drawKpiRow('Smart Home', record.kpis.smartHome.target, record.kpis.smartHome.actual, true);
  drawKpiRow('Smart Devices', record.kpis.smartDevices.target, record.kpis.smartDevices.actual, true);

  // --- SECTION 4: SUMMARY & CONVERSION ---
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(width, y);
  ctx.stroke();

  const totalBadge = getAchievementBadgeStyle(totals.totalAchievement);

  // Row: Total Sales
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, y, x3, footerRowH);
  ctx.fillStyle = totalBadge.bg;
  ctx.fillRect(x3, y, colAch, footerRowH);

  ctx.fillStyle = '#0F172A';
  ctx.font = `800 18px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText('Total Sales:', 12, y + footerRowH / 2);
  ctx.textAlign = 'center';
  ctx.fillText(String(totals.totalTarget), x1 + colTarget / 2, y + footerRowH / 2);
  ctx.fillText(String(totals.totalActual), x2 + colActual / 2, y + footerRowH / 2);
  ctx.fillStyle = totalBadge.text;
  ctx.fillText(`${totals.totalAchievement}%`, x3 + colAch / 2, y + footerRowH / 2);
  y += footerRowH;

  // Row: Total Walk In
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, y, width, footerRowH);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 18px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText('Total Walk In:', 12, y + footerRowH / 2);
  ctx.textAlign = 'center';
  ctx.fillText(String(record.totalWalkIn), x1 + colTarget / 2, y + footerRowH / 2);
  y += footerRowH;

  // Row: Sales Conversion %
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, y, width, footerRowH);
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 18px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText('Sales Conversion %:', 12, y + footerRowH / 2);
  ctx.textAlign = 'center';
  ctx.fillText(`${totals.salesConversion}%`, x1 + colTarget / 2, y + footerRowH / 2);
  y += footerRowH;

  if (subtitleNote) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 12px ${fontSans}`;
    ctx.textAlign = 'right';
    ctx.fillText(subtitleNote, width - 12, y + 14);
  }

  // Crisp outer frame
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, totalHeight - 2);

  return canvas.toDataURL('image/png');
}

export function downloadOfficialReportCardPng(opts: ReportCardOptions, fileSlug: string): void {
  const dataUrl = renderOfficialReportCardDataUrl(opts);
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `URSELPJ_${fileSlug}_${opts.dateKey}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function formatSignedDelta(diff: number, suffix = ''): string {
  if (diff > 0) return `+${diff}${suffix}`;
  if (diff < 0) return `${diff}${suffix}`;
  return `0${suffix}`;
}

function buildKpiAchievementLists(record: OutletDayRecord) {
  const kpiStats = KPI_DEFINITIONS.map((def) => {
    const k = record.kpis[def.key];
    const pct = calcAchievement(k.actual, k.target);
    const gap = Math.max(0, k.target - k.actual);
    return {
      key: def.key,
      label: def.label,
      actual: k.actual,
      target: k.target,
      pct,
      gap,
    };
  });

  const achieved = kpiStats
    .filter((s) => s.target > 0 && s.pct >= 100)
    .sort((a, b) => b.pct - a.pct);

  const near = kpiStats
    .filter((s) => s.target > 0 && s.pct >= 80 && s.pct < 100)
    .sort((a, b) => b.pct - a.pct);

  const missed = kpiStats
    .filter((s) => s.target > 0 && s.pct < 80)
    .sort((a, b) => a.pct - b.pct || b.gap - a.gap);

  const biggestGaps = kpiStats
    .filter((s) => s.gap > 0)
    .sort((a, b) => b.gap - a.gap);

  return { achieved, near, missed, biggestGaps };
}

function aggregateOutletMonthRecords(
  dateKey: string,
  liveRecord: OutletDayRecord,
  monthRecordsByDate?: Record<string, OutletDayRecord>
): { mtdRecord: OutletDayRecord; activeDays: number; totalDays: number } {
  const monthKey = getMonthKeyFromDate(dateKey);
  const allKeys = getMonthDateKeys(monthKey);
  const mtdRecord = createEmptyRecord(liveRecord.outletId, monthKey);
  let activeDays = 0;

  for (const dKey of allKeys) {
    const dayRec = dKey === dateKey ? liveRecord : monthRecordsByDate?.[dKey];
    if (!dayRec) continue;
    const t = calcRecordTotals(dayRec);
    if (!t.hasData) continue;
    activeDays++;
    for (const k of MAIN_KPI_KEYS) {
      mtdRecord.kpis[k].target += Number(dayRec.kpis[k]?.target || 0);
      mtdRecord.kpis[k].actual += Number(dayRec.kpis[k]?.actual || 0);
    }
    mtdRecord.breakdown.uni5g3969 += Number(dayRec.breakdown?.uni5g3969 || 0);
    mtdRecord.breakdown.simContract30 += Number(dayRec.breakdown?.simContract30 || 0);
    mtdRecord.totalWalkIn += Number(dayRec.totalWalkIn || 0);
  }

  return { mtdRecord, activeDays, totalDays: allKeys.length };
}

function aggregateRegionalMonthRecords(
  dateKey: string,
  liveRecordsByOutlet: Record<string, OutletDayRecord>,
  outletsSubset = OUTLETS,
  monthRecordsByDate?: Record<string, Record<string, OutletDayRecord>>
) {
  const monthKey = getMonthKeyFromDate(dateKey);
  const allKeys = getMonthDateKeys(monthKey);
  const mtdAgg = createEmptyRecord('regional-mtd', monthKey);
  let activeDays = 0;

  const perOutlet: Record<string, { rec: OutletDayRecord; activeDays: number }> = {};
  for (const o of outletsSubset) {
    perOutlet[o.id] = { rec: createEmptyRecord(o.id, monthKey), activeDays: 0 };
  }

  for (const dKey of allKeys) {
    const dayMap = dKey === dateKey ? liveRecordsByOutlet : monthRecordsByDate?.[dKey] || {};
    let dayHasData = false;
    for (const o of outletsSubset) {
      const rec = dayMap[o.id];
      if (!rec) continue;
      const t = calcRecordTotals(rec);
      if (!t.hasData) continue;
      dayHasData = true;
      perOutlet[o.id].activeDays++;
      for (const k of MAIN_KPI_KEYS) {
        const tgt = Number(rec.kpis[k]?.target || 0);
        const act = Number(rec.kpis[k]?.actual || 0);
        perOutlet[o.id].rec.kpis[k].target += tgt;
        perOutlet[o.id].rec.kpis[k].actual += act;
        mtdAgg.kpis[k].target += tgt;
        mtdAgg.kpis[k].actual += act;
      }
      const u5 = Number(rec.breakdown?.uni5g3969 || 0);
      const sc = Number(rec.breakdown?.simContract30 || 0);
      const wi = Number(rec.totalWalkIn || 0);
      perOutlet[o.id].rec.breakdown.uni5g3969 += u5;
      perOutlet[o.id].rec.breakdown.simContract30 += sc;
      perOutlet[o.id].rec.totalWalkIn += wi;
      mtdAgg.breakdown.uni5g3969 += u5;
      mtdAgg.breakdown.simContract30 += sc;
      mtdAgg.totalWalkIn += wi;
    }
    if (dayHasData) activeDays++;
  }

  const outletMonthlyStats = outletsSubset.map((outlet) => {
    const item = perOutlet[outlet.id];
    const t = calcRecordTotals(item.rec);
    const gap = Math.max(0, t.totalTarget - t.totalActual);
    const surplus = Math.max(0, t.totalActual - t.totalTarget);
    return {
      outlet,
      actual: t.totalActual,
      target: t.totalTarget,
      ach: t.totalAchievement,
      gap,
      surplus,
      walkIn: item.rec.totalWalkIn,
      conv: t.salesConversion,
      activeDays: item.activeDays,
      hasData: t.hasData,
    };
  });

  return { mtdAgg, activeDays, totalDays: allKeys.length, outletMonthlyStats };
}

function buildOutletMonthEndExecutiveLines(
  dateKey: string,
  liveRecord: OutletDayRecord,
  monthRecordsByDate?: Record<string, OutletDayRecord>
): string[] {
  const monthKey = getMonthKeyFromDate(dateKey);
  const monthLabel = formatMonthLabel(monthKey);
  const nextMonthLabel = getNextMonthLabel(monthKey);
  const daysInMonth = getDaysInMonth(monthKey);
  const rangeLabel = `01/${monthKey.slice(5, 7)} – ${String(daysInMonth).padStart(2, '0')}/${monthKey.slice(5, 7)}/${monthKey.slice(0, 4)}`;

  const { mtdRecord, activeDays, totalDays } = aggregateOutletMonthRecords(
    dateKey,
    liveRecord,
    monthRecordsByDate
  );
  const mtdTotals = calcRecordTotals(mtdRecord);
  const mtdEmoji = getAchievementBadgeStyle(mtdTotals.totalAchievement).emoji;
  const { achieved, near, missed, biggestGaps } = buildKpiAchievementLists(mtdRecord);
  const monthlyGap = Math.max(0, mtdTotals.totalTarget - mtdTotals.totalActual);
  const monthlySurplus = Math.max(0, mtdTotals.totalActual - mtdTotals.totalTarget);

  const lines: string[] = [
    ``,
    `━━━ *🧠 EXECUTIVE SUMMARY — ${monthLabel.toUpperCase()} CONCLUSION* ━━━`,
    `📅 *Full Month (${rangeLabel} | ${activeDays}/${totalDays} Active Days):*`,
    `• ${mtdEmoji} *Total Sales:* ${mtdTotals.totalActual} / ${mtdTotals.totalTarget} (*${mtdTotals.totalAchievement}%*) ${
      monthlyGap > 0 ? `| Gap: -${monthlyGap} units` : `| Surplus: +${monthlySurplus} units`
    }`,
    `• 🚶 *Total Walk-In:* ${mtdRecord.totalWalkIn} | 🎯 *Avg Conversion:* ${mtdTotals.salesConversion}%`,
  ];

  if (mtdRecord.breakdown.uni5g3969 > 0) {
    lines.push(
      `• 📱 *SIM Contract Attach:* ${mtdRecord.breakdown.simContract30}/${mtdRecord.breakdown.uni5g3969} (${mtdTotals.simContractPct}% — ${
        mtdTotals.simContractPct >= 30 ? 'Above 30% benchmark ✅' : 'Below 30% benchmark ⚠️'
      })`
    );
  }

  // 1. Achieved
  lines.push(``, `✅ *Achieved (≥100% ${monthLabel} Target):*`);
  if (achieved.length > 0) {
    const achievedStr = achieved
      .map((k) => `${k.label} (${k.pct}%, ${k.actual}/${k.target})`)
      .join(', ');
    lines.push(`• KPIs (${achieved.length}/11): ${achievedStr}`);
  } else {
    lines.push(`• No KPI elements reached 100% monthly target in ${monthLabel}.`);
  }

  // 2. Gap
  lines.push(``, `⚠️ *Gaps / Below Target (${monthLabel}):*`);
  if (monthlyGap > 0) {
    lines.push(`• Overall Monthly Shortfall: -${monthlyGap} units (${mtdTotals.totalAchievement}% vs 100% target).`);
  } else {
    lines.push(`• Overall Monthly Target Achieved (+${monthlySurplus} units above target).`);
  }
  if (near.length > 0) {
    const nearStr = near
      .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
      .join(', ');
    lines.push(`• Near Target (80–99%): ${nearStr}`);
  }
  if (missed.length > 0) {
    const missStr = missed
      .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
      .join(', ');
    lines.push(`• Below 80% (${missed.length}): ${missStr}`);
  } else {
    lines.push(`• Zero KPIs below 80% for ${monthLabel} — strong full-month consistency!`);
  }

  // 3. Moving Forward
  lines.push(``, `🚀 *Moving Forward (${nextMonthLabel}):*`);
  if (monthlyGap > 0) {
    const focusKpis = biggestGaps
      .slice(0, 3)
      .map((k) => `${k.label} (-${k.gap})`)
      .join(', ');
    lines.push(
      `• Close the ${monthlyGap}-unit ${monthLabel} gap in ${nextMonthLabel} by prioritizing ${focusKpis || 'lagging KPIs'} from Week 1.`
    );
  } else {
    lines.push(
      `• ${monthLabel} target achieved (${mtdTotals.totalAchievement}%) — carry momentum into ${nextMonthLabel} and defend top-performing KPIs.`
    );
  }
  if (mtdTotals.salesConversion < 45 && mtdRecord.totalWalkIn > 0) {
    lines.push(
      `• Lift monthly conversion from ${mtdTotals.salesConversion}% toward ≥50% via structured walk-in needs discovery & bundle pitching.`
    );
  }
  if (mtdTotals.simContractPct < 30 && mtdRecord.breakdown.uni5g3969 > 0) {
    lines.push(
      `• Push SIM Contract attach from ${mtdTotals.simContractPct}% to ≥30% on every UNI5G 39 & 69 activation in ${nextMonthLabel}.`
    );
  }
  lines.push(
    `• Lock in Day-1 targets and track weekly pacing in ${nextMonthLabel} to stay ahead of run-rate.`
  );

  return lines;
}

function buildRegionalMonthEndExecutiveLines(
  dateKey: string,
  liveRecordsByOutlet: Record<string, OutletDayRecord>,
  outletsSubset = OUTLETS,
  monthRecordsByDate?: Record<string, Record<string, OutletDayRecord>>
): string[] {
  const monthKey = getMonthKeyFromDate(dateKey);
  const monthLabel = formatMonthLabel(monthKey);
  const nextMonthLabel = getNextMonthLabel(monthKey);
  const daysInMonth = getDaysInMonth(monthKey);
  const rangeLabel = `01/${monthKey.slice(5, 7)} – ${String(daysInMonth).padStart(2, '0')}/${monthKey.slice(5, 7)}/${monthKey.slice(0, 4)}`;

  const { mtdAgg, activeDays, totalDays, outletMonthlyStats } = aggregateRegionalMonthRecords(
    dateKey,
    liveRecordsByOutlet,
    outletsSubset,
    monthRecordsByDate
  );
  const mtdTotals = calcRecordTotals(mtdAgg);
  const mtdEmoji = getAchievementBadgeStyle(mtdTotals.totalAchievement).emoji;
  const { achieved: achievedKpis, near: nearKpis, missed: missedKpis, biggestGaps } =
    buildKpiAchievementLists(mtdAgg);
  const regionalGap = Math.max(0, mtdTotals.totalTarget - mtdTotals.totalActual);
  const regionalSurplus = Math.max(0, mtdTotals.totalActual - mtdTotals.totalTarget);

  const achievedOutlets = outletMonthlyStats
    .filter((s) => s.target > 0 && s.ach >= 100)
    .sort((a, b) => b.ach - a.ach);
  const nearOutlets = outletMonthlyStats
    .filter((s) => s.target > 0 && s.ach >= 80 && s.ach < 100)
    .sort((a, b) => b.ach - a.ach);
  const missedOutlets = outletMonthlyStats
    .filter((s) => s.target > 0 && s.ach < 80)
    .sort((a, b) => a.ach - b.ach);

  const lines: string[] = [
    ``,
    `━━━ *🧠 EXECUTIVE SUMMARY — ${monthLabel.toUpperCase()} CONCLUSION* ━━━`,
    `📅 *Full Month (${rangeLabel} | ${activeDays}/${totalDays} Active Days):*`,
    `• ${mtdEmoji} *Total Sales:* ${mtdTotals.totalActual} / ${mtdTotals.totalTarget} (*${mtdTotals.totalAchievement}%*) ${
      regionalGap > 0 ? `| Gap: -${regionalGap} units` : `| Surplus: +${regionalSurplus} units`
    }`,
    `• 🚶 *Total Walk-In:* ${mtdAgg.totalWalkIn} | 🎯 *Avg Conversion:* ${mtdTotals.salesConversion}%`,
  ];

  if (mtdAgg.breakdown.uni5g3969 > 0) {
    lines.push(
      `• 📱 *SIM Contract Attach:* ${mtdAgg.breakdown.simContract30}/${mtdAgg.breakdown.uni5g3969} (${mtdTotals.simContractPct}% — ${
        mtdTotals.simContractPct >= 30 ? 'Above 30% benchmark ✅' : 'Below 30% benchmark ⚠️'
      })`
    );
  }

  // 1. Achieved
  lines.push(``, `✅ *Achieved (≥100% ${monthLabel} Target):*`);
  if (achievedOutlets.length > 0) {
    lines.push(
      `• Outlets (${achievedOutlets.length}/${outletsSubset.length}): ${achievedOutlets
        .map((s) => `${s.outlet.shortName} (${s.ach}%, ${s.actual}/${s.target})`)
        .join(', ')}`
    );
  } else {
    lines.push(`• Outlets (0/${outletsSubset.length}): No outlet reached 100% monthly target in ${monthLabel}.`);
  }
  if (achievedKpis.length > 0) {
    lines.push(
      `• KPIs (${achievedKpis.length}/11): ${achievedKpis
        .map((k) => `${k.label} (${k.pct}%)`)
        .join(', ')}`
    );
  } else {
    lines.push(`• KPIs (0/11): No KPI element reached 100% monthly target.`);
  }

  // 2. Gap
  lines.push(``, `⚠️ *Gaps / Below Target (${monthLabel}):*`);
  if (regionalGap > 0) {
    lines.push(
      `• Regional Monthly Shortfall: -${regionalGap} units (${mtdTotals.totalAchievement}% vs 100% target).`
    );
  } else {
    lines.push(
      `• Regional Monthly Target Achieved (+${regionalSurplus} units above target).`
    );
  }
  if (nearOutlets.length > 0) {
    lines.push(
      `• Near Target Outlets (80–99%): ${nearOutlets
        .map((s) => `${s.outlet.shortName} (${s.ach}%, -${s.gap})`)
        .join(', ')}`
    );
  }
  if (missedOutlets.length > 0) {
    lines.push(
      `• Below 80% Outlets (${missedOutlets.length}/${outletsSubset.length}): ${missedOutlets
        .map((s) => `${s.outlet.shortName} (${s.ach}%, -${s.gap})`)
        .join(', ')}`
    );
  } else {
    lines.push(`• Zero outlets below 80% monthly target.`);
  }
  if (missedKpis.length > 0) {
    lines.push(
      `• Lagging KPIs (<80%): ${missedKpis
        .slice(0, 5)
        .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
        .join(', ')}`
    );
  } else if (nearKpis.length > 0) {
    lines.push(
      `• Near-Target KPIs (80–99%): ${nearKpis
        .slice(0, 4)
        .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
        .join(', ')}`
    );
  }

  // 3. Moving Forward
  const lowConvOutlets = outletMonthlyStats
    .filter((s) => s.walkIn > 0 && s.conv < 45)
    .sort((a, b) => a.conv - b.conv);
  const topConvOutlet = [...outletMonthlyStats]
    .filter((s) => s.walkIn > 0)
    .sort((a, b) => b.conv - a.conv)[0];

  lines.push(``, `🚀 *Moving Forward (${nextMonthLabel} Action Plan):*`);
  if ((missedOutlets.length > 0 || nearOutlets.length > 0) && regionalGap > 0) {
    const focusList = (missedOutlets.length > 0 ? missedOutlets : nearOutlets)
      .slice(0, 3)
      .map((s) => `${s.outlet.shortName} (${s.ach}%, -${s.gap})`)
      .join(', ');
    lines.push(
      `• Launch Week-1 coaching & recovery plan for ${focusList} to close the ${regionalGap}-unit monthly shortfall in ${nextMonthLabel}.`
    );
  } else if (regionalGap === 0) {
    lines.push(
      `• ${monthLabel} regional target achieved (${mtdTotals.totalAchievement}%) — sustain run-rate and raise conversion benchmarks in ${nextMonthLabel}.`
    );
  }
  if (biggestGaps.length > 0) {
    const topLagging = biggestGaps
      .slice(0, 3)
      .map((k) => `${k.label} (-${k.gap})`)
      .join(', ');
    lines.push(
      `• Prioritize high-gap KPIs (${topLagging}) through walk-in cross-sell, device bundling & SME outreach.`
    );
  }
  if (lowConvOutlets.length > 0 && topConvOutlet) {
    const lowConvNames = lowConvOutlets
      .slice(0, 3)
      .map((s) => `${s.outlet.shortName} (${s.conv}%)`)
      .join(', ');
    lines.push(
      `• Replicate ${topConvOutlet.outlet.shortName} (${topConvOutlet.conv}% conv) closing playbook at lower-conversion stores: ${lowConvNames}.`
    );
  }
  if (mtdTotals.simContractPct < 30 && mtdAgg.breakdown.uni5g3969 > 0) {
    lines.push(
      `• Enforce ≥30% SIM Contract attach (currently ${mtdTotals.simContractPct}%) across all outlets entering ${nextMonthLabel}.`
    );
  }

  return lines;
}

export function generateOutletWhatsAppReport(
  outletName: string,
  record: OutletDayRecord,
  yesterdayDateKey?: string,
  yesterdayRecord?: OutletDayRecord,
  monthRecordsByDate?: Record<string, OutletDayRecord>
): string {
  const totals = calcRecordTotals(record);
  const displayDate = formatDisplayDate(record.dateKey);
  const totalStyle = getAchievementBadgeStyle(totals.totalAchievement);
  const statusTag =
    record.eodStatus === 'declared'
      ? `✅ EOD DECLARED (${formatTimestampReadable(record.eodDeclaredAt)})`
      : '⏳ IN PROGRESS';

  const rowLine = (label: string, actual: number, target: number) => {
    const pct = calcAchievement(actual, target);
    const emoji = getAchievementBadgeStyle(pct).emoji;
    return `${emoji} ${label}: ${actual}/${target} (${pct}%)`;
  };

  let insightLines: string[];

  if (isLastDayOfMonth(record.dateKey)) {
    insightLines = buildOutletMonthEndExecutiveLines(record.dateKey, record, monthRecordsByDate);
  } else {
    const { achieved, missed, biggestGaps } = buildKpiAchievementLists(record);
    const yestTotals = yesterdayRecord ? calcRecordTotals(yesterdayRecord) : null;
    const yestShort = yesterdayDateKey ? formatDisplayDate(yesterdayDateKey).slice(0, 5) : 'Yest';

    insightLines = [``, `━━━ *🧠 EXECUTIVE SUMMARY & INSIGHTS* ━━━`];

    // 1. Yesterday vs Today
    if (yesterdayRecord && yestTotals && yestTotals.hasData) {
      const salesDiff = totals.totalActual - yestTotals.totalActual;
      const achDiff = totals.totalAchievement - yestTotals.totalAchievement;
      const wiDiff = record.totalWalkIn - yesterdayRecord.totalWalkIn;
      const convDiff = totals.salesConversion - yestTotals.salesConversion;
      insightLines.push(
        `📊 *Vs Yesterday (${yestShort}):*`,
        `• Sales: ${formatSignedDelta(salesDiff)} (${yestTotals.totalActual} → ${totals.totalActual} | Ach: ${yestTotals.totalAchievement}% → ${totals.totalAchievement}%, ${formatSignedDelta(achDiff, '%')})`,
        `• Walk-In: ${formatSignedDelta(wiDiff)} (${yesterdayRecord.totalWalkIn} → ${record.totalWalkIn}) | Conv: ${formatSignedDelta(convDiff, '%')} (${yestTotals.salesConversion}% → ${totals.salesConversion}%)`
      );
    } else {
      insightLines.push(
        `📊 *Vs Yesterday (${yestShort}):*`,
        `• No comparison data recorded on ${yestShort}.`
      );
    }

    // 2. What's Achieved
    insightLines.push(``, `✅ *Achieved (≥100% Target):*`);
    if (achieved.length > 0) {
      const topStr = achieved
        .slice(0, 5)
        .map((k) => `${k.label} (${k.pct}%)`)
        .join(', ');
      insightLines.push(`• KPIs (${achieved.length}/11): ${topStr}`);
    } else {
      insightLines.push(`• No KPI elements reached 100% target yet.`);
    }
    if (record.breakdown.uni5g3969 > 0) {
      insightLines.push(
        `• SIM Contract Attach: ${totals.simContractPct}% (${totals.simContractPct >= 30 ? 'Above 30% benchmark ✅' : 'Below 30% benchmark ⚠️'})`
      );
    }

    // 3. What Didn't Achieve / Gaps
    insightLines.push(``, `⚠️ *Gaps / Below Target (<80%):*`);
    if (missed.length > 0) {
      const missStr = missed
        .slice(0, 5)
        .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
        .join(', ');
      insightLines.push(`• Lagging KPIs (${missed.length}): ${missStr}`);
    } else {
      insightLines.push(`• Zero KPIs below 80% — strong across-the-board execution!`);
    }

    // 4. Moving Forward
    const totalGap = Math.max(0, totals.totalTarget - totals.totalActual);
    insightLines.push(``, `🚀 *Moving Forward:*`);
    if (totalGap > 0) {
      const focusKpis = biggestGaps
        .slice(0, 2)
        .map((k) => `${k.label} (-${k.gap})`)
        .join(' & ');
      insightLines.push(
        `• Close the ${totalGap}-unit gap to 100% by prioritizing ${focusKpis || 'lagging KPIs'} tomorrow.`
      );
    } else {
      insightLines.push(
        `• Daily target achieved (${totals.totalAchievement}%) — sustain momentum and protect SIM Contract attach rate.`
      );
    }
    if (totals.salesConversion < 45 && record.totalWalkIn > 0) {
      insightLines.push(
        `• Lift conversion from ${totals.salesConversion}% toward ≥50% via structured walk-in needs discovery & bundle pitching.`
      );
    } else if (totals.simContractPct < 30 && record.breakdown.uni5g3969 > 0) {
      insightLines.push(
        `• Drive SIM Contract attach from ${totals.simContractPct}% to ≥30% on every UNI5G 39 & 69 activation.`
      );
    }
  }

  return [
    `📊 *URSELPJ DAILY SALES & KPI REPORT*`,
    `🏢 *Outlet:* ${outletName}`,
    `📅 *Date:* ${displayDate}`,
    `📌 *Status:* ${statusTag}`,
    ``,
    `━━━ *CONSUMER* ━━━`,
    rowLine('UF Consumer', record.kpis.ufConsumer.actual, record.kpis.ufConsumer.target),
    `  _Content:_`,
    `  ${rowLine('UF TV Pack (NI+Inbased)', record.kpis.ufTvPack.actual, record.kpis.ufTvPack.target)}`,
    `  ${rowLine('UF OTT (NI+Inbased)', record.kpis.ufOtt.actual, record.kpis.ufOtt.target)}`,
    rowLine('UM Consumer', record.kpis.umConsumer.actual, record.kpis.umConsumer.target),
    `  ↳ UNI5G 39 & 69: ${record.breakdown.uni5g3969} | SIM Contract (30%): ${record.breakdown.simContract30} (${totals.simContractPct}%)`,
    `  _Mobile Device:_`,
    `  ${rowLine('EzOwn', record.kpis.ezOwn.actual, record.kpis.ezOwn.target)}`,
    `  ${rowLine('Device Bundle', record.kpis.deviceBundle.actual, record.kpis.deviceBundle.target)}`,
    ``,
    `━━━ *SME* ━━━`,
    rowLine('UF SME', record.kpis.ufSme.actual, record.kpis.ufSme.target),
    rowLine('Business Solution', record.kpis.businessSolution.actual, record.kpis.businessSolution.target),
    rowLine('UM SME (SS+LS)', record.kpis.umSme.actual, record.kpis.umSme.target),
    ``,
    `━━━ *SMART DEVICES / SMART HOME* ━━━`,
    rowLine('Smart Home', record.kpis.smartHome.actual, record.kpis.smartHome.target),
    rowLine('Smart Devices', record.kpis.smartDevices.actual, record.kpis.smartDevices.target),
    ``,
    `━━━━━━━━━━━━━━━━━━`,
    `${totalStyle.emoji} *TOTAL SALES:* ${totals.totalActual} / ${totals.totalTarget} (*${totals.totalAchievement}%*)`,
    `🚶 *TOTAL WALK IN:* ${record.totalWalkIn}`,
    `🎯 *SALES CONVERSION:* ${totals.salesConversion}%`,
    ...insightLines,
  ].join('\n');
}

export function generateRegionalWhatsAppReport(
  dateKey: string,
  recordsByOutlet: Record<string, OutletDayRecord>,
  outletsSubset = OUTLETS,
  titleOverride?: string,
  yesterdayDateKey?: string,
  yesterdayRecordsByOutlet?: Record<string, OutletDayRecord>,
  monthRecordsByDate?: Record<string, Record<string, OutletDayRecord>>
): string {
  const agg = aggregateRegionalRecords(dateKey, recordsByOutlet, outletsSubset);
  const aggTotals = calcRecordTotals(agg);
  const displayDate = formatDisplayDate(dateKey);
  const title = titleOverride || `URSELPJ REGIONAL MASTER KPI REPORT (${outletsSubset.length} OUTLETS)`;

  let declaredCount = 0;
  const outletStats = outletsSubset.map((outlet) => {
    const rec = recordsByOutlet[outlet.id];
    const t = rec ? calcRecordTotals(rec) : null;
    const yRec = yesterdayRecordsByOutlet?.[outlet.id];
    const yt = yRec ? calcRecordTotals(yRec) : null;
    const isDeclared = rec?.eodStatus === 'declared';
    if (isDeclared) declaredCount++;
    return {
      outlet,
      isDeclared,
      actual: t?.totalActual ?? 0,
      target: t?.totalTarget ?? 0,
      ach: t?.totalAchievement ?? 0,
      walkIn: rec?.totalWalkIn ?? 0,
      conv: t?.salesConversion ?? 0,
      hasData: Boolean(t?.hasData),
      salesDiff: (t?.totalActual ?? 0) - (yt?.totalActual ?? 0),
    };
  });

  const outletLines = outletStats.map((s) => {
    const statusIcon = s.isDeclared ? '🟢' : s.hasData ? '🟡' : '⚪';
    return `${statusIcon} ${s.outlet.shortName}: ${s.actual}/${s.target} (${s.ach}%) | Conv: ${s.conv}%`;
  });

  const totalEmoji = getAchievementBadgeStyle(aggTotals.totalAchievement).emoji;

  // Build Executive Keypoint Insights (Full-Month Conclusion on Month-End, Daily otherwise)
  let insightLines: string[];

  if (isLastDayOfMonth(dateKey)) {
    insightLines = buildRegionalMonthEndExecutiveLines(
      dateKey,
      recordsByOutlet,
      outletsSubset,
      monthRecordsByDate
    );
  } else {
    insightLines = [``, `━━━ *🧠 EXECUTIVE SUMMARY & INSIGHTS* ━━━`];

    // 1. Yesterday vs Today Comparison
    const yestShort = yesterdayDateKey ? formatDisplayDate(yesterdayDateKey).slice(0, 5) : 'Yest';
    const yestAgg =
      yesterdayDateKey && yesterdayRecordsByOutlet
        ? aggregateRegionalRecords(yesterdayDateKey, yesterdayRecordsByOutlet, outletsSubset)
        : null;
    const yestTotals = yestAgg ? calcRecordTotals(yestAgg) : null;

    if (yestAgg && yestTotals && yestTotals.hasData) {
      const salesDiff = aggTotals.totalActual - yestTotals.totalActual;
      const achDiff = aggTotals.totalAchievement - yestTotals.totalAchievement;
      const wiDiff = agg.totalWalkIn - yestAgg.totalWalkIn;
      const convDiff = aggTotals.salesConversion - yestTotals.salesConversion;

      const byDiffDesc = [...outletStats].sort((a, b) => b.salesDiff - a.salesDiff);
      const topImprover = byDiffDesc[0];
      const biggestDip = byDiffDesc[byDiffDesc.length - 1];

      insightLines.push(
        `📊 *Vs Yesterday (${yestShort}):*`,
        `• Sales: ${formatSignedDelta(salesDiff)} (${yestTotals.totalActual} → ${aggTotals.totalActual} | Ach: ${yestTotals.totalAchievement}% → ${aggTotals.totalAchievement}%, ${formatSignedDelta(achDiff, '%')})`,
        `• Walk-In: ${formatSignedDelta(wiDiff)} (${yestAgg.totalWalkIn} → ${agg.totalWalkIn}) | Conv: ${formatSignedDelta(convDiff, '%')} (${yestTotals.salesConversion}% → ${aggTotals.salesConversion}%)`
      );
      if (topImprover && biggestDip && outletsSubset.length > 1) {
        insightLines.push(
          `• Momentum: Top Gain ${topImprover.outlet.shortName} (${formatSignedDelta(topImprover.salesDiff)}) | Biggest Dip ${biggestDip.outlet.shortName} (${formatSignedDelta(biggestDip.salesDiff)})`
        );
      }
    } else {
      insightLines.push(
        `📊 *Vs Yesterday (${yestShort}):*`,
        `• No comparison data recorded on ${yestShort}.`
      );
    }

    // 2. What's Achieved (Outlets & KPIs)
    const achievedOutlets = outletStats
      .filter((s) => s.target > 0 && s.ach >= 100)
      .sort((a, b) => b.ach - a.ach);
    const nearOutlets = outletStats
      .filter((s) => s.target > 0 && s.ach >= 80 && s.ach < 100)
      .sort((a, b) => b.ach - a.ach);
    const missedOutlets = outletStats
      .filter((s) => s.target > 0 && s.ach < 80)
      .sort((a, b) => a.ach - b.ach);

    const { achieved: achievedKpis, missed: missedKpis, biggestGaps } = buildKpiAchievementLists(agg);

    insightLines.push(``, `✅ *Achieved (≥100% Target):*`);
    if (achievedOutlets.length > 0) {
      insightLines.push(
        `• Outlets (${achievedOutlets.length}/${outletsSubset.length}): ${achievedOutlets
          .map((s) => `${s.outlet.shortName} (${s.ach}%)`)
          .join(', ')}`
      );
    } else {
      insightLines.push(`• Outlets (0/${outletsSubset.length}): No outlet reached 100% target yet.`);
    }
    if (achievedKpis.length > 0) {
      insightLines.push(
        `• Top KPIs (${achievedKpis.length}/11): ${achievedKpis
          .slice(0, 4)
          .map((k) => `${k.label} (${k.pct}%)`)
          .join(', ')}`
      );
    }
    if (agg.breakdown.uni5g3969 > 0) {
      insightLines.push(
        `• SIM Contract Attach: ${aggTotals.simContractPct}% (${aggTotals.simContractPct >= 30 ? 'Above 30% benchmark ✅' : 'Below 30% benchmark ⚠️'})`
      );
    }

    // 3. What Didn't Achieve / Gaps
    insightLines.push(``, `⚠️ *Gaps / Below Target:*`);
    if (nearOutlets.length > 0) {
      insightLines.push(
        `• Near Target (80–99%): ${nearOutlets
          .map((s) => `${s.outlet.shortName} (${s.ach}%)`)
          .join(', ')}`
      );
    }
    if (missedOutlets.length > 0) {
      insightLines.push(
        `• Below 80% (${missedOutlets.length}/${outletsSubset.length}): ${missedOutlets
          .map((s) => `${s.outlet.shortName} (${s.ach}%)`)
          .join(', ')}`
      );
    } else {
      insightLines.push(`• Zero outlets below 80% target.`);
    }
    if (missedKpis.length > 0) {
      insightLines.push(
        `• Lagging KPIs: ${missedKpis
          .slice(0, 4)
          .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
          .join(', ')}`
      );
    }

    // 4. Moving Forward (Action Plan)
    const regionalGap = Math.max(0, aggTotals.totalTarget - aggTotals.totalActual);
    const lowConvOutlets = outletStats
      .filter((s) => s.walkIn > 0 && s.conv < 45)
      .sort((a, b) => a.conv - b.conv);
    const topConvOutlet = [...outletStats]
      .filter((s) => s.walkIn > 0)
      .sort((a, b) => b.conv - a.conv)[0];

    insightLines.push(``, `🚀 *Moving Forward (Action Plan):*`);
    if (missedOutlets.length > 0 && regionalGap > 0) {
      const focusStores = missedOutlets
        .slice(0, 3)
        .map((s) => `${s.outlet.shortName} (${s.ach}%)`)
        .join(', ');
      insightLines.push(
        `• Priority coaching for ${focusStores} to recover the ${regionalGap}-unit daily shortfall.`
      );
    } else if (regionalGap === 0) {
      insightLines.push(
        `• Regional target achieved (${aggTotals.totalAchievement}%) — lock in momentum for tomorrow's run-rate.`
      );
    }

    if (biggestGaps.length > 0) {
      const topLagging = biggestGaps
        .slice(0, 2)
        .map((k) => `${k.label} (-${k.gap})`)
        .join(' & ');
      insightLines.push(
        `• Push high-gap KPIs (${topLagging}) via walk-in cross-sell & SME outreach.`
      );
    }

    if (lowConvOutlets.length > 0 && topConvOutlet) {
      const lowConvNames = lowConvOutlets
        .slice(0, 3)
        .map((s) => `${s.outlet.shortName} (${s.conv}%)`)
        .join(', ');
      insightLines.push(
        `• Replicate ${topConvOutlet.outlet.shortName} (${topConvOutlet.conv}% conv) closing pitch at lower-conversion stores: ${lowConvNames}.`
      );
    }
  }

  return [
    `🏆 *${title}*`,
    `📅 *Date:* ${displayDate}`,
    `📋 *EOD Declared:* ${declaredCount} / ${outletsSubset.length} Outlets`,
    ``,
    `━━━ *REGIONAL SUMMARY* ━━━`,
    `${totalEmoji} *Total Sales:* ${aggTotals.totalActual} / ${aggTotals.totalTarget} (*${aggTotals.totalAchievement}%*)`,
    `🚶 *Total Walk In:* ${agg.totalWalkIn}`,
    `🎯 *Sales Conversion:* ${aggTotals.salesConversion}%`,
    `📱 *UNI5G 39&69 / SIM Contract:* ${agg.breakdown.uni5g3969} / ${agg.breakdown.simContract30} (${aggTotals.simContractPct}%)`,
    ``,
    `━━━ *OUTLET BREAKDOWN* ━━━`,
    ...outletLines,
    ...insightLines,
  ].join('\n');
}

export function exportAllOutletsCsv(
  dateKey: string,
  recordsByOutlet: Record<string, OutletDayRecord>
): void {
  const displayDate = formatDisplayDate(dateKey);
  const headers = [
    'Date',
    'Outlet Name',
    'EOD Status',
    ...KPI_DEFINITIONS.flatMap((d) => [`${d.label} Target`, `${d.label} Actual`, `${d.label} Ach %`]),
    'UNI5G 39 & 69 (Breakdown)',
    'SIM Contract 30% (Breakdown)',
    'SIM Contract %',
    'Total Sales Target',
    'Total Sales Actual',
    'Total Sales Ach %',
    'Total Walk In',
    'Sales Conversion %',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const buildRow = (outletLabel: string, statusLabel: string, rec: OutletDayRecord) => {
    const t = calcRecordTotals(rec);
    return [
      displayDate,
      outletLabel,
      statusLabel,
      ...MAIN_KPI_KEYS.flatMap((key) => {
        const k = rec.kpis[key];
        return [k.target, k.actual, `${calcAchievement(k.actual, k.target)}%`];
      }),
      rec.breakdown.uni5g3969,
      rec.breakdown.simContract30,
      `${t.simContractPct}%`,
      t.totalTarget,
      t.totalActual,
      `${t.totalAchievement}%`,
      rec.totalWalkIn,
      `${t.salesConversion}%`,
    ].map(escapeCsv);
  };

  const rows: string[] = [headers.map(escapeCsv).join(',')];
  const exportedOutlets: typeof OUTLETS = [];

  for (const outlet of OUTLETS) {
    const rec = recordsByOutlet[outlet.id];
    if (!rec) continue;
    const t = calcRecordTotals(rec);
    const status =
      rec.eodStatus === 'declared' ? 'DECLARED' : t.hasData ? 'IN PROGRESS' : 'NO DATA';
    rows.push(buildRow(outlet.name, status, rec).join(','));
    exportedOutlets.push(outlet);
  }

  if (exportedOutlets.length > 1) {
    const regionalAgg = aggregateRegionalRecords(dateKey, recordsByOutlet, exportedOutlets);
    const totalLabel =
      exportedOutlets.length === 7
        ? 'UR SELANGOR TOTAL (7 OUTLETS)'
        : exportedOutlets.length === 2
          ? 'UR PETALING JAYA TOTAL (2 OUTLETS)'
          : `URSELPJ REGIONAL TOTAL (${exportedOutlets.length} OUTLETS)`;
    rows.push(buildRow(totalLabel, 'CONSOLIDATED', regionalAgg).join(','));
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download =
    exportedOutlets.length === 1
      ? `URSELPJ_${exportedOutlets[0].id}_${dateKey}.csv`
      : exportedOutlets.length === 7
        ? `UR_SELANGOR_Daily_KPI_7Outlets_${dateKey}.csv`
        : exportedOutlets.length === 2
          ? `UR_PETALING_JAYA_Daily_KPI_2Outlets_${dateKey}.csv`
          : `URSELPJ_Daily_KPI_${exportedOutlets.length}Outlets_${dateKey}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface MtdOutletBreakdownItem {
  outletName: string;
  shortName: string;
  totalActual: number;
  totalTarget: number;
  totalAchievement: number;
  totalWalkIn: number;
  salesConversion: number;
  activeDays: number;
}

export function generateMtdWhatsAppReport(params: {
  scopeTitle: string;
  monthLabel: string;
  rangeLabel: string;
  activeDays: number;
  totalRangeDays: number;
  mtdRecord: OutletDayRecord;
  outletBreakdown?: MtdOutletBreakdownItem[];
}): string {
  const { scopeTitle, monthLabel, rangeLabel, activeDays, totalRangeDays, mtdRecord, outletBreakdown } =
    params;
  const totals = calcRecordTotals(mtdRecord);
  const totalEmoji = getAchievementBadgeStyle(totals.totalAchievement).emoji;

  const rowLine = (label: string, actual: number, target: number) => {
    const pct = calcAchievement(actual, target);
    const emoji = getAchievementBadgeStyle(pct).emoji;
    return `${emoji} ${label}: ${actual}/${target} (${pct}%)`;
  };

  const lines = [
    `📅 *URSELPJ MONTHLY MTD KPI REPORT*`,
    `🏢 *Scope:* ${scopeTitle}`,
    `🗓️ *Period:* ${monthLabel} (${rangeLabel})`,
    `📊 *Days with Data:* ${activeDays} / ${totalRangeDays} days`,
    ``,
    `━━━ *CONSUMER (MTD)* ━━━`,
    rowLine('UF Consumer', mtdRecord.kpis.ufConsumer.actual, mtdRecord.kpis.ufConsumer.target),
    `  ${rowLine('UF TV Pack (NI+Inbased)', mtdRecord.kpis.ufTvPack.actual, mtdRecord.kpis.ufTvPack.target)}`,
    `  ${rowLine('UF OTT (NI+Inbased)', mtdRecord.kpis.ufOtt.actual, mtdRecord.kpis.ufOtt.target)}`,
    rowLine('UM Consumer', mtdRecord.kpis.umConsumer.actual, mtdRecord.kpis.umConsumer.target),
    `  ↳ UNI5G 39&69: ${mtdRecord.breakdown.uni5g3969} | SIM Contract (30%): ${mtdRecord.breakdown.simContract30} (${totals.simContractPct}%)`,
    `  ${rowLine('EzOwn', mtdRecord.kpis.ezOwn.actual, mtdRecord.kpis.ezOwn.target)}`,
    `  ${rowLine('Device Bundle', mtdRecord.kpis.deviceBundle.actual, mtdRecord.kpis.deviceBundle.target)}`,
    ``,
    `━━━ *SME (MTD)* ━━━`,
    rowLine('UF SME', mtdRecord.kpis.ufSme.actual, mtdRecord.kpis.ufSme.target),
    rowLine('Business Solution', mtdRecord.kpis.businessSolution.actual, mtdRecord.kpis.businessSolution.target),
    rowLine('UM SME (SS+LS)', mtdRecord.kpis.umSme.actual, mtdRecord.kpis.umSme.target),
    ``,
    `━━━ *SMART DEVICES / SMART HOME (MTD)* ━━━`,
    rowLine('Smart Home', mtdRecord.kpis.smartHome.actual, mtdRecord.kpis.smartHome.target),
    rowLine('Smart Devices', mtdRecord.kpis.smartDevices.actual, mtdRecord.kpis.smartDevices.target),
    ``,
    `━━━━━━━━━━━━━━━━━━`,
    `${totalEmoji} *MTD TOTAL SALES:* ${totals.totalActual} / ${totals.totalTarget} (*${totals.totalAchievement}%*)`,
    `🚶 *MTD TOTAL WALK IN:* ${mtdRecord.totalWalkIn}`,
    `🎯 *MTD SALES CONVERSION:* ${totals.salesConversion}%`,
  ];

  if (outletBreakdown && outletBreakdown.length > 0) {
    lines.push(``, `━━━ *${outletBreakdown.length}-OUTLET MTD RANKING* ━━━`);
    outletBreakdown.forEach((o, idx) => {
      const e = getAchievementBadgeStyle(o.totalAchievement).emoji;
      lines.push(
        `${idx + 1}. ${e} ${o.shortName}: ${o.totalActual}/${o.totalTarget} (${o.totalAchievement}%) | Conv: ${o.salesConversion}%`
      );
    });
  }

  // Executive Summary (Achieved, Gap, Moving Forward)
  const { achieved, near, missed, biggestGaps } = buildKpiAchievementLists(mtdRecord);
  const monthlyGap = Math.max(0, totals.totalTarget - totals.totalActual);
  const monthlySurplus = Math.max(0, totals.totalActual - totals.totalTarget);
  const nextMonthLabel =
    mtdRecord.dateKey && mtdRecord.dateKey.length >= 7
      ? getNextMonthLabel(mtdRecord.dateKey.slice(0, 7))
      : 'Next Month';

  lines.push(``, `━━━ *🧠 EXECUTIVE SUMMARY — ${monthLabel.toUpperCase()} CONCLUSION* ━━━`);

  // 1. Achieved
  lines.push(`✅ *Achieved (≥100% ${monthLabel} Target):*`);
  if (outletBreakdown && outletBreakdown.length > 0) {
    const achOutlets = outletBreakdown
      .filter((o) => o.totalTarget > 0 && o.totalAchievement >= 100)
      .sort((a, b) => b.totalAchievement - a.totalAchievement);
    if (achOutlets.length > 0) {
      lines.push(
        `• Outlets (${achOutlets.length}/${outletBreakdown.length}): ${achOutlets
          .map((o) => `${o.shortName} (${o.totalAchievement}%, ${o.totalActual}/${o.totalTarget})`)
          .join(', ')}`
      );
    } else {
      lines.push(`• Outlets (0/${outletBreakdown.length}): No outlet reached 100% target.`);
    }
  }
  if (achieved.length > 0) {
    lines.push(
      `• KPIs (${achieved.length}/11): ${achieved
        .map((k) => `${k.label} (${k.pct}%)`)
        .join(', ')}`
    );
  } else {
    lines.push(`• KPIs (0/11): No KPI element reached 100% target.`);
  }

  // 2. Gap
  lines.push(``, `⚠️ *Gaps / Below Target (${monthLabel}):*`);
  if (monthlyGap > 0) {
    lines.push(`• Overall Shortfall: -${monthlyGap} units (${totals.totalAchievement}% vs 100% target).`);
  } else {
    lines.push(`• Target Achieved (+${monthlySurplus} units surplus).`);
  }
  if (outletBreakdown && outletBreakdown.length > 0) {
    const nearOutlets = outletBreakdown.filter(
      (o) => o.totalTarget > 0 && o.totalAchievement >= 80 && o.totalAchievement < 100
    );
    const missedOutlets = outletBreakdown
      .filter((o) => o.totalTarget > 0 && o.totalAchievement < 80)
      .sort((a, b) => a.totalAchievement - b.totalAchievement);
    if (nearOutlets.length > 0) {
      lines.push(
        `• Near Target Outlets (80–99%): ${nearOutlets
          .map((o) => `${o.shortName} (${o.totalAchievement}%, -${Math.max(0, o.totalTarget - o.totalActual)})`)
          .join(', ')}`
      );
    }
    if (missedOutlets.length > 0) {
      lines.push(
        `• Below 80% Outlets (${missedOutlets.length}/${outletBreakdown.length}): ${missedOutlets
          .map((o) => `${o.shortName} (${o.totalAchievement}%, -${Math.max(0, o.totalTarget - o.totalActual)})`)
          .join(', ')}`
      );
    }
  }
  if (missed.length > 0) {
    lines.push(
      `• Lagging KPIs (<80%): ${missed
        .slice(0, 5)
        .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
        .join(', ')}`
    );
  } else if (near.length > 0) {
    lines.push(
      `• Near-Target KPIs (80–99%): ${near
        .slice(0, 4)
        .map((k) => `${k.label} (${k.pct}%, -${k.gap})`)
        .join(', ')}`
    );
  }

  // 3. Moving Forward
  lines.push(``, `🚀 *Moving Forward (${nextMonthLabel}):*`);
  if (monthlyGap > 0) {
    const focusKpis = biggestGaps
      .slice(0, 3)
      .map((k) => `${k.label} (-${k.gap})`)
      .join(', ');
    lines.push(
      `• Close the ${monthlyGap}-unit ${monthLabel} shortfall in ${nextMonthLabel} by focusing on ${focusKpis || 'lagging KPIs'} from Week 1.`
    );
  } else {
    lines.push(
      `• ${monthLabel} target achieved (${totals.totalAchievement}%) — carry momentum into ${nextMonthLabel} and defend top KPIs.`
    );
  }
  if (totals.salesConversion < 45 && mtdRecord.totalWalkIn > 0) {
    lines.push(
      `• Lift conversion from ${totals.salesConversion}% toward ≥50% via structured walk-in discovery & bundle pitching.`
    );
  }
  if (totals.simContractPct < 30 && mtdRecord.breakdown.uni5g3969 > 0) {
    lines.push(
      `• Drive SIM Contract attach from ${totals.simContractPct}% to ≥30% on UNI5G 39 & 69 activations in ${nextMonthLabel}.`
    );
  }

  return lines.join('\n');
}

export function exportMonthlyMtdCsv(params: {
  scopeSlug: string;
  scopeTitle: string;
  monthKey: string;
  dailyRows: Array<{
    dateKey: string;
    record: OutletDayRecord;
    statusLabel: string;
  }>;
  mtdRecord: OutletDayRecord;
  outletBreakdown?: MtdOutletBreakdownItem[];
}): void {
  const { scopeSlug, scopeTitle, monthKey, dailyRows, mtdRecord, outletBreakdown } = params;

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Date',
    'Day',
    'Scope',
    'Status',
    ...KPI_DEFINITIONS.flatMap((d) => [`${d.label} Target`, `${d.label} Actual`, `${d.label} Ach %`]),
    'UNI5G 39 & 69 (Breakdown)',
    'SIM Contract 30% (Breakdown)',
    'SIM Contract %',
    'Total Sales Target',
    'Total Sales Actual',
    'Total Sales Ach %',
    'Total Walk In',
    'Sales Conversion %',
  ];

  const buildRow = (
    dateLabel: string,
    dayLabel: string,
    scope: string,
    status: string,
    rec: OutletDayRecord
  ) => {
    const t = calcRecordTotals(rec);
    return [
      dateLabel,
      dayLabel,
      scope,
      status,
      ...MAIN_KPI_KEYS.flatMap((key) => {
        const k = rec.kpis[key];
        return [k.target, k.actual, `${calcAchievement(k.actual, k.target)}%`];
      }),
      rec.breakdown.uni5g3969,
      rec.breakdown.simContract30,
      `${t.simContractPct}%`,
      t.totalTarget,
      t.totalActual,
      `${t.totalAchievement}%`,
      rec.totalWalkIn,
      `${t.salesConversion}%`,
    ].map(escapeCsv);
  };

  const rows: string[] = [headers.map(escapeCsv).join(',')];

  for (const d of dailyRows) {
    rows.push(
      buildRow(
        formatDisplayDate(d.dateKey),
        formatShortWeekday(d.dateKey),
        scopeTitle,
        d.statusLabel,
        d.record
      ).join(',')
    );
  }

  rows.push(
    buildRow(`MTD TOTAL (${monthKey})`, 'ALL', scopeTitle, 'CONSOLIDATED', mtdRecord).join(',')
  );

  if (outletBreakdown && outletBreakdown.length > 0) {
    rows.push('');
    rows.push(
      [
        'Rank',
        'Outlet Name',
        'Active Days',
        'MTD Target',
        'MTD Actual',
        'MTD Ach %',
        'MTD Walk In',
        'MTD Conversion %',
      ]
        .map(escapeCsv)
        .join(',')
    );
    outletBreakdown.forEach((o, idx) => {
      rows.push(
        [
          idx + 1,
          o.outletName,
          o.activeDays,
          o.totalTarget,
          o.totalActual,
          `${o.totalAchievement}%`,
          o.totalWalkIn,
          `${o.salesConversion}%`,
        ]
          .map(escapeCsv)
          .join(',')
      );
    });
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `URSELPJ_MTD_${scopeSlug}_${monthKey}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
