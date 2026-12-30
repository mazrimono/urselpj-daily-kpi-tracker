import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  query,
  where,
  onSnapshot,
  setDoc,
  getDoc,
  getDocs,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OUTLETS,
  createEmptyRecord,
  type OutletDayRecord,
  type MainKpiKey,
  MAIN_KPI_KEYS,
} from '../types/kpi';
import { getTodayDateKey, getYesterdayDateKey, isOutletClosedDay } from './dateUtils';
import { SHARED_FIREBASE_CONFIG, hasValidSharedFirebaseConfig } from './firebaseConfig';

export interface FirebaseConfigData {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const COLLECTION_NAME = 'urselpj_daily_records';
const LOCAL_STORAGE_KEY = 'urselpj_kpi_records_v1';
const FIREBASE_CFG_KEY = 'urselpj_firebase_config_v1';
const SEED_FLAG_KEY = 'urselpj_demo_seeded_v1';
const CHANNEL_NAME = 'urselpj_kpi_live_sync';

let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;
let broadcastChannel: BroadcastChannel | null = null;
const localListeners = new Set<() => void>();

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    broadcastChannel.onmessage = () => {
      localListeners.forEach((fn) => fn());
    };
  }
  return broadcastChannel;
}

export function getEnvFirebaseConfig(): FirebaseConfigData | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || (projectId ? `${projectId}.firebaseapp.com` : '');

  if (apiKey && projectId && appId) {
    return {
      apiKey,
      authDomain,
      projectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId,
    };
  }
  return null;
}

