import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Delete, ChevronDown, ChevronUp, Building2, KeyRound } from 'lucide-react';
import { OUTLETS, REGIONAL_MASTER_PIN, type AuthSession } from '../types/kpi';

interface PinGateModalProps {
  onAuthenticated: (session: AuthSession) => void;
}

export const PinGateModal: React.FC<PinGateModalProps> = ({ onAuthenticated }) => {
  const [selectedScope, setSelectedScope] = useState<string>('kajang');
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [showHint, setShowHint] = useState<boolean>(false);

  const attemptLogin = (candidatePin: string, scope: string) => {
    if (candidatePin.length !== 4) return;

    if (scope === 'regional_admin') {
      if (candidatePin === REGIONAL_MASTER_PIN) {
        onAuthenticated({
          role: 'regional_admin',
          outletId: 'kajang',
          pin: candidatePin,
        });
        return;
      }
      setError('Invalid Regional Master PIN. Please enter the 4-digit State Head PIN.');
      setPin('');
      return;
    }

    const outlet = OUTLETS.find((o) => o.id === scope);
    if (outlet && outlet.pin === candidatePin) {
      onAuthenticated({
        role: 'outlet',
        outletId: outlet.id,
        pin: candidatePin,
      });
      return;
    }

    if (candidatePin === REGIONAL_MASTER_PIN) {
      setError(
        `Master PIN cannot be used here. Select "Regional Admin / State Head" in the dropdown, or enter the PIN for ${outlet?.name ?? 'this outlet'}.`
      );
      setPin('');
      return;
    }

    setError(`Incorrect PIN for ${outlet?.name ?? 'selected outlet'}.`);
    setPin('');
  };

  const handleDigit = (digit: string) => {
    setError('');
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => attemptLogin(next, selectedScope), 110);
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-screen bg-[#0B1F3A] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle geometric accent */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, #FF6B00 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-32 -left-24 w-[28rem] h-[28rem] rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #0052CC 0%, transparent 70%)' }}
      />

      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden relative z-10 animate-pop-in">
        {/* Top Brand Header */}
        <div className="bg-gradient-to-r from-[#0B1F3A] via-[#003D99] to-[#0052CC] px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B00] flex items-center justify-center shadow-md font-extrabold text-lg tracking-tight">
                U
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-blue-200">
                  Unifi Retail Selangor &amp; PJ
                </p>
                <h1 className="text-lg font-extrabold tracking-tight leading-tight">
                  URSELPJ Daily KPI System
                </h1>
              </div>
            </div>
            <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
              <Lock className="w-4 h-4 text-orange-300" />
            </div>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5">
          {/* Outlet Selector */}
          <div>
            <label
              htmlFor="pin-outlet-select"
              className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
            >
              Select Outlet / Access Level
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-[#0052CC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="pin-outlet-select"
                value={selectedScope}
                onChange={(e) => {
                  setSelectedScope(e.target.value);
                  setPin('');
                  setError('');
                }}
                className="w-full pl-10 pr-10 py-3 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052CC] focus:border-[#0052CC] appearance-none cursor-pointer"
              >
                <optgroup label="URSELPJ Outlets (9 Stores)">
                  {OUTLETS.map((outlet) => (
                    <option key={outlet.id} value={outlet.id}>
                      {outlet.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Regional Management">
                  <option value="regional_admin">
                    ★ Regional Admin / State Head (All 9 Outlets)
                  </option>
                </optgroup>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* 4-Digit PIN Display */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Enter 4-Digit Outlet PIN
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Tap keypad or type digits
              </span>
            </div>

            <div className="flex items-center justify-center gap-3.5 py-2">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`w-13 h-13 rounded-xl border-2 flex items-center justify-center transition-all duration-150 ${
                      filled
                        ? 'border-[#0052CC] bg-[#0052CC]/8 scale-105'
                        : error
                          ? 'border-red-300 bg-red-50/50'
                          : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full transition-all ${
                        filled ? 'bg-[#0052CC] scale-100' : 'bg-slate-200 scale-75'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {error && (
              <p className="text-center text-xs font-semibold text-red-600 mt-2 bg-red-50 border border-red-200 rounded-lg py-1.5 px-3">
                {error}
              </p>
            )}
          </div>

          {/* Touch-Friendly Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                id={`pin-key-${digit}`}
                onClick={() => handleDigit(digit)}
                className="h-13 rounded-xl bg-slate-50 hover:bg-blue-50 active:bg-[#0052CC] active:text-white border border-slate-200 text-xl font-bold text-slate-800 transition-colors cursor-pointer select-none shadow-xs"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              id="pin-key-clear"
              onClick={() => {
                setPin('');
                setError('');
              }}
              className="h-13 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600 transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              id="pin-key-0"
              onClick={() => handleDigit('0')}
              className="h-13 rounded-xl bg-slate-50 hover:bg-blue-50 active:bg-[#0052CC] active:text-white border border-slate-200 text-xl font-bold text-slate-800 transition-colors cursor-pointer select-none shadow-xs"
            >
              0
            </button>
            <button
              type="button"
              id="pin-key-backspace"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-13 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors cursor-pointer"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Collapsible Default PIN Reference */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-[#0052CC] transition-colors cursor-pointer py-1"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FF6B00]" />
                Default Outlet &amp; Master PIN Reference
              </span>
              {showHint ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showHint && (
              <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2 animate-pop-in">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                  <span className="font-bold text-[#0052CC] flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Regional State Head
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedScope('regional_admin');
                      setPin(REGIONAL_MASTER_PIN);
                      attemptLogin(REGIONAL_MASTER_PIN, 'regional_admin');
                    }}
                    className="font-mono font-bold bg-[#FF6B00]/15 text-[#E05A00] px-2 py-0.5 rounded hover:bg-[#FF6B00] hover:text-white transition-colors cursor-pointer"
                  >
                    9999
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {OUTLETS.map((o) => (
                    <div key={o.id} className="flex items-center justify-between">
                      <span className="text-slate-600 truncate pr-1">{o.shortName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedScope(o.id);
                          setPin(o.pin);
                          attemptLogin(o.pin, o.id);
                        }}
                        className="font-mono font-bold text-slate-800 hover:text-[#0052CC] cursor-pointer"
                      >
                        {o.pin}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-400 mt-5 text-center relative z-10">
        URSELPJ 9-Outlet Real-Time Daily Sales &amp; EOD KPI Capture
      </p>
    </div>
  );
};
