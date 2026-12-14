import type { FirebaseConfigData } from './storage';

/**
 * Shared Firebase Web App configuration for project: urselpj-kpi
 *
 * Embedded directly in source so every staff phone and laptop opening
 * https://urselpj-daily-kpi-tracker.vercel.app/ connects immediately
 * to the live Cloud Firestore database with zero per-device setup.
 */
export const SHARED_FIREBASE_CONFIG: FirebaseConfigData = {
  apiKey: 'AIzaSyB4mTSSQaLuczpV287-y89wHJ0KEgMV70Q',
  authDomain: 'urselpj-kpi.firebaseapp.com',
  projectId: 'urselpj-kpi',
  storageBucket: 'urselpj-kpi.firebasestorage.app',
  messagingSenderId: '925371829447',
  appId: '1:925371829447:web:e3920430e6ea72066302e2',
};

export function hasValidSharedFirebaseConfig(): boolean {
  const { apiKey, projectId, appId } = SHARED_FIREBASE_CONFIG;
  return Boolean(
    apiKey &&
      projectId &&
      appId &&
      !apiKey.startsWith('PASTE_') &&
      !appId.startsWith('PASTE_')
  );
}
