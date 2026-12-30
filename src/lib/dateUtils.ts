export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function shiftDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function formatDisplayDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

export function formatTimeNow(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTimestampReadable(iso: string | null): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso);
    const d = String(dt.getDate()).padStart(2, '0');
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const y = dt.getFullYear();
    const h = String(dt.getHours()).padStart(2, '0');
    const mi = String(dt.getMinutes()).padStart(2, '0');
    return `${d}/${mo}/${y} ${h}:${mi}`;
  } catch {
    return iso;
  }
}

export function getMonthKeyFromDate(dateKey: string): string {
  return dateKey.slice(0, 7); // YYYY-MM
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 31;
  return new Date(y, m, 0).getDate();
}

export function getMonthDateKeys(monthKey: string): string[] {
  const days = getDaysInMonth(monthKey);
  const keys: string[] = [];
  for (let d = 1; d <= days; d++) {
    keys.push(`${monthKey}-${String(d).padStart(2, '0')}`);
  }
  return keys;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1 + deltaMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-MY', { month: 'long', year: 'numeric' });
}

export function isLastDayOfMonth(dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return false;
  const days = getDaysInMonth(`${y}-${String(m).padStart(2, '0')}`);
  return d === days;
}

export function getNextMonthLabel(monthKey: string): string {
  return formatMonthLabel(shiftMonthKey(monthKey, 1));
}

export function formatShortWeekday(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-MY', { weekday: 'short' });
}

export function isMondayDateKey(dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 1;
}

/** Outlets closed on Saturdays (in addition to all 9 outlets being closed on Sundays). */
export const SAT_CLOSED_OUTLET_IDS = new Set([
  'kuala-kubu-bharu',
  'banting',
  'kuala-selangor',
]);

/**
 * Returns true if the given outlet is scheduled closed on `dateKey`:
 * - Every Sunday (day 0): ALL 9 outlets
 * - Every Saturday (day 6): Kuala Kubu Bharu, Banting, and Kuala Selangor
 */
export function isOutletClosedDay(outletId: string, dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dow = new Date(y, m - 1, d).getDay();
  if (dow === 0) return true; // Sunday — all outlets closed
  if (dow === 6 && SAT_CLOSED_OUTLET_IDS.has(outletId)) return true; // Saturday — 3 outlets closed
  return false;
}
