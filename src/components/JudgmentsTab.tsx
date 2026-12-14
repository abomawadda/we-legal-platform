import React, { useMemo, useState } from 'react';
import { Gavel, Plus, X, AlertTriangle, Printer, Download, Banknote } from 'lucide-react';
import type { JudgmentRecord, LegalCase } from '../types/legal';
import { addJudgment, updateJudgmentAppealAction } from '../services/legalService';
import {
  APPEAL_ACTIONS,
  exportJudgmentsToExcel,
  fmtMoney,
  JUDGMENT_OUTCOMES,
  JUDGMENT_TYPES,
} from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface JudgmentsTabProps {
  judgments: JudgmentRecord[];
  cases: LegalCase[];
  canWrite: boolean;
  userId?: string;
  onStartExecutionFromJudgment: (j: JudgmentRecord) => void;
  onRefresh: () => Promise<void>;
}

type JudgmentFilter = 'all' | 'critical' | 'for_company' | 'against_company' | 'pending';

function daysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(`${dateStr}T00:00:00`);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export const JudgmentsTab: React.FC<JudgmentsTabProps> = ({
  judgments,
  cases,
  canWrite,
  userId,
  onStartExecutionFromJudgment,
  onRefresh,
}) => {
  const { toast } = useFeedback();
  const [filter, setFilter] = useState<JudgmentFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    case_id: '',
    judgment_date: new Date().toISOString().slice(0, 10),
    judgment_type: JUDGMENT_TYPES[0] as string,
    outcome: JUDGMENT_OUTCOMES[0] as string,
    ruling_text: '',
    awarded_amount: '',
    legal_fees_amount: '',
    notification_date: '',
    appeal_period_days: '40',
  });

  const stats = useMemo(() => {
    const total = judgments.length;
    const won = judgments.filter((j) => j.outcome === 'لصالح الشركة').length;
    const lost = judgments.filter((j) => j.outcome === 'ضد الشركة').length;
    const critical = judgments.filter(
      (j) => j.appeal_action === 'قيد الدراسة' && daysUntil(j.appeal_deadline) <= 15
    ).length;
    const winRate = total > 0 ? ((won / total) * 100).toFixed(1) : '0.0';
    return { total, won, lost, critical, winRate };
  }, [judgments]);

  const filtered = useMemo(() => {
    return judgments.filter((j) => {
      if (filter === 'critical') {
        return j.appeal_action === 'قيد الدراسة' && daysUntil(j.appeal_deadline) <= 15;
      }
      if (filter === 'for_company') return j.outcome === 'لصالح الشركة';
      if (filter === 'against_company') return j.outcome === 'ضد الشركة';
      if (filter === 'pending') return j.appeal_action === 'قيد الدراسة';
      return true;
    });
  }, [judgments, filter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.case_id) return;
    setSaving(true);
    try {
      await addJudgment({
        case_id: form.case_id,
        judgment_date: form.judgment_date,
        judgment_type: form.judgment_type,
        outcome: form.outcome,
        ruling_text: form.ruling_text.trim(),
        awarded_amount: form.awarded_amount ? Number(form.awarded_amount) : 0,
        legal_fees_amount: form.legal_fees_amount ? Number(form.legal_fees_amount) : 0,
        notification_date: form.notification_date || null,
        appeal_period_days: Number(form.appeal_period_days) || 40,
        appeal_action: Number(form.appeal_period_days) === 0 ? 'لا يجوز الطعن / بات' : 'قيد الدراسة',
        created_by: userId ?? null,
      });
      setModalOpen(false);
      await onRefresh();
      toast.success('تم تسجيل الحكم القضائي بنجاح', 'تم احتساب آخر موعد للطعن تلقائيًا.');
    } catch (err) {
      toast.error('تعذر حفظ الحكم القضائي', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const renderDeadlineBadge = (j: JudgmentRecord) => {
    if (j.appeal_action !== 'قيد الدراسة') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
          {j.appeal_action}
        </span>
      );
    }
    const d = daysUntil(j.appeal_deadline);
    if (d < 0) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold">
          انتهى الميعاد ({Math.abs(d)} يوم)
        </span>
      );
    }
    if (d <= 10) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
          حرج جدًا (متبقي {d} يوم)
        </span>
      );
    }
    if (d <= 20) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
          متبقي {d} يوم
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
        متبقي {d} يوم
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-purple-100 border-r-4 border-r-we-800 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">إجمالي الأحكام المسجلة</div>
          <div className="text-2xl font-extrabold text-we-800 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-emerald-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">أحكام لصالح الشركة (معدل الكسب)</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {stats.won} <span className="text-xs font-bold">({stats.winRate}%)</span>
          </div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-rose-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">أحكام ضد الشركة</div>
          <div className="text-2xl font-extrabold text-rose-700 mt-1">{stats.lost}</div>
        </div>
        <div
          onClick={() => setFilter('critical')}
          className="bg-white border border-purple-100 border-r-4 border-r-amber-500 rounded-2xl p-4 shadow-sm cursor-pointer hover:bg-amber-50/40"
        >
          <div className="text-[11px] font-bold text-slate-500">مواعيد طعن حرجة (≤ 15 يومًا)</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{stats.critical}</div>
        </div>
      </div>

      {stats.critical > 0 && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl p-3.5 text-xs font-bold flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>
            تنبيه قانوني عاجل: يوجد ({stats.critical}) حكم قضائي "قيد الدراسة" اقترب أو انتهى ميعاد الطعن الحتمي الخاص به!
          </span>
        </div>
      )}

      {/* Filter & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-purple-100 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['all', 'الكل'],
              ['critical', 'مواعيد حرجة'],
              ['pending', 'قيد الدراسة'],
              ['for_company', 'لصالح الشركة'],
              ['against_company', 'ضد الشركة'],
            ] as Array<[JudgmentFilter, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-xl font-bold ${
                filter === k ? 'bg-we-800 text-white' : 'bg-we-50 text-we-800 hover:bg-we-100'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportJudgmentsToExcel(filtered)}
            disabled={filtered.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          <button
            onClick={() => setPrintOpen(true)}
            disabled={filtered.length === 0}
            className="bg-we-700 hover:bg-we-800 disabled:opacity-40 text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>كشف مواعيد الطعن A4</span>
          </button>
          {canWrite && (
            <button
              onClick={() => setModalOpen(true)}
              className="bg-we-800 hover:bg-we-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل حكم قضائي</span>
            </button>
          )}
        </div>
      </div>

      {/* Judgments Table */}
      <div className="bg-white border border-purple-100 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-we-800 text-white">
              <tr>
                <th className="py-3 px-3 text-center">القضية</th>
                <th className="py-3 px-3 text-center">تاريخ الحكم</th>
                <th className="py-3 px-3 text-center">النتيجة</th>
                <th className="py-3 px-3 text-right">المنطوق</th>
                <th className="py-3 px-3 text-center">المحكوم به</th>
                <th className="py-3 px-3 text-center">نهاية ميعاد الطعن</th>
                <th className="py-3 px-3 text-center">موقف الطعن</th>
                {canWrite && <th className="py-3 px-3 text-center">التنفيذ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-50">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 font-bold">
                    لا توجد أحكام مطابقة للتصنيف الحالي
                  </td>
                </tr>
              ) : (
                filtered.map((j) => (
                  <tr key={j.id} className="hover:bg-we-50/60">
                    <td className="py-2.5 px-3 text-center font-extrabold text-we-800 whitespace-nowrap">
                      {j.case?.case_code}
                      <div className="text-[10px] text-slate-500 font-normal">
                        {j.case?.department?.name_ar}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold whitespace-nowrap">
                      {j.judgment_date}
                      <div className="text-[10px] text-slate-500 font-normal">{j.judgment_type}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          j.outcome === 'لصالح الشركة'
                            ? 'bg-emerald-100 text-emerald-800'
                            : j.outcome === 'ضد الشركة'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {j.outcome}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px] leading-relaxed">{j.ruling_text}</td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-we-800 whitespace-nowrap">
                      {fmtMoney(j.awarded_amount)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <div className="font-extrabold text-slate-900">{j.appeal_deadline}</div>
                      <div className="mt-1">{renderDeadlineBadge(j)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {canWrite ? (
                        <select
                          value={j.appeal_action}
                          onChange={(e) => updateJudgmentAppealAction(j.id, e.target.value).then(onRefresh)}
                          className="border border-purple-200 rounded-lg px-2 py-1 text-[11px] font-bold bg-white"
                        >
                          {APPEAL_ACTIONS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      ) : (
                        j.appeal_action
                      )}
                    </td>
                    {canWrite && (
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => onStartExecutionFromJudgment(j)}
                          title="فتح ملف تنفيذ / تحصيل مديونية مرتبط بهذا الحكم"
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>فتح تنفيذ</span>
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

      {/* Add Judgment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Gavel className="w-4 h-4" />
                <span>تسجيل حكم قضائي وحساب ميعاد الطعن</span>
              </h3>
              <button onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">القضية *</label>
                <select required value={form.case_id} onChange={(e) => setForm({ ...form, case_id: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- اختر القضية --</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_code} | {c.case_no}/{c.case_year} — {c.plaintiff}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">تاريخ الحكم *</label>
                  <ModernDatePicker required value={form.judgment_date} onChange={(val) => setForm({ ...form, judgment_date: val })} />
                </div>
                <div>
                  <label className="block font-bold mb-1">النوع</label>
                  <select value={form.judgment_type} onChange={(e) => setForm({ ...form, judgment_type: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {JUDGMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">النتيجة</label>
                  <select value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {JUDGMENT_OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">المحكوم به (ج.م)</label>
                  <input type="number" min="0" step="0.01" value={form.awarded_amount} onChange={(e) => setForm({ ...form, awarded_amount: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">تاريخ الإعلان</label>
                  <ModernDatePicker value={form.notification_date} onChange={(val) => setForm({ ...form, notification_date: val })} placeholder="اختياري..." />
                </div>
                <div>
                  <label className="block font-bold mb-1">مدة الطعن القانونية</label>
                  <select value={form.appeal_period_days} onChange={(e) => setForm({ ...form, appeal_period_days: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    <option value="40">40 يومًا (استئناف مدني/عمالي)</option>
                    <option value="60">60 يومًا (نقض / إدارية عليا)</option>
                    <option value="15">15 يومًا (مستعجل)</option>
                    <option value="10">10 أيام (جنح)</option>
                    <option value="0">0 يوم (حكم بات)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">منطوق الحكم *</label>
                <textarea rows={3} required value={form.ruling_text} onChange={(e) => setForm({ ...form, ruling_text: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-we-800 text-white font-bold">{saving ? 'جاري الحفظ...' : 'حفظ الحكم'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 Print Appeal Deadlines Report */}
      {printOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between no-print">
              <h3 className="font-extrabold text-sm">كشف متابعة الأحكام ومواعيد الطعن (A4)</h3>
              <div className="flex items-center gap-2">
                <button onClick={() => window.print()} className="bg-white text-we-800 px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1">
                  <Printer className="w-3.5 h-3.5" /><span>طباعة</span>
                </button>
                <button onClick={() => setPrintOpen(false)}><X className="w-5 h-5" /></button>
              </div>
            </div>
            <div id="printArea" className="p-6 overflow-y-auto bg-white text-xs space-y-4">
              <div className="flex items-center justify-between border-b-2 border-we-800 pb-3">
                <div className="flex items-center gap-3">
                  <WeLogo size="sm" />
                  <div>
                    <h2 className="text-base font-extrabold text-we-900">كشف متابعة الأحكام ومواعيد الطعن القانونية — المصرية للاتصالات (WE)</h2>
                    <p className="text-[11px] text-slate-600">إجمالي الأحكام: {filtered.length} | معدل الكسب: {stats.winRate}%</p>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">{new Date().toLocaleDateString('ar-EG')}</div>
              </div>
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="border border-purple-300 p-1.5">الكود</th>
                    <th className="border border-purple-300 p-1.5">الإدارة</th>
                    <th className="border border-purple-300 p-1.5">تاريخ الحكم</th>
                    <th className="border border-purple-300 p-1.5">النتيجة</th>
                    <th className="border border-purple-300 p-1.5">المحكوم به</th>
                    <th className="border border-purple-300 p-1.5">نهاية ميعاد الطعن</th>
                    <th className="border border-purple-300 p-1.5">الموقف</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((j) => (
                    <tr key={j.id}>
                      <td className="border border-purple-200 p-1.5 text-center font-bold">{j.case?.case_code}</td>
                      <td className="border border-purple-200 p-1.5">{j.case?.department?.name_ar}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{j.judgment_date}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold">{j.outcome}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{fmtMoney(j.awarded_amount)}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold text-rose-700">{j.appeal_deadline}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{j.appeal_action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="pt-6 flex justify-between text-[11px] font-bold">
                <span>رئيس القسم المختص: ......................</span>
                <span>مدير الإدارة القانونية: ......................</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
