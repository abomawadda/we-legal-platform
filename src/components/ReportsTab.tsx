import React, { useMemo, useState } from 'react';
import { Printer, FileSpreadsheet, BarChart3, Calendar } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import type {
  ExecutionRecord,
  JudgmentRecord,
  LegalCase,
  LookupsBundle,
  UserProfile,
} from '../types/legal';
import { exportExecutiveWorkbook, fmtMoney } from '../utils/legalHelpers';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface ReportsTabProps {
  scopeLabel: string;
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
  profiles: UserProfile[];
  lookups: LookupsBundle;
  onOpenCase: (c: LegalCase) => void;
  onOpenExecutiveModal: () => void;
}

type ReportId =
  | 'by_status'
  | 'by_type'
  | 'by_court'
  | 'hearings_range'
  | 'judgments'
  | 'executions'
  | 'lawyers';

const REPORT_DEFS: Array<{ id: ReportId; title: string; desc: string }> = [
  { id: 'by_status', title: 'تقرير القضايا حسب الحالة الإجرائية', desc: 'توزيع القضايا والمطالبات المالية وفق كل حالة' },
  { id: 'by_type', title: 'تقرير القضايا حسب النوع', desc: 'عمالي، مدني، قضاء إداري، اقتصادي، تجاري، جنح' },
  { id: 'by_court', title: 'تقرير القضايا حسب المحكمة', desc: 'أكثر المحاكم تداولًا وحجم المطالبات بكل محكمة' },
  { id: 'hearings_range', title: 'تقرير الجلسات خلال فترة زمنية', desc: 'رول الجلسات المجدولة بين تاريخين محددين' },
  { id: 'judgments', title: 'تقرير الأحكام ومعدلات الكسب', desc: 'تحليل نتائج الأحكام ومواعيد الطعن الحتمية' },
  { id: 'executions', title: 'تقرير تنفيذ الأحكام وتحصيل المديونيات', desc: 'المستحق مقابل المحصل ونسب الإنجاز KPIs' },
  { id: 'lawyers', title: 'تقرير أعباء وأداء المحامين', desc: 'توزيع الملفات والمطالبات على المحامين' },
];

