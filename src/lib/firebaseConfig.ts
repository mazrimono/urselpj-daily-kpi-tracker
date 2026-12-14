import type { FirebaseConfigData } from './storage';

/**
 * Shared Firebase Web App configuration for project: urselpj-kpi
 *
 * Resolution order used by storage.ts:
 * 1. Vite environment variables (VITE_FIREBASE_*) set in Vercel or .env
 * 2. Hardcoded SHARED_FIREBASE_CONFIG below (once apiKey & appId are populated)
 * 3. Per-device localStorage override (via the in-app Cloud Sync modal)
 *
 * To hardcode directly in source so every new phone/laptop connects automatically
 * even without Vercel env vars, paste your apiKey, messagingSenderId, and appId
 * from Firebase Console -> Project Settings -> General -> Your apps -> Web app.
 */
export const SHARED_FIREBASE_CONFIG: FirebaseConfigData = {
  apiKey: '',
  authDomain: 'urselpj-kpi.firebaseapp.com',
  projectId: 'urselpj-kpi',
  storageBucket: 'urselpj-kpi.firebasestorage.app',
  messagingSenderId: '',
  appId: '',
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
