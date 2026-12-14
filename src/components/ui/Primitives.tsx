import React from 'react';
import { Inbox } from 'lucide-react';

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="py-12 px-6 text-center flex flex-col items-center justify-center gap-2.5">
    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
      <Inbox className="w-5 h-5" />
    </div>
    <div className="text-sm font-bold text-slate-700">{title}</div>
    {description && <p className="text-xs text-slate-500 max-w-md">{description}</p>}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  accent?: 'navy' | 'purple' | 'emerald' | 'rose' | 'amber' | 'slate';
  onClick?: () => void;
}> = ({ label, value, sub, accent = 'navy', onClick }) => {
  const accentMap = {
    navy: 'border-r-[#0F172A] text-[#0F172A]',
    purple: 'border-r-[#5C2D91] text-[#5C2D91]',
    emerald: 'border-r-emerald-600 text-emerald-700',
    rose: 'border-r-rose-600 text-rose-700',
    amber: 'border-r-amber-500 text-amber-700',
    slate: 'border-r-slate-500 text-slate-700',
  };

  return (
    <div
      onClick={onClick}
      className={`ent-card p-4 border-r-[3px] transition ${accentMap[accent]} ${
        onClick ? 'cursor-pointer hover:border-slate-300 hover:bg-slate-50/70' : ''
      }`}
    >
      <div className="text-[11px] font-semibold text-slate-500">{label}</div>
      <div className="text-2xl font-bold mt-1.5 tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-1 truncate">{sub}</div>}
    </div>
  );
};