export function getSavedFirebaseConfig(): FirebaseConfigData | null {
  try {
    const raw = localStorage.getItem(FIREBASE_CFG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseConfigData;
    if (parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig(): FirebaseConfigData | null {
  // 1. Build-time Vercel/.env config
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return envCfg;
  // 2. Shared hardcoded config in src/lib/firebaseConfig.ts (project: urselpj-kpi)
  if (hasValidSharedFirebaseConfig()) return SHARED_FIREBASE_CONFIG;
  // 3. Per-device localStorage override
  return getSavedFirebaseConfig();
}

export function isFirebaseConnected(): boolean {
  return getFirestoreInstance() !== null;
}

export function getFirestoreInstance(): Firestore | null {
  if (activeDb) return activeDb;
  const cfg = getActiveFirebaseConfig();
  if (!cfg) return null;

  try {
    const existing = getApps().find((a) => a.name === 'urselpj-app');
    activeApp = existing || initializeApp(cfg, 'urselpj-app');
    try {
      activeDb = initializeFirestore(activeApp, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      // Fallback if Firestore was already initialized or IndexedDB is unavailable (e.g. private mode)
      activeDb = getFirestore(activeApp);
    }
    return activeDb;
  } catch (err) {
    console.error('Failed to initialize Firebase Firestore:', err);
    return null;
  }
}

export async function saveFirebaseConfig(cfg: FirebaseConfigData): Promise<{ ok: boolean; error?: string }> {
  try {
    if (activeApp) {
      await deleteApp(activeApp);
      activeApp = null;
      activeDb = null;
    }
    const app = initializeApp(cfg, 'urselpj-app');
    const db = getFirestore(app);
    activeApp = app;
    activeDb = db;
    localStorage.setItem(FIREBASE_CFG_KEY, JSON.stringify(cfg));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid Firebase configuration' };
  }
}

export async function clearFirebaseConfig(): Promise<void> {
  localStorage.removeItem(FIREBASE_CFG_KEY);
  if (activeApp) {
    try {
      await deleteApp(activeApp);
    } catch {
      // ignore
    }
    activeApp = null;
    activeDb = null;
  }
}

// ---------- Local Storage + BroadcastChannel Fallback ----------

function docId(dateKey: string, outletId: string): string {
  return `${dateKey}_${outletId}`;
}

function readLocalStore(): Record<string, OutletDayRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OutletDayRecord>;
  } catch {
    return {};
  }
}

function writeLocalStore(data: Record<string, OutletDayRecord>): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  localListeners.forEach((fn) => fn());
  getChannel()?.postMessage({ type: 'sync', ts: Date.now() });
}

function normalizeRecord(raw: Partial<OutletDayRecord> | undefined, outletId: string, dateKey: string): OutletDayRecord {
  const base = createEmptyRecord(outletId, dateKey);
  if (!raw) return base;

  const closedDay = isOutletClosedDay(outletId, dateKey);
  const kpis = { ...base.kpis };
  for (const key of MAIN_KPI_KEYS) {
    if (raw.kpis?.[key]) {
      kpis[key] = {
        target: closedDay ? 0 : Math.max(0, Number(raw.kpis[key].target || 0)),
        actual: Math.max(0, Number(raw.kpis[key].actual || 0)),
      };
    }
  }

  return {
    outletId,
    dateKey,
    kpis,
    breakdown: {
      uni5g3969: Math.max(0, Number(raw.breakdown?.uni5g3969 || 0)),
      simContract30: Math.max(0, Number(raw.breakdown?.simContract30 || 0)),
    },
    totalWalkIn: Math.max(0, Number(raw.totalWalkIn || 0)),
    eodStatus: raw.eodStatus === 'declared' ? 'declared' : 'in_progress',
    eodDeclaredAt: raw.eodDeclaredAt ?? null,
    eodDeclaredBy: raw.eodDeclaredBy ?? null,
    updatedAt: raw.updatedAt ?? null,
    auditTrail: Array.isArray(raw.auditTrail) ? raw.auditTrail : [],
  };
}

function buildRecord(
  outletId: string,
  dateKey: string,
  kpis: Record<MainKpiKey, [number, number]>,
  breakdown: [number, number],
  totalWalkIn: number,
  eodStatus: 'in_progress' | 'declared',
  declaredBy?: string
): OutletDayRecord {
  const rec = createEmptyRecord(outletId, dateKey);
  for (const key of MAIN_KPI_KEYS) {
    rec.kpis[key] = { target: kpis[key][0], actual: kpis[key][1] };
  }
  rec.breakdown = { uni5g3969: breakdown[0], simContract30: breakdown[1] };
  rec.totalWalkIn = totalWalkIn;
  rec.eodStatus = eodStatus;
  rec.updatedAt = new Date().toISOString();
  if (eodStatus === 'declared') {
    rec.eodDeclaredAt = new Date().toISOString();
    rec.eodDeclaredBy = declaredBy || 'Outlet Manager';
  }
  return rec;
}

export function ensureDemoSeedData(): void {
  if (typeof window === 'undefined') return;
  if (localStorage.getItem(SEED_FLAG_KEY)) return;

  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey(today);
  const store = readLocalStore();

  // Yesterday's Kajang data matches the exact official Unifi Store KAJANG report card
  store[docId(yesterday, 'kajang')] = buildRecord(
    'kajang',
    yesterday,
    {
      ufConsumer: [5, 5],
      ufTvPack: [4, 6],
      ufOtt: [5, 3],
      umConsumer: [7, 6],
      ezOwn: [7, 1],
      deviceBundle: [3, 7],
      ufSme: [3, 1],
      businessSolution: [44, 6],
      umSme: [1, 1],
      smartHome: [1, 2],
      smartDevices: [1, 5],
    },
    [6, 2],
    99,
    'declared',
    'Manager Kajang'
  );

  // Yesterday's targets for all other outlets so "Copy Yesterday's Target" works immediately on any outlet
  const defaultTargets: Record<MainKpiKey, [number, number]> = {
    ufConsumer: [6, 6],
    ufTvPack: [4, 4],
    ufOtt: [4, 3],
    umConsumer: [8, 7],
    ezOwn: [5, 4],
    deviceBundle: [4, 5],
    ufSme: [3, 2],
    businessSolution: [12, 8],
    umSme: [2, 2],
    smartHome: [2, 2],
    smartDevices: [2, 3],
  };

  for (const outlet of OUTLETS) {
    const yId = docId(yesterday, outlet.id);
    if (!store[yId]) {
      store[yId] = buildRecord(outlet.id, yesterday, defaultTargets, [7, 3], 82, 'declared', `Manager ${outlet.shortName}`);
    }
  }

  // Today's live realistic snapshot across URSELPJ outlets (mix of Declared, In Progress, and No Data)
  const kajangToday = buildRecord(
    'kajang',
    today,
    {
      ufConsumer: [5, 5],
      ufTvPack: [4, 6],
      ufOtt: [5, 3],
      umConsumer: [7, 6],
      ezOwn: [7, 1],
      deviceBundle: [3, 7],
      ufSme: [3, 1],
      businessSolution: [44, 6],
      umSme: [1, 1],
      smartHome: [1, 2],
      smartDevices: [1, 5],
    },
    [6, 2],
    99,
    'in_progress'
  );
  kajangToday.auditTrail = [
    {
      id: 'seed-1',
      timestamp: new Date(Date.now() - 12 * 60000).toISOString(),
      timeLabel: '14:35',
      kpiLabel: 'UF Consumer',
      delta: 1,
      newValue: 5,
      staffName: 'Aina',
      actionType: 'sale',
    },
    {
      id: 'seed-2',
      timestamp: new Date(Date.now() - 25 * 60000).toISOString(),
      timeLabel: '14:22',
      kpiLabel: 'Device Bundle',
      delta: 1,
      newValue: 7,
      staffName: 'Farhan',
      actionType: 'sale',
    },
    {
      id: 'seed-3',
      timestamp: new Date(Date.now() - 40 * 60000).toISOString(),
      timeLabel: '14:07',
      kpiLabel: 'Total Walk In',
      delta: 1,
      newValue: 99,
      staffName: 'Aina',
      actionType: 'walkin',
    },
  ];
  store[docId(today, 'kajang')] = kajangToday;

  store[docId(today, 'shah-alam')] = buildRecord(
    'shah-alam',
    today,
    {
      ufConsumer: [8, 9],
      ufTvPack: [5, 6],
      ufOtt: [5, 5],
      umConsumer: [10, 11],
      ezOwn: [6, 5],
      deviceBundle: [5, 6],
      ufSme: [4, 4],
      businessSolution: [15, 14],
      umSme: [2, 3],
      smartHome: [2, 3],
      smartDevices: [3, 4],
    },
    [11, 4],
    132,
    'declared',
    'Hafiz (OM)'
  );

  store[docId(today, 'setapak')] = buildRecord(
    'setapak',
    today,
    {
      ufConsumer: [6, 6],
      ufTvPack: [4, 4],
      ufOtt: [4, 3],
      umConsumer: [8, 7],
      ezOwn: [5, 4],
      deviceBundle: [4, 5],
      ufSme: [3, 3],
      businessSolution: [10, 9],
      umSme: [2, 2],
      smartHome: [2, 2],
      smartDevices: [2, 2],
    },
    [7, 3],
    95,
    'declared',
    'Siti (OM)'
  );

  store[docId(today, 'damansara-utama')] = buildRecord(
    'damansara-utama',
    today,
    {
      ufConsumer: [7, 7],
      ufTvPack: [5, 6],
      ufOtt: [5, 5],
      umConsumer: [9, 8],
      ezOwn: [6, 6],
      deviceBundle: [4, 5],
      ufSme: [4, 3],
      businessSolution: [18, 16],
      umSme: [2, 2],
      smartHome: [3, 4],
      smartDevices: [3, 4],
    },
    [8, 3],
    118,
    'declared',
    'Jason (OM)'
  );

  store[docId(today, 'kepong')] = buildRecord(
    'kepong',
    today,
    {
      ufConsumer: [6, 4],
      ufTvPack: [4, 3],
      ufOtt: [4, 2],
      umConsumer: [7, 5],
      ezOwn: [5, 3],
      deviceBundle: [3, 3],
      ufSme: [2, 1],
      businessSolution: [10, 5],
      umSme: [1, 1],
      smartHome: [1, 1],
      smartDevices: [2, 2],
    },
    [5, 2],
    74,
    'in_progress'
  );

  store[docId(today, 'bukit-raja')] = buildRecord(
    'bukit-raja',
    today,
    {
      ufConsumer: [6, 5],
      ufTvPack: [4, 4],
      ufOtt: [4, 3],
      umConsumer: [8, 6],
      ezOwn: [5, 3],
      deviceBundle: [4, 4],
      ufSme: [3, 2],
      businessSolution: [12, 8],
      umSme: [2, 1],
      smartHome: [2, 2],
      smartDevices: [2, 3],
    },
    [6, 2],
    88,
    'in_progress'
  );

  store[docId(today, 'banting')] = buildRecord(
    'banting',
    today,
    {
      ufConsumer: [4, 3],
      ufTvPack: [3, 3],
      ufOtt: [3, 2],
      umConsumer: [5, 4],
      ezOwn: [3, 2],
      deviceBundle: [2, 3],
      ufSme: [2, 2],
      businessSolution: [6, 4],
      umSme: [1, 1],
      smartHome: [1, 1],
      smartDevices: [1, 2],
    },
    [4, 2],
    54,
    'in_progress'
  );

  // Kuala Selangor & Kuala Kubu Bharu intentionally start with No Data today so all 3 Regional statuses (Declared / In Progress / No Data) are visible!

  writeLocalStore(store);
  localStorage.setItem(SEED_FLAG_KEY, '1');
}

// ---------- Public Reactive API ----------

export interface SaveRecordResult {
  ok: boolean;
  mode: 'firebase' | 'local';
  syncedAt: string;
  error?: string;
}

/**
 * Real-time listener for ALL 9 outlets on a given date (used by Regional Master Dashboard).
 */
export function subscribeDateRecords(
  dateKey: string,
  onChange: (recordsByOutlet: Record<string, OutletDayRecord>, mode: 'firebase' | 'local') => void,
  onError?: (err: string) => void
): Unsubscribe {
  const db = getFirestoreInstance();

  if (db) {
    const q = query(collection(db, COLLECTION_NAME), where('dateKey', '==', dateKey));
    return onSnapshot(
      q,
      (snapshot) => {
        const result: Record<string, OutletDayRecord> = {};
        for (const outlet of OUTLETS) {
          result[outlet.id] = createEmptyRecord(outlet.id, dateKey);
        }
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<OutletDayRecord>;
          const resolvedOutletId = data.outletId || docSnap.id.replace(`${dateKey}_`, '');
          if (resolvedOutletId) {
            result[resolvedOutletId] = normalizeRecord(data, resolvedOutletId, dateKey);
          }
        });
        onChange(result, 'firebase');
      },
      (err) => {
        console.error('Firestore regional onSnapshot error:', err);
        onError?.(err.message || 'Failed to subscribe to Firestore regional records.');
      }
    );
  }

  // Local Live Sync fallback
  ensureDemoSeedData();
  getChannel();

  const emit = () => {
    const store = readLocalStore();
    const result: Record<string, OutletDayRecord> = {};
    for (const outlet of OUTLETS) {
      const raw = store[docId(dateKey, outlet.id)];
      result[outlet.id] = normalizeRecord(raw, outlet.id, dateKey);
    }
    onChange(result, 'local');
  };

  localListeners.add(emit);
  const storageHandler = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) emit();
  };
  window.addEventListener('storage', storageHandler);

  emit();

  return () => {
    localListeners.delete(emit);
    window.removeEventListener('storage', storageHandler);
  };
}

