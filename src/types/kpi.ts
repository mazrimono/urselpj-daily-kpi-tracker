export type RegionalZone = 'all' | 'selangor' | 'petaling-jaya';

export interface OutletConfig {
  id: string;
  name: string;
  shortName: string;
  pin: string;
  zone: 'selangor' | 'petaling-jaya';
}

export const REGIONAL_MASTER_PIN = '5445';

export const OUTLETS: OutletConfig[] = [
  { id: 'shah-alam', name: 'Unifi Store Shah Alam', shortName: 'Shah Alam', pin: '1001', zone: 'selangor' },
  { id: 'setapak', name: 'Unifi Store Setapak', shortName: 'Setapak', pin: '1002', zone: 'selangor' },
  { id: 'kepong', name: 'Unifi Store Kepong', shortName: 'Kepong', pin: '1003', zone: 'selangor' },
  { id: 'bukit-raja', name: 'Unifi Store Bukit Raja', shortName: 'Bukit Raja', pin: '1004', zone: 'selangor' },
  { id: 'kajang', name: 'Unifi Store Kajang', shortName: 'Kajang', pin: '1005', zone: 'petaling-jaya' },
  { id: 'damansara-utama', name: 'Unifi Store Damansara Utama', shortName: 'Damansara Utama', pin: '1006', zone: 'petaling-jaya' },
  { id: 'kuala-selangor', name: 'Unifi Store Kuala Selangor', shortName: 'Kuala Selangor', pin: '1007', zone: 'selangor' },
  { id: 'kuala-kubu-bharu', name: 'Unifi Store Kuala Kubu Bharu', shortName: 'Kuala Kubu Bharu', pin: '1008', zone: 'selangor' },
  { id: 'banting', name: 'Unifi Store Banting', shortName: 'Banting', pin: '1009', zone: 'selangor' },
];

export function getOutletsByZone(zone: RegionalZone): OutletConfig[] {
  if (zone === 'all') return OUTLETS;
  return OUTLETS.filter((o) => o.zone === zone);
}

export function getZoneMeta(zone: RegionalZone): {
  label: string;
  reportTitle: string;
  slug: string;
  count: number;
} {
  if (zone === 'selangor') {
    return {
      label: 'SELANGOR (7 Outlets)',
      reportTitle: 'UR SELANGOR REGIONAL MASTER (7 OUTLETS)',
      slug: 'selangor-7outlets',
      count: 7,
    };
  }
  if (zone === 'petaling-jaya') {
    return {
      label: 'PETALING JAYA (2 Outlets)',
      reportTitle: 'UR PETALING JAYA REGIONAL MASTER (2 OUTLETS)',
      slug: 'petaling-jaya-2outlets',
      count: 2,
    };
  }
  return {
    label: 'All URSELPJ (9 Outlets)',
    reportTitle: 'URSELPJ REGIONAL MASTER (9 OUTLETS)',
    slug: 'regional-master-9outlets',
    count: 9,
  };
}

export type MainKpiKey =
  | 'ufConsumer'
  | 'ufTvPack'
  | 'ufOtt'
  | 'umConsumer'
  | 'ezOwn'
  | 'deviceBundle'
  | 'ufSme'
  | 'businessSolution'
  | 'umSme'
  | 'smartHome'
  | 'smartDevices';

export type BreakdownKpiKey = 'uni5g3969' | 'simContract30';

export const MAIN_KPI_KEYS: MainKpiKey[] = [
  'ufConsumer',
  'ufTvPack',
  'ufOtt',
  'umConsumer',
  'ezOwn',
  'deviceBundle',
  'ufSme',
  'businessSolution',
  'umSme',
  'smartHome',
  'smartDevices',
];

export interface KpiRowDefinition {
  key: MainKpiKey;
  label: string;
  section: 'CONSUMER' | 'SME' | 'SMART DEVICES / SMART HOME';
  subGroup?: 'Content' | 'Mobile Device';
  isPrimaryRow?: boolean; // Royal blue row in official report card vs light blue sub-item row
}

export const KPI_DEFINITIONS: KpiRowDefinition[] = [
  { key: 'ufConsumer', label: 'UF Consumer', section: 'CONSUMER', isPrimaryRow: true },
  { key: 'ufTvPack', label: 'UF TV Pack (NI + Inbased)', section: 'CONSUMER', subGroup: 'Content', isPrimaryRow: false },
  { key: 'ufOtt', label: 'UF OTT (NI + Inbased)', section: 'CONSUMER', subGroup: 'Content', isPrimaryRow: false },
  { key: 'umConsumer', label: 'UM Consumer', section: 'CONSUMER', isPrimaryRow: true },
  { key: 'ezOwn', label: 'EzOwn', section: 'CONSUMER', subGroup: 'Mobile Device', isPrimaryRow: false },
  { key: 'deviceBundle', label: 'Device Bundle', section: 'CONSUMER', subGroup: 'Mobile Device', isPrimaryRow: false },
  { key: 'ufSme', label: 'UF SME', section: 'SME', isPrimaryRow: true },
  { key: 'businessSolution', label: 'Business Solution', section: 'SME', isPrimaryRow: true },
  { key: 'umSme', label: 'UM SME (SS+LS)', section: 'SME', isPrimaryRow: true },
  { key: 'smartHome', label: 'Smart Home', section: 'SMART DEVICES / SMART HOME', isPrimaryRow: true },
  { key: 'smartDevices', label: 'Smart Devices', section: 'SMART DEVICES / SMART HOME', isPrimaryRow: true },
];

