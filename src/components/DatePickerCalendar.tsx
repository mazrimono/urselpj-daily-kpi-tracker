import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  formatDisplayDate,
  getTodayDateKey,
  getYesterdayDateKey,
  shiftDateKey,
} from '../lib/dateUtils';

interface DatePickerCalendarProps {
  dateKey: string;
  onChangeDate: (dateKey: string) => void;
  align?: 'left' | 'right';
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const DatePickerCalendar: React.FC<DatePickerCalendarProps> = ({
  dateKey,
  onChangeDate,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [selYear, selMonth] = dateKey.split('-').map(Number);
  const [viewYear, setViewYear] = useState<number>(selYear || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>((selMonth || 1) - 1); // 0-indexed

  // Sync calendar view month whenever external dateKey changes
  useEffect(() => {
    const [y, m] = dateKey.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [dateKey]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey(todayKey);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const nextKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChangeDate(nextKey);
    setOpen(false);
  };

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div ref={containerRef} className="relative inline-block">
      {/* Date Pill Bar */}
      <div className="flex items-center bg-slate-50 border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => onChangeDate(shiftDateKey(dateKey, -1))}
          aria-label="Previous day"
          className="px-2.5 py-2 hover:bg-slate-200/70 text-slate-600 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Open full calendar"
          className={`flex items-center gap-1.5 px-3 py-2 transition-colors cursor-pointer ${
            open ? 'bg-blue-50 text-[#0052CC]' : 'hover:bg-slate-100 text-slate-900'
          }`}
        >
          <Calendar className="w-4 h-4 text-[#FF6B00] shrink-0" />
          <span className="font-mono text-sm font-bold tabular-nums">
            {formatDisplayDate(dateKey)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeDate(shiftDateKey(dateKey, 1))}
          aria-label="Next day"
          className="px-2.5 py-2 hover:bg-slate-200/70 text-slate-600 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Full Interactive Calendar Popover */}
      {open && (
        <div
          className={`absolute z-50 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-pop-in ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Calendar Header (Month / Year Switcher) */}
          <div className="bg-[#0B1F3A] text-white px-3.5 py-3 flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg hover:bg-white/15 text-blue-100 hover:text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select month"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold rounded-lg px-2 py-1 focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx} className="text-slate-900">
                    {m}
                  </option>
                ))}
              </select>

              <select
                aria-label="Select year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="bg-white/10 hover:bg-white/20 text-white text-xs font-mono font-extrabold rounded-lg px-2 py-1 focus:outline-none cursor-pointer"
              >
                {[viewYear - 2, viewYear - 1, viewYear, viewYear + 1, viewYear + 2].map((yr) => (
                  <option key={yr} value={yr} className="text-slate-900">
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg hover:bg-white/15 text-blue-100 hover:text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 px-3 pt-3 pb-1 text-center">
            {WEEKDAYS.map((day, idx) => (
              <span
                key={day}
                className={`text-[11px] font-extrabold uppercase ${
                  idx === 0 || idx === 6 ? 'text-[#FF6B00]' : 'text-slate-400'
                }`}
              >
                {day}
              </span>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 px-3 pb-3">
            {cells.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const cellKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isSelected = cellKey === dateKey;
              const isToday = cellKey === todayKey;
              const isWeekend = idx % 7 === 0 || idx % 7 === 6;

              return (
                <button
                  key={cellKey}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`h-9 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer tabular-nums flex items-center justify-center ${
                    isSelected
                      ? 'bg-[#0052CC] text-white shadow-sm scale-105 font-extrabold'
                      : isToday
                        ? 'bg-orange-50 text-[#E05A00] ring-2 ring-[#FF6B00] font-extrabold hover:bg-orange-100'
                        : isWeekend
                          ? 'text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-[#0052CC]'
                          : 'text-slate-800 hover:bg-blue-50 hover:text-[#0052CC]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Quick Shortcuts Footer */}
          <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onChangeDate(todayKey);
                  setOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#FF6B00] hover:bg-[#E05A00] text-white transition-colors cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeDate(yesterdayKey);
                  setOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-colors cursor-pointer"
              >
                Yesterday
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
