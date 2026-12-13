import React, { useState } from 'react';
import { Cloud, CloudOff, X, CheckCircle2, AlertCircle, Database } from 'lucide-react';
import {
  getActiveFirebaseConfig,
  saveFirebaseConfig,
  clearFirebaseConfig,
  type FirebaseConfigData,
} from '../lib/storage';

interface FirebaseConfigModalProps {
  isOpen: boolean;
  syncMode: 'firebase' | 'local';
  onClose: () => void;
  onConfigChanged: () => void;
}

export const FirebaseConfigModal: React.FC<FirebaseConfigModalProps> = ({
  isOpen,
  syncMode,
  onClose,
  onConfigChanged,
}) => {
  const existing = getActiveFirebaseConfig();
  const [apiKey, setApiKey] = useState(existing?.apiKey ?? '');
  const [authDomain, setAuthDomain] = useState(existing?.authDomain ?? '');
  const [projectId, setProjectId] = useState(existing?.projectId ?? '');
  const [appId, setAppId] = useState(existing?.appId ?? '');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || !projectId.trim() || !appId.trim()) {
      setStatusMsg({ type: 'err', text: 'API Key, Project ID, and App ID are required.' });
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    const cfg: FirebaseConfigData = {
      apiKey: apiKey.trim(),
      authDomain: authDomain.trim() || `${projectId.trim()}.firebaseapp.com`,
      projectId: projectId.trim(),
      appId: appId.trim(),
    };

    const res = await saveFirebaseConfig(cfg);
    setSaving(false);

    if (res.ok) {
      setStatusMsg({ type: 'ok', text: 'Connected to Firebase Firestore! Live cloud sync active.' });
      onConfigChanged();
      setTimeout(() => onClose(), 800);
    } else {
      setStatusMsg({ type: 'err', text: res.error || 'Failed to connect to Firebase.' });
    }
  };

  const handleDisconnect = async () => {
    await clearFirebaseConfig();
    setApiKey('');
    setAuthDomain('');
    setProjectId('');
    setAppId('');
    setStatusMsg({ type: 'ok', text: 'Switched back to Local Live Sync (Demo mode).' });
    onConfigChanged();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-pop-in">
        <div className="bg-[#0B1F3A] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#FF6B00]" />
            <div>
              <h2 className="text-base font-bold">Firebase Firestore Cloud Sync</h2>
              <p className="text-xs text-slate-300">
                Real-time multi-outlet sync across all 9 stores
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div
            className={`flex items-center gap-3 p-3 rounded-xl border text-xs font-semibold ${
              syncMode === 'firebase'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {syncMode === 'firebase' ? (
              <Cloud className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>
              {syncMode === 'firebase'
                ? `Connected to Firebase Project: ${existing?.projectId}`
                : 'Currently running in Local Live Sync (Demo Mode). Connect a Firebase project below or via .env to sync across devices.'}
            </span>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Firebase API Key *
              </label>
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Project ID *
                </label>
                <input
                  type="text"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  placeholder="urselpj-kpi-prod"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Auth Domain
                </label>
                <input
                  type="text"
                  value={authDomain}
                  onChange={(e) => setAuthDomain(e.target.value)}
                  placeholder="project-id.firebaseapp.com"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                App ID *
              </label>
              <input
                type="text"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="1:1234567890:web:abcdef123456"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0052CC]"
              />
            </div>

            {statusMsg && (
              <div
                className={`flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold ${
                  statusMsg.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {statusMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{statusMsg.text}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2">
              {syncMode === 'firebase' ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="px-3.5 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 cursor-pointer"
                >
                  Disconnect Cloud
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Collection: <code className="font-mono text-slate-600">urselpj_daily_records</code>
                </span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#0052CC] hover:bg-[#003D99] rounded-lg shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Connecting...' : 'Save & Connect Firestore'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
