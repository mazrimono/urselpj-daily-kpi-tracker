import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  ComposedChart,
  Line,
  PieChart,
  Pie,
} from 'recharts';
import { BarChart3, TrendingUp, PieChart as PieIcon, LayoutGrid } from 'lucide-react';
import {
  KPI_DEFINITIONS,
  aggregateRegionalRecords,
  calcAchievement,
  calcRecordTotals,
  getOutletsByZone,
  getZoneMeta,
  type RegionalZone,
  type OutletDayRecord,
} from '../types/kpi';
import { formatDisplayDate } from '../lib/dateUtils';

interface RegionalChartsPanelProps {
  zone: RegionalZone;
  dateKey: string;
  yesterdayDateKey: string;
  recordsByOutlet: Record<string, OutletDayRecord>;
  yesterdayRecordsByOutlet: Record<string, OutletDayRecord>;
  onJumpToOutlet: (outletId: string) => void;
}

type ChartView = 'outlets' | 'kpis' | 'conversion' | 'all';

const SHORT_KPI_LABELS: Record<string, string> = {
  ufConsumer: 'UF Cons',
  ufTvPack: 'TV Pack',
  ufOtt: 'UF OTT',
  umConsumer: 'UM Cons',
  ezOwn: 'EzOwn',
  deviceBundle: 'Dev Bdl',
  ufSme: 'UF SME',
  businessSolution: 'Biz Sol',
  umSme: 'UM SME',
  smartHome: 'Sm Home',
  smartDevices: 'Sm Dev',
};

const CATEGORY_COLORS = ['#0052CC', '#FF6B00', '#10B981'];

function getBarColorByAchievement(ach: number): string {
  if (ach >= 100) return '#10B981'; // Emerald Green
  if (ach >= 80) return '#F59E0B'; // Amber
  return '#EF4444'; // Coral Red
}