/**
 * Direct per-document onSnapshot listener keyed by YYYY-MM-DD_<outletId>
 * (used by Outlet Live Tracker for immediate multi-device sync).
 */
export function subscribeOutletRecord(
  dateKey: string,
  outletId: string,
  onChange: (record: OutletDayRecord, mode: 'firebase' | 'local') => void,
  onError?: (err: string) => void
): Unsubscribe {
  const db = getFirestoreInstance();

  if (db) {
    const ref = doc(db, COLLECTION_NAME, docId(dateKey, outletId));
    return onSnapshot(
      ref,
      (docSnap) => {
        if (docSnap.exists()) {
          onChange(
            normalizeRecord(docSnap.data() as Partial<OutletDayRecord>, outletId, dateKey),
            'firebase'
          );
        } else {
          onChange(createEmptyRecord(outletId, dateKey), 'firebase');
        }
      },
      (err) => {
        console.error(`Firestore outlet onSnapshot error (${dateKey}_${outletId}):`, err);
        onError?.(err.message || 'Failed to sync outlet record from Firestore.');
      }
    );
  }

  ensureDemoSeedData();
  getChannel();

  const emit = () => {
    const store = readLocalStore();
    const raw = store[docId(dateKey, outletId)];
    onChange(normalizeRecord(raw, outletId, dateKey), 'local');
  };

  localListeners.add(emit);
  const storageHandler = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) emit();
  };
  window.addEventListener('storage', storageHandler);

  emit();

  return () => {
    localListeners.delete(emit);
    window.removeEventListener('storage', storageHandler);
  };
}