export interface KpiValue {
  target: number;
  actual: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string; // ISO
  timeLabel: string; // HH:mm
  kpiLabel: string;
  delta: number;
  newValue: number;
  staffName: string;
  actionType: 'sale' | 'breakdown' | 'walkin' | 'target' | 'eod';
  note?: string;
}

export type EodStatus = 'in_progress' | 'declared';

export interface OutletDayRecord {
  outletId: string;
  dateKey: string; // YYYY-MM-DD
  kpis: Record<MainKpiKey, KpiValue>;
  breakdown: Record<BreakdownKpiKey, number>;
  totalWalkIn: number;
  eodStatus: EodStatus;
  eodDeclaredAt: string | null;
  eodDeclaredBy: string | null;
  updatedAt: string | null;
  auditTrail: AuditEntry[];
}

export interface CalculatedTotals {
  totalTarget: number;
  totalActual: number;
  totalAchievement: number;
  salesConversion: number;
  simContractPct: number;
  hasData: boolean;
}

export interface AuthSession {
  role: 'outlet' | 'regional_admin';
  outletId: string; // Locked outlet for 'outlet' role, or active outlet for 'regional_admin'
  pin: string;
}

export function createEmptyRecord(outletId: string, dateKey: string): OutletDayRecord {
  const kpis = {} as Record<MainKpiKey, KpiValue>;
  for (const key of MAIN_KPI_KEYS) {
    kpis[key] = { target: 0, actual: 0 };
  }
  return {
    outletId,
    dateKey,
    kpis,
    breakdown: {
      uni5g3969: 0,
      simContract30: 0,
    },
    totalWalkIn: 0,
    eodStatus: 'in_progress',
    eodDeclaredAt: null,
    eodDeclaredBy: null,
    updatedAt: null,
    auditTrail: [],
  };
}

export function calcAchievement(actual: number, target: number): number {
  if (target <= 0) return actual > 0 ? 100 : 0;
  return Math.round((actual / target) * 100);
}

export function calcSimContractPct(simContract: number, uni5g: number): number {
  if (uni5g <= 0) return 0;
  return Math.round((simContract / uni5g) * 100);
}

export function calcRecordTotals(record: OutletDayRecord): CalculatedTotals {
  let totalTarget = 0;
  let totalActual = 0;

  for (const key of MAIN_KPI_KEYS) {
    const row = record.kpis[key];
    totalTarget += Number(row?.target || 0);
    totalActual += Number(row?.actual || 0);
  }

  const totalAchievement = calcAchievement(totalActual, totalTarget);
  const totalWalkIn = Number(record.totalWalkIn || 0);
  const salesConversion = totalWalkIn > 0 ? Math.round((totalActual / totalWalkIn) * 100) : 0;
  const simContractPct = calcSimContractPct(
    Number(record.breakdown?.simContract30 || 0),
    Number(record.breakdown?.uni5g3969 || 0)
  );

  const hasData =
    totalTarget > 0 ||
    totalActual > 0 ||
    totalWalkIn > 0 ||
    Number(record.breakdown?.uni5g3969 || 0) > 0 ||
    Number(record.breakdown?.simContract30 || 0) > 0 ||
    record.eodStatus === 'declared' ||
    record.auditTrail.length > 0;

  return {
    totalTarget,
    totalActual,
    totalAchievement,
    salesConversion,
    simContractPct,
    hasData,
  };
}

export function aggregateRegionalRecords(
  dateKey: string,
  recordsByOutlet: Record<string, OutletDayRecord>,
  outletsSubset: OutletConfig[] = OUTLETS
): OutletDayRecord {
  const agg = createEmptyRecord('regional-all', dateKey);

  for (const outlet of outletsSubset) {
    const rec = recordsByOutlet[outlet.id];
    if (!rec) continue;
    for (const key of MAIN_KPI_KEYS) {
      agg.kpis[key].target += Number(rec.kpis[key]?.target || 0);
      agg.kpis[key].actual += Number(rec.kpis[key]?.actual || 0);
    }
    agg.breakdown.uni5g3969 += Number(rec.breakdown?.uni5g3969 || 0);
    agg.breakdown.simContract30 += Number(rec.breakdown?.simContract30 || 0);
    agg.totalWalkIn += Number(rec.totalWalkIn || 0);
  }

  return agg;
}

export function getAchievementBadgeStyle(pct: number): {
  bg: string;
  text: string;
  border: string;
  label: string;
  emoji: string;
} {
  if (pct >= 100) {
    return {
      bg: '#D1FAE5',
      text: '#065F46',
      border: '#A7F3D0',
      label: 'On Target',
      emoji: '🟢',
    };
  }
  if (pct >= 80) {
    return {
      bg: '#FEF3C7',
      text: '#92400E',
      border: '#FDE68A',
      label: 'Near Target',
      emoji: '🟡',
    };
  }
  return {
    bg: '#FEE2E2',
    text: '#991B1B',
    border: '#FECACA',
    label: 'Below Target',
    emoji: '🔴',
  };
}

export function getSimContractBadgeStyle(pct: number): {
  bg: string;
  text: string;
  border: string;
} {
  // Benchmark is 30% for SIM Contract (30%)
  if (pct >= 30) {
    return { bg: '#D1FAE5', text: '#065F46', border: '#A7F3D0' };
  }
  if (pct >= 20) {
    return { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' };
  }
  return { bg: '#FEE2E2', text: '#991B1B', border: '#FECACA' };
}
