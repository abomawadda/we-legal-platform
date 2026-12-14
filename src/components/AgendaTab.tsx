import React, { useMemo, useState } from 'react';
import { CalendarPlus, Printer, X } from 'lucide-react';
import type { LegalCase, LookupsBundle } from '../types/legal';
import { classifyHearingDate } from '../utils/legalHelpers';
import { addHearingRecord } from '../services/legalService';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface AgendaTabProps {
  cases: LegalCase[];
  lookups: LookupsBundle;
  canWrite: boolean;
  userId?: string;
  onRefresh: () => Promise<void>;
}

type AgendaFilter = 'all' | 'urgent' | 'upcoming' | 'overdue' | 'anomaly';

export const AgendaTab: React.FC<AgendaTabProps> = ({ cases, lookups, canWrite, userId, onRefresh }) => {
  const { toast } = useFeedback();
  const [filter, setFilter] = useState<AgendaFilter>('all');
  const [printOpen, setPrintOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<LegalCase | null>(null);
  const [hearingDate, setHearingDate] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [statusId, setStatusId] = useState<number | ''>('');
  const [procedureSummary, setProcedureSummary] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const dated = useMemo(
    () =>
      cases
        .filter((c) => Boolean(c.next_session_date))
        .map((c) => ({ ...c, dateMeta: classifyHearingDate(c.next_session_date) }))
        .filter((c) => (filter === 'all' ? true : c.dateMeta.type === filter))
        .sort((a, b) => (a.next_session_date ?? '').localeCompare(b.next_session_date ?? '')),
    [cases, filter]
  );

  const openLog = (c: LegalCase) => {
    setSelectedCase(c);
    setHearingDate(c.next_session_date ?? new Date().toISOString().slice(0, 10));
    setNextDate('');
    setStatusId(c.status_id ?? '');
    setProcedureSummary(c.last_procedure ?? '');
    setReason(c.current_reason ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !hearingDate) return;
    setSaving(true);
    try {
      await addHearingRecord({
        case_id: selectedCase.id,
        hearing_date: hearingDate,
        next_hearing_date: nextDate || null,
        procedure_summary: procedureSummary.trim() || null,
        adjournment_reason: reason.trim() || null,
        status_id: statusId ? Number(statusId) : null,
        created_by: userId ?? null,
      });
      setSelectedCase(null);
      await onRefresh();
      toast.success('تم توثيق الجلسة وتحديث الأجندة بنجاح');
    } catch (err) {
      toast.error('تعذر حفظ الجلسة', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const pills: Array<{ id: AgendaFilter; label: string }> = [
    { id: 'all', label: 'الكل المجدول' },
    { id: 'urgent', label: 'عاجل (خلال 7 أيام)' },
    { id: 'upcoming', label: 'جلسات قادمة' },
    { id: 'overdue', label: 'مضى موعدها' },
    { id: 'anomaly', label: 'تواريخ شاذة' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {pills.map((p) => (
            <button
              key={p.id}
              onClick={() => setFilter(p.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${filter === p.id ? 'bg-we-800 text-white' : 'bg-white border border-purple-200 text-we-800'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-600">العدد: {dated.length}</span>
          <button
            onClick={() => setPrintOpen(true)}
            disabled={dated.length === 0}
            className="bg-we-700 hover:bg-we-800 disabled:opacity-40 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة رول الجلسات (A4)</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-purple-100 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-we-800 text-white">
              <tr>
                <th className="py-3 px-3 text-center">تاريخ الجلسة</th>
                <th className="py-3 px-3 text-center">التنبيه</th>
                <th className="py-3 px-3 text-center">الكود</th>
                <th className="py-3 px-3 text-right">الإدارة</th>
                <th className="py-3 px-3 text-center">رقم / سنة</th>
                <th className="py-3 px-3 text-right">المحكمة</th>
                <th className="py-3 px-3 text-right">الخصم</th>
                <th className="py-3 px-3 text-right">سبب التداول</th>
                {canWrite && <th className="py-3 px-3 text-center">إثبات وتأجيل</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-50">
              {dated.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-slate-400 font-bold">لا توجد جلسات مجدولة ضمن هذا التصنيف</td></tr>
              ) : (
                dated.map((c) => (
                  <tr key={c.id} className="hover:bg-we-50/70">
                    <td className="py-2.5 px-3 text-center font-extrabold text-we-900 whitespace-nowrap">{c.next_session_date}</td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${c.dateMeta.cls}`}>{c.dateMeta.label}</span>
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-we-700">{c.case_code}</td>
                    <td className="py-2.5 px-3 font-semibold">{c.department?.name_ar}</td>
                    <td className="py-2.5 px-3 text-center">{c.case_no}/{c.case_year}</td>
                    <td className="py-2.5 px-3 max-w-[180px] truncate">{c.court?.name_ar}</td>
                    <td className="py-2.5 px-3 max-w-[180px] truncate font-semibold">{c.company_role.includes('ضد الشركة') ? c.plaintiff : c.defendant}</td>
                    <td className="py-2.5 px-3 max-w-[180px] truncate text-slate-600">{c.current_reason || '—'}</td>
                    {canWrite && (
                      <td className="py-2.5 px-3 text-center">
                        <button onClick={() => openLog(c)} className="px-3 py-1.5 rounded-lg bg-we-100 text-we-800 font-bold text-[11px] inline-flex items-center gap-1">
                          <CalendarPlus className="w-3.5 h-3.5" /><span>توثيق</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCase && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">إثبات جلسة بالسجل التاريخي — {selectedCase.case_code}</h3>
              <button onClick={() => setSelectedCase(null)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">تاريخ الجلسة المنعقدة *</label>
                  <ModernDatePicker required value={hearingDate} onChange={setHearingDate} />
                </div>
                <div>
                  <label className="block font-bold mb-1">تاريخ الجلسة القادمة</label>
                  <ModernDatePicker value={nextDate} onChange={setNextDate} placeholder="تاريخ التأجيل..." />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">الحالة الموحدة</label>
                <select value={statusId} onChange={(e) => setStatusId(e.target.value ? Number(e.target.value) : '')} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  {lookups.statuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">ما تم بالجلسة</label>
                <textarea rows={2} value={procedureSummary} onChange={(e) => setProcedureSummary(e.target.value)} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold mb-1">القرار / سبب التأجيل</label>
                <input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedCase(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-we-800 text-white font-bold">{saving ? 'جاري الحفظ...' : 'حفظ'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {printOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between no-print">
              <h3 className="font-extrabold text-sm">معاينة طباعة رول الجلسات (A4)</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="bg-white text-we-800 px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الآن</span>
                </button>
                <button onClick={() => setPrintOpen(false)}><X className="w-5 h-5" /></button>
              </div>
            </div>
            <div id="printArea" className="p-6 overflow-y-auto bg-white text-xs space-y-4">
              <div className="flex items-center justify-between border-b-2 border-we-800 pb-3">
                <div className="flex items-center gap-3">
                  <WeLogo size="sm" />
                  <div>
                    <h2 className="text-base font-extrabold text-we-900">
                      رول أجندة الجلسات — قطاع الشئون القانونية (المصرية للاتصالات WE)
                    </h2>
                    <p className="text-[11px] text-slate-600">
                      التصنيف: {pills.find((p) => p.id === filter)?.label} | إجمالي الجلسات: {dated.length}
                    </p>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">
                  تاريخ الطباعة: {new Date().toLocaleDateString('ar-EG')}
                </div>
              </div>
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="border border-purple-300 p-1.5">م</th>
                    <th className="border border-purple-300 p-1.5">التاريخ</th>
                    <th className="border border-purple-300 p-1.5">الكود</th>
                    <th className="border border-purple-300 p-1.5">الإدارة</th>
                    <th className="border border-purple-300 p-1.5">الرقم / السنة</th>
                    <th className="border border-purple-300 p-1.5">المحكمة</th>
                    <th className="border border-purple-300 p-1.5">الخصم</th>
                    <th className="border border-purple-300 p-1.5">سبب التداول</th>
                  </tr>
                </thead>
                <tbody>
                  {dated.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="border border-purple-200 p-1.5 text-center">{idx + 1}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold">{c.next_session_date}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold">{c.case_code}</td>
                      <td className="border border-purple-200 p-1.5">{c.department?.name_ar}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{c.case_no}/{c.case_year}</td>
                      <td className="border border-purple-200 p-1.5">{c.court?.name_ar}</td>
                      <td className="border border-purple-200 p-1.5">{c.company_role.includes('ضد الشركة') ? c.plaintiff : c.defendant}</td>
                      <td className="border border-purple-200 p-1.5">{c.current_reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="pt-6 flex justify-between text-[11px] font-bold text-slate-700">
                <span>معد الرول: ............................</span>
                <span>يعتمد / مدير الإدارة القانونية: ............................</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