export async function saveOutletRecord(record: OutletDayRecord): Promise<SaveRecordResult> {
  const syncedAt = new Date().toISOString();
  const closedDay = isOutletClosedDay(record.outletId, record.dateKey);
  const sanitizedKpis = { ...record.kpis };
  if (closedDay) {
    for (const key of MAIN_KPI_KEYS) {
      sanitizedKpis[key] = { ...sanitizedKpis[key], target: 0 };
    }
  }

  const updated: OutletDayRecord = JSON.parse(
    JSON.stringify({
      ...record,
      kpis: sanitizedKpis,
      updatedAt: syncedAt,
      auditTrail: record.auditTrail.slice(0, 60),
    })
  );

  const db = getFirestoreInstance();
  if (db) {
    try {
      const ref = doc(db, COLLECTION_NAME, docId(updated.dateKey, updated.outletId));
      await setDoc(ref, updated, { merge: true });
      return { ok: true, mode: 'firebase', syncedAt };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown Firestore write error';
      console.error('Firestore saveOutletRecord failed:', err);
      return { ok: false, mode: 'firebase', syncedAt, error: message };
    }
  }

  try {
    const store = readLocalStore();
    store[docId(updated.dateKey, updated.outletId)] = updated;
    writeLocalStore(store);
    return { ok: true, mode: 'local', syncedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to write local storage';
    return { ok: false, mode: 'local', syncedAt, error: message };
  }
}

export async function fetchOutletRecordOnce(
  outletId: string,
  dateKey: string
): Promise<OutletDayRecord | null> {
  const db = getFirestoreInstance();
  if (db) {
    const ref = doc(db, COLLECTION_NAME, docId(dateKey, outletId));
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return normalizeRecord(snap.data() as Partial<OutletDayRecord>, outletId, dateKey);
  }

  ensureDemoSeedData();
  const store = readLocalStore();
  const raw = store[docId(dateKey, outletId)];
  return raw ? normalizeRecord(raw, outletId, dateKey) : null;
}

/**
 * One-time read for all 9 outlets on a historical date (e.g. yesterday),
 * avoiding extra persistent realtime listeners when live streaming is unnecessary.
 */
export async function fetchDateRecordsOnce(
  dateKey: string
): Promise<Record<string, OutletDayRecord>> {
  const result: Record<string, OutletDayRecord> = {};
  for (const outlet of OUTLETS) {
    result[outlet.id] = createEmptyRecord(outlet.id, dateKey);
  }

  const db = getFirestoreInstance();
  if (db) {
    try {
      const q = query(collection(db, COLLECTION_NAME), where('dateKey', '==', dateKey));
      const snapshot = await getDocs(q);
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<OutletDayRecord>;
        const resolvedOutletId = data.outletId || docSnap.id.replace(`${dateKey}_`, '');
        if (resolvedOutletId) {
          result[resolvedOutletId] = normalizeRecord(data, resolvedOutletId, dateKey);
        }
      });
    } catch (err) {
      console.error('fetchDateRecordsOnce error:', err);
    }
    return result;
  }

  ensureDemoSeedData();
  const store = readLocalStore();
  for (const outlet of OUTLETS) {
    const raw = store[docId(dateKey, outlet.id)];
    if (raw) result[outlet.id] = normalizeRecord(raw, outlet.id, dateKey);
  }
  return result;
}