export const RegionalChartsPanel: React.FC<RegionalChartsPanelProps> = ({
  zone,
  dateKey,
  yesterdayDateKey,
  recordsByOutlet,
  yesterdayRecordsByOutlet,
  onJumpToOutlet,
}) => {
  const [chartView, setChartView] = useState<ChartView>('outlets');

  const zoneOutlets = useMemo(() => getOutletsByZone(zone), [zone]);
  const zoneMeta = getZoneMeta(zone);

  const todayAgg = useMemo(
    () => aggregateRegionalRecords(dateKey, recordsByOutlet, zoneOutlets),
    [dateKey, recordsByOutlet, zoneOutlets]
  );
  const yestAgg = useMemo(
    () => aggregateRegionalRecords(yesterdayDateKey, yesterdayRecordsByOutlet, zoneOutlets),
    [yesterdayDateKey, yesterdayRecordsByOutlet, zoneOutlets]
  );

  // 1. Per-outlet dataset (Target vs Actual, Ach %, Walk-In, Conversion %)
  const outletChartData = useMemo(() => {
    return zoneOutlets.map((outlet) => {
      const rec = recordsByOutlet[outlet.id];
      const t = rec ? calcRecordTotals(rec) : null;
      const yRec = yesterdayRecordsByOutlet[outlet.id];
      const yt = yRec ? calcRecordTotals(yRec) : null;
      const actual = t?.totalActual ?? 0;
      const target = t?.totalTarget ?? 0;
      const ach = t?.totalAchievement ?? 0;
      const walkIn = rec?.totalWalkIn ?? 0;
      const conversion = t?.salesConversion ?? 0;
      return {
        outletId: outlet.id,
        name: outlet.shortName,
        fullName: outlet.name,
        Target: target,
        Actual: actual,
        Yesterday: yt?.totalActual ?? 0,
        ach,
        WalkIn: walkIn,
        Conversion: conversion,
      };
    });
  }, [zoneOutlets, recordsByOutlet, yesterdayRecordsByOutlet]);

  // 2. KPI-by-KPI dataset (Yesterday vs Today Actual vs Today Target)
  const kpiChartData = useMemo(() => {
    return KPI_DEFINITIONS.map((def) => {
      const t = todayAgg.kpis[def.key];
      const y = yestAgg.kpis[def.key];
      return {
        key: def.key,
        name: SHORT_KPI_LABELS[def.key] || def.label,
        fullName: def.label,
        Yesterday: y.actual,
        Today: t.actual,
        Target: t.target,
        ach: calcAchievement(t.actual, t.target),
        diff: t.actual - y.actual,
      };
    });
  }, [todayAgg, yestAgg]);

  // 3. Category Sales Mix Donut (Consumer vs SME vs Smart Devices)
  const categoryMixData = useMemo(() => {
    const consumer =
      todayAgg.kpis.ufConsumer.actual +
      todayAgg.kpis.ufTvPack.actual +
      todayAgg.kpis.ufOtt.actual +
      todayAgg.kpis.umConsumer.actual +
      todayAgg.kpis.ezOwn.actual +
      todayAgg.kpis.deviceBundle.actual;
    const sme =
      todayAgg.kpis.ufSme.actual +
      todayAgg.kpis.businessSolution.actual +
      todayAgg.kpis.umSme.actual;
    const smart = todayAgg.kpis.smartHome.actual + todayAgg.kpis.smartDevices.actual;
    const total = consumer + sme + smart;

    return [
      {
        name: 'Consumer',
        value: consumer,
        pct: total > 0 ? Math.round((consumer / total) * 100) : 0,
      },
      {
        name: 'SME',
        value: sme,
        pct: total > 0 ? Math.round((sme / total) * 100) : 0,
      },
      {
        name: 'Smart Home & Dev',
        value: smart,
        pct: total > 0 ? Math.round((smart / total) * 100) : 0,
      },
    ];
  }, [todayAgg]);

  const totalCategorySales = categoryMixData.reduce((acc, item) => acc + item.value, 0);
  const todayShort = formatDisplayDate(dateKey).slice(0, 5);
  const yestShort = formatDisplayDate(yesterdayDateKey).slice(0, 5);

  const showOutlets = chartView === 'outlets' || chartView === 'all';
  const showKpis = chartView === 'kpis' || chartView === 'all';
  const showConversion = chartView === 'conversion' || chartView === 'all';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Header Bar */}
      <div className="px-4 py-3.5 bg-[#0B1F3A] text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0052CC] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              Interactive Visual Analytics
            </h3>
            <p className="text-[11px] text-blue-200">
              {zoneMeta.label} • Hover bars for details or click any store bar to inspect
            </p>
          </div>
        </div>

        {/* Chart Mode Switcher */}
        <div className="inline-flex flex-wrap items-center bg-white/10 rounded-xl p-1 border border-white/15 gap-1 self-start md:self-auto">
          {(
            [
              { id: 'outlets', label: 'Outlet Sales', Icon: BarChart3 },
              { id: 'kpis', label: 'KPI vs Yest', Icon: TrendingUp },
              { id: 'conversion', label: 'Conv & Mix', Icon: PieIcon },
              { id: 'all', label: 'All Charts', Icon: LayoutGrid },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              id={`btn-chart-${id}`}
              onClick={() => setChartView(id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                chartView === id
                  ? 'bg-[#FF6B00] text-white shadow-xs'
                  : 'text-blue-200 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Charts Body */}
      <div className="p-4 space-y-6">
        {/* CHART 1: Outlet Target vs Actual (Color-coded by Achievement %) */}
        {showOutlets && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                  Outlet Sales Performance: Target vs Actual ({todayShort})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Actual bars are color-coded: Green (≥100%), Amber (80–99%), Coral (&lt;80%)
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" /> Target
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> ≥100%
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> 80–99%
                </span>
                <span className="inline-flex items-center gap-1 text-red-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-500" /> &lt;80%
                </span>
              </div>
            </div>

            <div className="w-full h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={outletChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fontWeight: 700, fill: '#334155' }}
                    interval={0}
                    angle={zoneOutlets.length > 5 ? -20 : 0}
                    textAnchor={zoneOutlets.length > 5 ? 'end' : 'middle'}
                    height={zoneOutlets.length > 5 ? 52 : 30}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0, 82, 204, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as (typeof outletChartData)[number];
                      return (
                        <div className="bg-[#0B1F3A] text-white rounded-xl p-3 shadow-xl border border-white/15 text-xs space-y-1 min-w-[180px]">
                          <p className="font-extrabold text-sm text-white">{d.fullName}</p>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Actual / Target:</span>
                            <span className="font-extrabold">
                              {d.Actual} / {d.Target} ({d.ach}%)
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Yesterday ({yestShort}):</span>
                            <span className="font-bold">{d.Yesterday}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Walk-In / Conv:</span>
                            <span className="font-bold text-orange-300">
                              {d.WalkIn} ({d.Conversion}%)
                            </span>
                          </div>
                          <p className="text-[10px] text-blue-300 pt-1 border-t border-white/10">
                            Click bar to open outlet tracker
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="Target"
                    fill="#CBD5E1"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                    onClick={(data) => {
                      const id = (data as unknown as { outletId?: string })?.outletId;
                      if (id) onJumpToOutlet(id);
                    }}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="Actual"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                    onClick={(data) => {
                      const id = (data as unknown as { outletId?: string })?.outletId;
                      if (id) onJumpToOutlet(id);
                    }}
                    className="cursor-pointer"
                  >
                    {outletChartData.map((entry) => (
                      <Cell key={entry.outletId} fill={getBarColorByAchievement(entry.ach)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* CHART 2: KPI-by-KPI Yesterday vs Today vs Target */}
        {showKpis && (
          <div className={`space-y-2.5 ${showOutlets ? 'pt-5 border-t border-slate-200' : ''}`}>
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                All 11 KPI Elements: Yesterday ({yestShort}) vs Today ({todayShort}) vs Target
              </h4>
              <p className="text-[11px] text-slate-500">
                Instantly spot which product lines grew today and where the biggest target gaps are
              </p>
            </div>

            <div className="w-full h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={kpiChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10.5, fontWeight: 700, fill: '#334155' }}
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0, 82, 204, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as (typeof kpiChartData)[number];
                      return (
                        <div className="bg-[#0B1F3A] text-white rounded-xl p-3 shadow-xl border border-white/15 text-xs space-y-1 min-w-[180px]">
                          <p className="font-extrabold text-sm">{d.fullName}</p>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Today ({todayShort}):</span>
                            <span className="font-extrabold text-blue-300">
                              {d.Today} / {d.Target} ({d.ach}%)
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Yesterday ({yestShort}):</span>
                            <span className="font-bold">{d.Yesterday}</span>
                          </div>
                          <div className="flex justify-between gap-4 font-mono">
                            <span className="text-slate-300">Diff vs Yest:</span>
                            <span
                              className={`font-extrabold ${
                                d.diff > 0
                                  ? 'text-emerald-400'
                                  : d.diff < 0
                                    ? 'text-red-400'
                                    : 'text-slate-300'
                              }`}
                            >
                              {d.diff > 0 ? `+${d.diff}` : d.diff}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                  <Bar
                    dataKey="Yesterday"
                    name={`Yest (${yestShort})`}
                    fill="#94A3B8"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="Today"
                    name={`Today (${todayShort})`}
                    fill="#0052CC"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="Target"
                    name="Target"
                    fill="#FF6B00"
                    fillOpacity={0.35}
                    stroke="#FF6B00"
                    strokeWidth={1.5}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* CHART 3: Walk-In vs Sales Conversion % + Category Sales Mix Donut */}
        {showConversion && (
          <div
            className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${
              showOutlets || showKpis ? 'pt-5 border-t border-slate-200' : ''
            }`}
          >
            {/* Combo Chart: Walk-In Bars + Conversion % Line */}
            <div className="lg:col-span-8 space-y-2">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                  Walk-In Volume vs Sales Conversion %
                </h4>
                <p className="text-[11px] text-slate-500">
                  Compare store footfall (bars) against closing conversion rate (orange line)
                </p>
              </div>
              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={outletChartData}
                    margin={{ top: 10, right: 8, left: -12, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fontWeight: 700, fill: '#334155' }}
                      interval={0}
                      angle={zoneOutlets.length > 5 ? -20 : 0}
                      textAnchor={zoneOutlets.length > 5 ? 'end' : 'middle'}
                      height={zoneOutlets.length > 5 ? 52 : 30}
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      unit="%"
                      tick={{ fontSize: 11, fill: '#FF6B00', fontWeight: 700 }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload as (typeof outletChartData)[number];
                        return (
                          <div className="bg-[#0B1F3A] text-white rounded-xl p-3 shadow-xl border border-white/15 text-xs space-y-1">
                            <p className="font-extrabold text-sm">{d.fullName}</p>
                            <p className="font-mono text-slate-300">
                              Walk-In: <strong className="text-white">{d.WalkIn}</strong>
                            </p>
                            <p className="font-mono text-slate-300">
                              Sales Actual: <strong className="text-blue-300">{d.Actual}</strong>
                            </p>
                            <p className="font-mono text-slate-300">
                              Conversion:{' '}
                              <strong className="text-orange-400">{d.Conversion}%</strong>
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                    <Bar
                      yAxisId="left"
                      dataKey="WalkIn"
                      name="Walk-In"
                      fill="#93C5FD"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={32}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="Conversion"
                      name="Conversion %"
                      stroke="#FF6B00"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#FF6B00', stroke: '#FFFFFF', strokeWidth: 2 }}
                      activeDot={{ r: 7 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Sales Mix Donut Chart */}
            <div className="lg:col-span-4 flex flex-col justify-between bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5">
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-[#0B1F3A]">
                  Sales Mix by Category
                </h4>
                <p className="text-[11px] text-slate-500">
                  Consumer vs SME vs Smart Devices
                </p>
              </div>

              <div className="w-full h-48 relative flex items-center justify-center">
                {totalCategorySales === 0 ? (
                  <p className="text-xs font-semibold text-slate-400">
                    No sales recorded yet for {todayShort}
                  </p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryMixData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={3}
                      >
                        {categoryMixData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name) => [`${val} sales`, String(name)]}
                        contentStyle={{
                          backgroundColor: '#0B1F3A',
                          border: 'none',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                          fontSize: '12px',
                        }}
                        itemStyle={{ color: '#FFFFFF', fontWeight: 700 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                {categoryMixData.map((cat, idx) => (
                  <div key={cat.name} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[idx] }}
                      />
                      {cat.name}
                    </span>
                    <span className="font-mono font-extrabold text-[#0B1F3A] tabular-nums">
                      {cat.value}{' '}
                      <span className="text-slate-400 font-semibold">({cat.pct}%)</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