export const ReportsTab: React.FC<ReportsTabProps> = ({
  scopeLabel,
  cases,
  judgments,
  executions,
  profiles,
  lookups,
  onOpenCase,
  onOpenExecutiveModal,
}) => {
  const [activeReport, setActiveReport] = useState<ReportId>('by_status');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const groupedRows = useMemo(() => {
    if (activeReport === 'by_status') {
      return lookups.statuses
        .map((st) => {
          const sub = cases.filter((c) => c.status_id === st.id);
          return {
            label: st.name_ar,
            count: sub.length,
            money: sub.reduce((s, c) => s + Number(c.claim_amount || 0), 0),
          };
        })
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count);
    }
    if (activeReport === 'by_type') {
      return lookups.caseTypes
        .map((t) => {
          const sub = cases.filter((c) => c.case_type_id === t.id);
          return {
            label: t.name_ar,
            count: sub.length,
            money: sub.reduce((s, c) => s + Number(c.claim_amount || 0), 0),
          };
        })
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count);
    }
    if (activeReport === 'by_court') {
      const map = new Map<string, { count: number; money: number }>();
      cases.forEach((c) => {
        const k = c.court?.name_ar || 'غير محدد';
        const cur = map.get(k) || { count: 0, money: 0 };
        cur.count += 1;
        cur.money += Number(c.claim_amount || 0);
        map.set(k, cur);
      });
      return Array.from(map.entries())
        .map(([label, v]) => ({ label, count: v.count, money: v.money }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);
    }
    if (activeReport === 'lawyers') {
      return profiles
        .map((p) => {
          const sub = cases.filter((c) => c.assigned_lawyer_id === p.id);
          return {
            label: p.full_name,
            count: sub.length,
            money: sub.reduce((s, c) => s + Number(c.claim_amount || 0), 0),
          };
        })
        .sort((a, b) => b.count - a.count);
    }
    return [];
  }, [activeReport, cases, lookups, profiles]);

  const hearingsInRange = useMemo(() => {
    return cases
      .filter((c) => {
        if (!c.next_session_date) return false;
        if (fromDate && c.next_session_date < fromDate) return false;
        if (toDate && c.next_session_date > toDate) return false;
        return true;
      })
      .sort((a, b) => (a.next_session_date ?? '').localeCompare(b.next_session_date ?? ''));
  }, [cases, fromDate, toDate]);

  const currentDef = REPORT_DEFS.find((r) => r.id === activeReport)!;

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="ent-card p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeReport}
            onChange={(e) => setActiveReport(e.target.value as ReportId)}
            className="ent-select font-bold text-slate-900 min-w-[260px]"
          >
            {REPORT_DEFS.map((r) => (
              <option key={r.id} value={r.id}>{r.title}</option>
            ))}
          </select>

          {activeReport === 'hearings_range' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <ModernDatePicker value={fromDate} onChange={setFromDate} placeholder="من تاريخ..." />
              </div>
              <div className="w-40">
                <ModernDatePicker value={toDate} onChange={setToDate} placeholder="إلى تاريخ..." />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={onOpenExecutiveModal} className="ent-btn-secondary">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>التقرير التنفيذي الشامل</span>
          </button>
          <button
            onClick={() => exportExecutiveWorkbook({ scopeLabel, cases, judgments, executions })}
            className="ent-btn-brand"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>تصدير Excel (4 شيتات)</span>
          </button>
          <button onClick={() => window.print()} className="ent-btn-primary">
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة التقرير A4</span>
          </button>
        </div>
      </div>

      {/* Printable Report Surface */}
      <div id="printArea" className="ent-card p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between border-b-2 border-[#0F172A] pb-4">
          <div className="flex items-center gap-3">
            <WeLogo size="md" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{currentDef.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                النطاق: {scopeLabel} | {currentDef.desc}
              </p>
            </div>
          </div>
          <div className="text-left text-[11px] text-slate-500 tabular-nums">
            <div>تاريخ التقرير: <strong>{new Date().toLocaleDateString('ar-EG')}</strong></div>
            <div>إجمالي القضايا بالنطاق: <strong>{cases.length}</strong></div>
          </div>
        </div>

        {/* Chart + Table for Grouped Reports */}
        {['by_status', 'by_type', 'by_court', 'lawyers'].includes(activeReport) && (
          <div className="space-y-5">
            {groupedRows.length > 0 && (
              <div className="h-64 no-print">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={groupedRows.slice(0, 12)} margin={{ top: 10, right: 10, left: 0, bottom: 25 }}>
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="عدد القضايا" fill="#0F172A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
              <thead className="ent-table-head">
                <tr>
                  <th className="p-2.5 text-right">البند / التصنيف</th>
                  <th className="p-2.5 text-center">عدد القضايا</th>
                  <th className="p-2.5 text-center">النسبة %</th>
                  <th className="p-2.5 text-center">إجمالي المطالبات (ج.م)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {groupedRows.map((r) => (
                  <tr key={r.label} className="hover:bg-slate-50">
                    <td className="p-2.5 font-bold text-slate-900">{r.label}</td>
                    <td className="p-2.5 text-center font-bold">{r.count}</td>
                    <td className="p-2.5 text-center text-slate-600">
                      {cases.length ? ((r.count / cases.length) * 100).toFixed(1) : '0.0'}%
                    </td>
                    <td className="p-2.5 text-center font-semibold">{fmtMoney(r.money)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Hearings Range Report */}
        {activeReport === 'hearings_range' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-slate-600 font-semibold">
              <Calendar className="w-4 h-4 text-[#5C2D91]" />
              <span>عدد الجلسات المطابقة للفترة: <strong>{hearingsInRange.length}</strong></span>
            </div>
            <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
              <thead className="ent-table-head">
                <tr>
                  <th className="p-2.5 text-center">تاريخ الجلسة</th>
                  <th className="p-2.5 text-center">الكود</th>
                  <th className="p-2.5 text-right">الإدارة</th>
                  <th className="p-2.5 text-right">المحكمة</th>
                  <th className="p-2.5 text-right">الخصم</th>
                  <th className="p-2.5 text-right">سبب التداول</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hearingsInRange.map((c) => (
                  <tr key={c.id} onClick={() => onOpenCase(c)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="p-2.5 text-center font-bold tabular-nums">{c.next_session_date}</td>
                    <td className="p-2.5 text-center font-bold text-[#5C2D91] tabular-nums">{c.case_code}</td>
                    <td className="p-2.5">{c.department?.name_ar}</td>
                    <td className="p-2.5">{c.court?.name_ar}</td>
                    <td className="p-2.5 font-semibold">{c.company_role.includes('ضد الشركة') ? c.plaintiff : c.defendant}</td>
                    <td className="p-2.5 text-slate-600">{c.current_reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Judgments Report */}
        {activeReport === 'judgments' && (
          <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
            <thead className="ent-table-head">
              <tr>
                <th className="p-2.5 text-center">القضية</th>
                <th className="p-2.5 text-center">تاريخ الحكم</th>
                <th className="p-2.5 text-center">النتيجة</th>
                <th className="p-2.5 text-right">المنطوق</th>
                <th className="p-2.5 text-center">المحكوم به</th>
                <th className="p-2.5 text-center">نهاية الطعن</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {judgments.map((j) => (
                <tr key={j.id}>
                  <td className="p-2.5 text-center font-bold">{j.case?.case_code}</td>
                  <td className="p-2.5 text-center">{j.judgment_date}</td>
                  <td className="p-2.5 text-center font-bold">{j.outcome}</td>
                  <td className="p-2.5">{j.ruling_text}</td>
                  <td className="p-2.5 text-center font-bold">{fmtMoney(j.awarded_amount)}</td>
                  <td className="p-2.5 text-center font-bold text-rose-700">{j.appeal_deadline}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Executions Report */}
        {activeReport === 'executions' && (
          <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
            <thead className="ent-table-head">
              <tr>
                <th className="p-2.5 text-center">رقم التنفيذ</th>
                <th className="p-2.5 text-center">القضية</th>
                <th className="p-2.5 text-right">الإجراء</th>
                <th className="p-2.5 text-center">المستحق</th>
                <th className="p-2.5 text-center">المحصل</th>
                <th className="p-2.5 text-center">المتبقي</th>
                <th className="p-2.5 text-center">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {executions.map((e) => (
                <tr key={e.id}>
                  <td className="p-2.5 text-center font-bold">{e.execution_file_no || '—'}</td>
                  <td className="p-2.5 text-center">{e.case?.case_code}</td>
                  <td className="p-2.5">{e.action_type}</td>
                  <td className="p-2.5 text-center">{fmtMoney(e.total_due_amount)}</td>
                  <td className="p-2.5 text-center font-bold text-emerald-700">{fmtMoney(e.collected_amount)}</td>
                  <td className="p-2.5 text-center font-bold text-rose-700">{fmtMoney(e.remaining_amount)}</td>
                  <td className="p-2.5 text-center">{e.execution_status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
