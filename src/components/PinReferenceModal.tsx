import React, { useState } from 'react';
import { KeyRound, X, Copy, Check, ShieldCheck, ClipboardCheck } from 'lucide-react';
import { OUTLETS, REGIONAL_MASTER_PIN } from '../types/kpi';

interface PinReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PinReferenceModal: React.FC<PinReferenceModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const buildSopText = () => {
    const pinLines = OUTLETS.map((o, idx) => `${idx + 1}. ${o.name} — PIN: *${o.pin}*`);
    return [
      `📋 *URSELPJ DAILY SALES & KPI CAPTURE — OFFICIAL PIN & SOP*`,
      `🌐 *App Link:* https://urselpj-daily-kpi-tracker.vercel.app/`,
      ``,
      `🔑 *OUTLET 4-DIGIT PIN LIST (9 OUTLETS)*`,
      ...pinLines,
      `★ *Regional Admin / State Head (All 9 Outlets):* *${REGIONAL_MASTER_PIN}*`,
      ``,
      `📌 *DAILY STORE SOP*`,
      `1️⃣ *Morning:* Outlet Manager logs in with Outlet PIN → taps *Copy Yesterday's Target* (or *Target Setup Mode*) to set daily targets.`,
      `2️⃣ *Throughout the Day:* Enter your *Staff Name* tag for auto-filled Audit Trail → tap *+1* immediately after closing each sale or customer walk-in.`,
      `3️⃣ *End of Day (EOD):* Tap *Declare End-of-Day Sales* to lock figures → download *Official Report Card (PNG)* or *Copy WhatsApp Report* to post in the URSELPJ Management group.`,
    ].join('\n');
  };

  const handleCopySop = async () => {
    const text = buildSopText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B1F3A] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#FF6B00]" />
            <div>
              <h2 className="text-base font-bold">URSELPJ Outlet PINs &amp; Daily SOP</h2>
              <p className="text-xs text-slate-300">
                Official 4-digit access codes for all 9 Selangor &amp; PJ outlets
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
          {/* Regional Master PIN Banner */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0052CC]" />
              <div>
                <p className="text-xs font-extrabold text-[#0B1F3A]">
                  Regional Admin / State Head
                </p>
                <p className="text-[11px] text-slate-500">
                  Unlocks all 9 outlets + Regional Summary edits
                </p>
              </div>
            </div>
            <span className="font-mono text-base font-extrabold px-3 py-1 rounded-lg bg-[#FF6B00] text-white shadow-xs">
              {REGIONAL_MASTER_PIN}
            </span>
          </div>

          {/* 9-Outlet PIN Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 text-[11px] font-extrabold uppercase tracking-wider">
                  <th className="py-2 px-3 text-left">#</th>
                  <th className="py-2 px-3 text-left">Outlet Name</th>
                  <th className="py-2 px-3 text-right">4-Digit PIN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {OUTLETS.map((outlet, index) => (
                  <tr key={outlet.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 text-xs font-mono text-slate-400">{index + 1}</td>
                    <td className="py-2 px-3 text-xs sm:text-sm font-semibold text-slate-800">
                      {outlet.name}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span className="font-mono text-xs sm:text-sm font-extrabold text-[#0052CC] bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-md">
                        {outlet.pin}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Daily SOP Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs text-slate-700">
            <p className="font-extrabold text-[#0B1F3A] flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
              Quick Store SOP &amp; Auto-Fill Audit
            </p>
            <p>
              <strong>1. Morning Setup:</strong> Tap <em>Copy Yesterday&apos;s Target</em> or{' '}
              <em>Target Setup Mode</em> to populate daily targets.
            </p>
            <p>
              <strong>2. Live Sales Capture:</strong> Enter your <em>Staff Name</em> once (saved
              automatically for every timestamped Audit Trail entry) and tap <strong>+1</strong>{' '}
              after each sale/walk-in.
            </p>
            <p>
              <strong>3. End-of-Day:</strong> Tap <em>Declare End-of-Day Sales</em> to lock figures
              in Cloud Firestore, then share the <em>Official Report Card (PNG)</em> or{' '}
              <em>WhatsApp Report</em>.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopySop}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0052CC] hover:bg-[#003D99] text-white'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied PINs & SOP!' : 'Copy PIN Table & SOP for WhatsApp'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
