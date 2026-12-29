import { Calendar } from 'lucide-react';

export type DatePreset = 'all' | 'today' | 'week' | 'month' | 'year' | 'custom';

export interface DateRangeValue {
  preset: DatePreset;
  from: string;
  to: string;
}

export const DEFAULT_DATE_RANGE: DateRangeValue = {
  preset: 'all',
  from: '',
  to: '',
};

const PRESET_OPTIONS: Array<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export function isDateInRange(
  isoDate: string | null | undefined,
  range: DateRangeValue
): boolean {
  if (range.preset === 'all') return true;
  if (!isoDate) return false;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (range.preset === 'today') {
    return target >= startOfToday && target <= endOfToday;
  }

  if (range.preset === 'week') {
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - diffToMonday);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);
    return target >= startOfWeek && target <= endOfWeek;
  }

  if (range.preset === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return target >= startOfMonth && target <= endOfMonth;
  }

  if (range.preset === 'year') {
    const startOfYear = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const endOfYear = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    return target >= startOfYear && target <= endOfYear;
  }

  // Custom range
  if (range.from) {
    const fromDate = new Date(`${range.from}T00:00:00`);
    if (target < fromDate) return false;
  }
  if (range.to) {
    const toDate = new Date(`${range.to}T23:59:59.999`);
    if (target > toDate) return false;
  }
  return true;
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
}

export function DateRangeFilter({ value, onChange }: DateRangeFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-muted">
        <Calendar className="h-3.5 w-3.5 text-teal-deep" />
        <span>Period:</span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range filter">
        {PRESET_OPTIONS.map((opt) => {
          const active = value.preset === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                onChange({
                  preset: opt.value,
                  from: opt.value === 'custom' ? value.from : '',
                  to: opt.value === 'custom' ? value.to : '',
                })
              }
              aria-pressed={active}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'bg-teal-deep text-white shadow-sm'
                  : 'border border-surface-gray bg-white text-teal-dark hover:bg-cream-light'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {value.preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Start date"
            value={value.from}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="input-field h-8 w-auto py-1 text-xs"
          />
          <span className="text-xs text-teal-muted">to</span>
          <input
            type="date"
            aria-label="End date"
            value={value.to}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="input-field h-8 w-auto py-1 text-xs"
          />
        </div>
      )}
    </div>
  );
}