/**
 * Walks back day-by-day (up to 14 days) to find the most recent open business day
 * with non-zero KPI targets (automatically skipping closed Sundays, closed Saturdays
 * for KKB/Banting/Kuala Selangor, and public holidays).
 */
export async function findLastOpenDayTargets(
  outletId: string,
  dateKey: string,
  maxLookbackDays = 14
): Promise<{ sourceDateKey: string; targets: Record<MainKpiKey, number>; totalTarget: number } | null> {
  let cursor = dateKey;
  for (let i = 0; i < maxLookbackDays; i++) {
    cursor = getYesterdayDateKey(cursor);
    if (isOutletClosedDay(outletId, cursor)) continue;
    const prevRec = await fetchOutletRecordOnce(outletId, cursor);
    if (!prevRec) continue;

    let sum = 0;
    const targets = {} as Record<MainKpiKey, number>;
    for (const k of MAIN_KPI_KEYS) {
      const t = Number(prevRec.kpis[k]?.target || 0);
      targets[k] = t;
      sum += t;
    }
    if (sum > 0) {
      return { sourceDateKey: cursor, targets, totalTarget: sum };
    }
  }
  return null;
}

/**
 * One-time / on-demand cleanup across Cloud Firestore (and localStorage) that removes
 * all KPI targets previously keyed in on:
 * - Every Sunday (all 9 outlets)
 * - Every Saturday (Kuala Kubu Bharu, Banting, and Kuala Selangor)
 * Actuals, walk-ins, and breakdown counts are preserved untouched.
 */
