import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface ModernDatePickerProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const AR_DAYS = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmd(s: string): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const ModernDatePicker: React.FC<ModernDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'اختر التاريخ...',
  required = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseYmd(value), [value]);
  const initialRefDate = selected || new Date();
  const [viewYear, setViewYear] = useState(initialRefDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialRefDate.getMonth());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) {
      setViewYear(selected.getFullYear());
      setViewMonth(selected.getMonth());
    }
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    // Week starts on Saturday (Sat=0, Sun=1, ..., Fri=6)
    const startOffset = (first.getDay() + 1) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const grid: Array<Date | null> = [];
    for (let i = 0; i < startOffset; i++) grid.push(null);
    for (let d = 1; d <= daysInMonth; d++) grid.push(new Date(viewYear, viewMonth, d));
    return grid;
  }, [viewYear, viewMonth]);

  const todayYmd = toYmd(new Date());
  const yearsRange = useMemo(() => {
    const cy = new Date().getFullYear();
    const list: number[] = [];
    for (let y = cy + 6; y >= 2015; y--) list.push(y);
    return list;
  }, []);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const pickOffset = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    onChange(toYmd(d));
    setOpen(false);
  };

  const formattedDisplay = selected
    ? `${selected.getDate()} ${AR_MONTHS[selected.getMonth()]} ${selected.getFullYear()}`
    : '';

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {/* Hidden input to preserve native HTML5 required validation */}
      {required && (
        <input
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
          aria-hidden="true"
        />
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 border rounded-xl px-3 py-2 text-xs bg-white transition ${
          open
            ? 'border-we-600 ring-2 ring-we-500/25'
            : 'border-purple-200 hover:border-we-400'
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarIcon className="w-4 h-4 text-we-700 flex-shrink-0" />
          <span className={formattedDisplay ? 'font-bold text-slate-800' : 'text-slate-400'}>
            {formattedDisplay || placeholder}
          </span>
        </span>
        {value && (
          <span
            role="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="text-slate-400 hover:text-rose-600 p-0.5 rounded"
            title="مسح التاريخ"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute inset-x-4 bottom-4 sm:inset-x-auto sm:bottom-auto sm:top-full sm:right-0 sm:mt-1.5 z-[85] sm:w-72 bg-white border border-purple-200 rounded-2xl shadow-2xl p-3.5 space-y-3 animate-slide-up">
          {/* Header Navigation */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="p-1.5 rounded-lg bg-we-50 hover:bg-we-100 text-we-800"
              title="الشهر السابق"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 flex-1 justify-center">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-extrabold text-we-900 bg-we-50 rounded-lg px-2 py-1 border border-purple-100 focus:outline-none"
              >
                {AR_MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-extrabold text-we-900 bg-we-50 rounded-lg px-2 py-1 border border-purple-100 focus:outline-none"
              >
                {yearsRange.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="p-1.5 rounded-lg bg-we-50 hover:bg-we-100 text-we-800"
              title="الشهر التالي"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400">
            {AR_DAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {cells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const ymd = toYmd(cell);
              const isSelected = ymd === value;
              const isToday = ymd === todayYmd;
              const isWeekend = cell.getDay() === 5 || cell.getDay() === 6;

              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => {
                    onChange(ymd);
                    setOpen(false);
                  }}
                  className={`h-8 w-full rounded-xl font-bold transition flex items-center justify-center ${
                    isSelected
                      ? 'bg-[#5C2D91] text-white shadow-md scale-105'
                      : isToday
                      ? 'bg-purple-100 text-we-900 ring-1 ring-we-500'
                      : isWeekend
                      ? 'text-rose-600 hover:bg-rose-50'
                      : 'text-slate-700 hover:bg-we-50'
                  }`}
                >
                  {cell.getDate()}
                </button>
              );
            })}
          </div>

          {/* Quick Shortcuts */}
          <div className="pt-2 border-t border-purple-100 flex items-center justify-between gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => pickOffset(0)}
              className="px-2.5 py-1 rounded-lg bg-we-50 hover:bg-we-100 text-we-800 font-bold"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => pickOffset(7)}
              className="px-2.5 py-1 rounded-lg bg-we-50 hover:bg-we-100 text-we-800 font-bold"
            >
              + أسبوع
            </button>
            <button
              type="button"
              onClick={() => pickOffset(30)}
              className="px-2.5 py-1 rounded-lg bg-we-50 hover:bg-we-100 text-we-800 font-bold"
            >
              + شهر
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold"
            >
              مسح
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
