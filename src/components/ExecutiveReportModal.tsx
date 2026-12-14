import React, { useMemo, useState } from 'react';
import { Printer, X, FileSpreadsheet } from 'lucide-react';
import type {
  ExecutionRecord,
  JudgmentRecord,
  LegalCase,
  LookupsBundle,
  UserProfile,
} from '../types/legal';
import { exportExecutiveWorkbook, fmtMoney } from '../utils/legalHelpers';
import { WeLogo } from './WeLogo';

interface ExecutiveReportModalProps {
  open: boolean;
  scopeLabel: string;
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
  profiles: UserProfile[];
  lookups: LookupsBundle;
  onClose: () => void;
}

export const ExecutiveReportModal: React.FC<ExecutiveReportModalProps> = ({
  open,
  scopeLabel,
  cases,
  judgments,
  executions,
  profiles,
  lookups,
  onClose,
}) => {
  const [periodTitle, setPeriodTitle] = useState('التقرير التنفيذي الشهري');

  const report = useMemo(() => {
    const totalCases = cases.length;
    const against = cases.filter((c) => c.company_role.includes('ضد الشركة')).length;
    const byCo = cases.filter((c) => c.company_role.includes('من الشركة')).length;
    const reserved = cases.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length;
    const supreme = cases.filter(
      (c) => c.degree?.name_ar === 'نقض' || c.degree?.name_ar === 'إدارية عليا'
    ).length;
    const totalClaims = cases.reduce((s, c) => s + (Number(c.claim_amount) || 0), 0);

    const won = judgments.filter((j) => j.outcome === 'لصالح الشركة').length;
    const lost = judgments.filter((j) => j.outcome === 'ضد الشركة').length;
    const winRate = judgments.length > 0 ? ((won / judgments.length) * 100).toFixed(1) : '0.0';

    const creditExecs = executions.filter((e) => e.execution_direction === 'تحصيل لصالح الشركة');
    const totalDue = creditExecs.reduce((s, e) => s + Number(e.total_due_amount || 0), 0);
    const totalCollected = creditExecs.reduce((s, e) => s + Number(e.collected_amount || 0), 0);
    const totalRemaining = creditExecs.reduce((s, e) => s + Number(e.remaining_amount || 0), 0);
    const collectionRate = totalDue > 0 ? ((totalCollected / totalDue) * 100).toFixed(1) : '0.0';

    const deptBreakdown = lookups.departments
      .map((d) => {
        const sub = cases.filter((c) => c.department_id === d.id);
        const subExec = creditExecs.filter((e) => e.case?.department?.name_ar === d.name_ar);
        return {
          name: d.name_ar,
          total: sub.length,
          against: sub.filter((c) => c.company_role.includes('ضد الشركة')).length,
          byCo: sub.filter((c) => c.company_role.includes('من الشركة')).length,
          reserved: sub.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length,
          claims: sub.reduce((s, c) => s + (Number(c.claim_amount) || 0), 0),
          collected: subExec.reduce((s, e) => s + Number(e.collected_amount || 0), 0),
        };
      })
      .filter((r) => r.total > 0 || r.collected > 0)
      .sort((a, b) => b.total - a.total);

    const lawyerTop = profiles
      .map((p) => {
        const mine = cases.filter((c) => c.assigned_lawyer_id === p.id);
        return {
          name: p.full_name,
          dept: p.department?.name_ar || 'القطاع العام',
          total: mine.length,
          reserved: mine.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length,
        };
      })
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    return {
      totalCases,
      against,
      byCo,
      reserved,
      supreme,
      totalClaims,
      won,
      lost,
      winRate,
      totalDue,
      totalCollected,
      totalRemaining,
      collectionRate,
      deptBreakdown,
      lawyerTop,
    };
  }, [cases, judgments, executions, profiles, lookups.departments]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-we-800 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-3">
            <h3 className="font-extrabold text-sm">التقرير التنفيذي الشامل لقطاع الشئون القانونية (A4)</h3>
            <select
              value={periodTitle}
              onChange={(e) => setPeriodTitle(e.target.value)}
              className="bg-white/15 border border-white/25 text-white text-xs font-bold rounded-lg px-2.5 py-1"
            >
              <option className="text-slate-900" value="التقرير التنفيذي الشهري">تقرير شهري</option>
              <option className="text-slate-900" value="التقرير التنفيذي الربع سنوي">تقرير ربع سنوي</option>
              <option className="text-slate-900" value="التقرير التنفيذي السنوي">تقرير سنوي</option>
              <option className="text-slate-900" value="تقرير الموقف القانوني الشامل">تقرير موقف شامل</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportExecutiveWorkbook({ scopeLabel, cases, judgments, executions })}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>حزمة Excel (4 شيتات)</span>
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white text-we-800 px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة A4</span>
            </button>
            <button onClick={onClose}><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div id="printArea" className="p-6 overflow-y-auto bg-white text-xs space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between border-b-2 border-we-800 pb-4">
            <div className="flex items-center gap-3">
              <WeLogo size="md" />
              <div>
                <h1 className="text-base font-extrabold text-we-900">
                  الشركة المصرية للاتصالات (WE) — قطاع الشئون القانونية
                </h1>
                <p className="text-xs font-bold text-we-700 mt-0.5">
                  {periodTitle} | النطاق: {scopeLabel}
                </p>
              </div>
            </div>
            <div className="text-left text-[11px] text-slate-600">
              <div>تاريخ الإصدار: <strong>{new Date().toLocaleDateString('ar-EG')}</strong></div>
              <div>إصدار المنظومة: <strong>WE Legal v3.0</strong></div>
            </div>
          </div>

          {/* Section 1: Litigation & Financial Summary */}
          <div className="space-y-2">
            <h2 className="font-extrabold text-we-900 text-sm border-r-4 border-we-800 pr-2">
              أولًا: مؤشرات الأداء التنفيذية (KPIs)
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <div className="border border-purple-200 rounded-xl p-3 bg-we-50/50">
                <div className="text-[11px] text-slate-500 font-bold">الموقف القضائي</div>
                <div className="text-lg font-extrabold text-we-900 mt-0.5">{report.totalCases} قضية</div>
                <div className="text-[11px] text-slate-600">ضد الشركة: {report.against} | من الشركة: {report.byCo}</div>
                <div className="text-[11px] text-rose-700 font-bold">محجوزة للحكم: {report.reserved} | نقض/عليا: {report.supreme}</div>
              </div>
              <div className="border border-purple-200 rounded-xl p-3 bg-emerald-50/40">
                <div className="text-[11px] text-slate-500 font-bold">مؤشر الأحكام والكسب</div>
                <div className="text-lg font-extrabold text-emerald-800 mt-0.5">{report.winRate}% معدل الكسب</div>
                <div className="text-[11px] text-slate-600">إجمالي الأحكام: {judgments.length}</div>
                <div className="text-[11px] text-slate-600">لصالح الشركة: {report.won} | ضد الشركة: {report.lost}</div>
              </div>
              <div className="border border-purple-200 rounded-xl p-3 bg-indigo-50/40">
                <div className="text-[11px] text-slate-500 font-bold">تنفيذ الأحكام وتحصيل المديونيات</div>
                <div className="text-lg font-extrabold text-indigo-800 mt-0.5">{report.collectionRate}% نسبة التحصيل</div>
                <div className="text-[11px] text-slate-600">المستحق: {fmtMoney(report.totalDue)} ج.م</div>
                <div className="text-[11px] text-emerald-700 font-bold">المحصل: {fmtMoney(report.totalCollected)} ج.م</div>
              </div>
            </div>
            <div className="bg-we-50 border border-purple-200 rounded-xl px-4 py-2 flex justify-between font-bold text-we-900">
              <span>إجمالي المطالبات المالية المرصودة بالقضايا:</span>
              <span>{fmtMoney(report.totalClaims)} جنيه مصري</span>
            </div>
          </div>

          {/* Section 2: Departments Breakdown */}
          {report.deptBreakdown.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-extrabold text-we-900 text-sm border-r-4 border-we-800 pr-2">
                ثانيًا: الموقف التفصيلي للإدارات القانونية
              </h2>
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="border border-purple-300 p-1.5 text-right">الإدارة القانونية</th>
                    <th className="border border-purple-300 p-1.5">الإجمالي</th>
                    <th className="border border-purple-300 p-1.5">ضد الشركة</th>
                    <th className="border border-purple-300 p-1.5">من الشركة</th>
                    <th className="border border-purple-300 p-1.5">محجوزة للحكم</th>
                    <th className="border border-purple-300 p-1.5">المطالبات (ج.م)</th>
                    <th className="border border-purple-300 p-1.5">المحصل بالتنفيذ (ج.م)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.deptBreakdown.map((r) => (
                    <tr key={r.name}>
                      <td className="border border-purple-200 p-1.5 font-bold">{r.name}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-extrabold">{r.total}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{r.against}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{r.byCo}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold text-rose-700">{r.reserved}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{fmtMoney(r.claims)}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold text-emerald-700">{fmtMoney(r.collected)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Section 3: Top Lawyers Workload */}
          {report.lawyerTop.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-extrabold text-we-900 text-sm border-r-4 border-we-800 pr-2">
                ثالثًا: توزيع أعباء القضايا على المحامين
              </h2>
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="border border-slate-400 p-1.5 text-right">المحامي</th>
                    <th className="border border-slate-400 p-1.5">الإدارة</th>
                    <th className="border border-slate-400 p-1.5">القضايا المسندة</th>
                    <th className="border border-slate-400 p-1.5">محجوزة للحكم</th>
                  </tr>
                </thead>
                <tbody>
                  {report.lawyerTop.map((l) => (
                    <tr key={l.name}>
                      <td className="border border-slate-200 p-1.5 font-bold">{l.name}</td>
                      <td className="border border-slate-200 p-1.5 text-center">{l.dept}</td>
                      <td className="border border-slate-200 p-1.5 text-center font-extrabold">{l.total}</td>
                      <td className="border border-slate-200 p-1.5 text-center">{l.reserved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Official Signature Footer */}
          <div className="pt-8 grid grid-cols-3 gap-4 text-center text-[11px] font-bold text-slate-700 border-t border-purple-100">
            <div>
              <div>رئيس قسم تنفيذ الأحكام والمديونيات</div>
              <div className="mt-5">....................................</div>
            </div>
            <div>
              <div>مدير عام الشئون القانونية</div>
              <div className="mt-5">....................................</div>
            </div>
            <div>
              <div>يعتمد / رئيس قطاع الشئون القانونية</div>
              <div className="mt-5">....................................</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