export async function clearAllClosedDayTargets(): Promise<{ cleanedCount: number }> {
  const db = getFirestoreInstance();
  let cleanedCount = 0;

  if (db) {
    try {
      const snapshot = await getDocs(collection(db, COLLECTION_NAME));
      const updates: Promise<void>[] = [];

      snapshot.forEach((docSnap) => {
        const raw = docSnap.data() as Partial<OutletDayRecord>;
        const dKey = raw.dateKey || docSnap.id.slice(0, 10);
        const oId = raw.outletId || docSnap.id.slice(11);
        if (!dKey || !oId || !isOutletClosedDay(oId, dKey)) return;

        let hasNonZeroTarget = false;
        const zeroedKpis = {} as Record<MainKpiKey, { target: number; actual: number }>;
        for (const key of MAIN_KPI_KEYS) {
          const existingTarget = Number(raw.kpis?.[key]?.target || 0);
          const existingActual = Math.max(0, Number(raw.kpis?.[key]?.actual || 0));
          if (existingTarget > 0) hasNonZeroTarget = true;
          zeroedKpis[key] = { target: 0, actual: existingActual };
        }

        if (hasNonZeroTarget) {
          cleanedCount++;
          updates.push(
            setDoc(
              doc(db, COLLECTION_NAME, docSnap.id),
              { kpis: zeroedKpis, updatedAt: new Date().toISOString() },
              { merge: true }
            )
          );
        }
      });

      if (updates.length > 0) {
        await Promise.all(updates);
      }
    } catch (err) {
      console.error('clearAllClosedDayTargets Firestore error:', err);
    }
    return { cleanedCount };
  }

  // Local storage cleanup
  const store = readLocalStore();
  let changed = false;
  for (const [id, rec] of Object.entries(store)) {
    if (!rec?.dateKey || !rec?.outletId) continue;
    if (!isOutletClosedDay(rec.outletId, rec.dateKey)) continue;
    let hadTarget = false;
    for (const key of MAIN_KPI_KEYS) {
      if (Number(rec.kpis?.[key]?.target || 0) > 0) {
        rec.kpis[key].target = 0;
        hadTarget = true;
      }
    }
    if (hadTarget) {
      store[id] = rec;
      cleanedCount++;
      changed = true;
    }
  }
  if (changed) writeLocalStore(store);
  return { cleanedCount };
}

/**
 * Real-time onSnapshot listener for an entire month (Day 1 to Day 28/29/30/31).
 * Uses a single-field range query on `dateKey` so no custom Firestore composite index is required.
 * Returns a nested map: recordsByDate[dateKey][outletId].
 */
