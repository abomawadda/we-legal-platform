import React, { useMemo } from 'react';
import { ShieldAlert, Pencil, History } from 'lucide-react';
import type { AuditLogRecord, LegalCase } from '../types/legal';
import { computeLiveAudits } from '../utils/legalHelpers';

interface AuditTabProps {
  cases: LegalCase[];
  auditLogs: AuditLogRecord[];
  isHQ: boolean;
  canWrite: boolean;
  onFixCase: (c: LegalCase) => void;
}

export const AuditTab: React.FC<AuditTabProps> = ({ cases, auditLogs, isHQ, canWrite, onFixCase }) => {
  const flagged = useMemo(() => computeLiveAudits(cases), [cases]);

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 flex gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
        <span>فحص لحظي لجودة البيانات (أرقام وسنوات مفقودة، تواريخ شاذة، تكرار محتمل).</span>
      </div>

      <div className="bg-white border border-purple-100 rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-xs">
          <thead className="bg-rose-800 text-white">
            <tr>
              <th className="py-3 px-3 text-center">الكود</th>
              <th className="py-3 px-3 text-right">الإدارة</th>
              <th className="py-3 px-3 text-center">الرقم / السنة</th>
              <th className="py-3 px-3 text-right">الملاحظات</th>
              {canWrite && <th className="py-3 px-3 text-center">تصحيح</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-rose-50">
            {flagged.length === 0 ? (
              <tr><td colSpan={5} className="py-10 text-center text-emerald-700 font-extrabold">جميع السجلات سليمة وخالية من أخطاء الجودة</td></tr>
            ) : (
              flagged.map(({ caseObj: c, issues }) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-3 text-center font-extrabold text-we-800">{c.case_code}</td>
                  <td className="py-2.5 px-3 font-semibold">{c.department?.name_ar}</td>
                  <td className="py-2.5 px-3 text-center">{c.case_no || 'مفقود'} / {c.case_year || 'مفقود'}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-1">
                      {issues.map((i, idx) => <span key={idx} className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[11px]">{i}</span>)}
                    </div>
                  </td>
                  {canWrite && (
                    <td className="py-2.5 px-3 text-center">
                      <button onClick={() => onFixCase(c)} className="px-3 py-1 rounded-lg bg-we-800 text-white font-bold inline-flex items-center gap-1">
                        <Pencil className="w-3 h-3" /><span>تصحيح</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isHQ && (
        <div className="bg-white border border-purple-100 rounded-2xl p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-extrabold text-we-800 flex items-center gap-2"><History className="w-4 h-4" /><span>سجل التدقيق الإلكتروني (آخر 100 حركة)</span></h3>
          <table className="w-full text-xs">
            <thead className="bg-slate-800 text-white">
              <tr><th className="p-2">الوقت</th><th className="p-2">الجدول</th><th className="p-2">الحركة</th><th className="p-2">السجل</th></tr>
            </thead>
            <tbody className="divide-y">
              {auditLogs.map((l) => (
                <tr key={l.id}><td className="p-2 text-center">{new Date(l.changed_at).toLocaleString('ar-EG')}</td><td className="p-2 text-center font-mono">{l.table_name}</td><td className="p-2 text-center font-bold">{l.action}</td><td className="p-2 text-center font-mono text-[11px]">{l.record_id}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