export function subscribeMonthRecords(
  monthKey: string,
  daysInMonth: number,
  onChange: (
    recordsByDate: Record<string, Record<string, OutletDayRecord>>,
    mode: 'firebase' | 'local'
  ) => void,
  onError?: (err: string) => void
): Unsubscribe {
  const startKey = `${monthKey}-01`;
  const endKey = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
  const db = getFirestoreInstance();

  if (db) {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('dateKey', '>=', startKey),
      where('dateKey', '<=', endKey)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const result: Record<string, Record<string, OutletDayRecord>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<OutletDayRecord>;
          const dKey = data.dateKey || docSnap.id.slice(0, 10);
          const oId = data.outletId || docSnap.id.slice(11);
          if (!dKey || !oId) return;
          if (!result[dKey]) result[dKey] = {};
          result[dKey][oId] = normalizeRecord(data, oId, dKey);
        });
        onChange(result, 'firebase');
      },
      (err) => {
        console.error('Firestore monthly onSnapshot error:', err);
        onError?.(err.message || 'Failed to subscribe to monthly Firestore records.');
      }
    );
  }

  // Local Live Sync fallback
  ensureDemoSeedData();
  getChannel();

  const emit = () => {
    const store = readLocalStore();
    const result: Record<string, Record<string, OutletDayRecord>> = {};
    Object.values(store).forEach((raw) => {
      if (!raw?.dateKey || !raw?.outletId) return;
      if (raw.dateKey >= startKey && raw.dateKey <= endKey) {
        if (!result[raw.dateKey]) result[raw.dateKey] = {};
        result[raw.dateKey][raw.outletId] = normalizeRecord(raw, raw.outletId, raw.dateKey);
      }
    });
    onChange(result, 'local');
  };

  localListeners.add(emit);
  const storageHandler = (e: StorageEvent) => {
    if (e.key === LOCAL_STORAGE_KEY) emit();
  };
  window.addEventListener('storage', storageHandler);

  emit();

  return () => {
    localListeners.delete(emit);
    window.removeEventListener('storage', storageHandler);
  };
}

/**
 * One-time fetch for an entire month's records (Day 1 to Day 28/29/30/31) without opening
 * an idle realtime listener. Used by the AI KPI Assistant for MTD and Month-to-Month analysis
 * and by Month-End Executive Summaries. Optionally filters to a single outletId for Outlet PIN sessions.
 */
export async function fetchMonthRecordsOnce(
  monthKey: string,
  daysInMonth: number,
  outletId?: string
): Promise<Record<string, Record<string, OutletDayRecord>>> {
  const startKey = `${monthKey}-01`;
  const endKey = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
  const result: Record<string, Record<string, OutletDayRecord>> = {};
  const db = getFirestoreInstance();

  if (db) {
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('dateKey', '>=', startKey),
        where('dateKey', '<=', endKey)
      );
      const snapshot = await getDocs(q);
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<OutletDayRecord>;
        const dKey = data.dateKey || docSnap.id.slice(0, 10);
        const oId = data.outletId || docSnap.id.slice(11);
        if (!dKey || !oId) return;
        if (outletId && oId !== outletId) return;
        if (!result[dKey]) result[dKey] = {};
        result[dKey][oId] = normalizeRecord(data, oId, dKey);
      });
    } catch (err) {
      console.error('fetchMonthRecordsOnce error:', err);
    }
    return result;
  }

  ensureDemoSeedData();
  const store = readLocalStore();
  Object.values(store).forEach((raw) => {
    if (!raw?.dateKey || !raw?.outletId) return;
    if (outletId && raw.outletId !== outletId) return;
    if (raw.dateKey >= startKey && raw.dateKey <= endKey) {
      if (!result[raw.dateKey]) result[raw.dateKey] = {};
      result[raw.dateKey][raw.outletId] = normalizeRecord(raw, raw.outletId, raw.dateKey);
    }
  });
  return result;
}

/**
 * One-time fast fetch of an entire month's records for a single outlet.
 * Returns recordsByDate[dateKey].
 */
export async function fetchOutletMonthRecordsOnce(
  outletId: string,
  monthKey: string,
  daysInMonth: number
): Promise<Record<string, OutletDayRecord>> {
  const allByDate = await fetchMonthRecordsOnce(monthKey, daysInMonth, outletId);
  const result: Record<string, OutletDayRecord> = {};
  for (const [dKey, outletMap] of Object.entries(allByDate)) {
    if (outletMap[outletId]) {
      result[dKey] = outletMap[outletId];
    }
  }
  return result;
}
