import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, Plus, Receipt, X, Pencil, Printer, Download, Search } from 'lucide-react';
import type { DebtCollectionRecord, ExecutionRecord, JudgmentRecord, LegalCase } from '../types/legal';
import {
  addDebtCollection,
  addExecution,
  fetchExecutionCollections,
  updateExecution,
} from '../services/legalService';
import {
  EXECUTION_ACTIONS,
  EXECUTION_STATUSES,
  exportExecutionsToExcel,
  fmtMoney,
  PAYMENT_METHODS,
} from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface ExecutionsTabProps {
  executions: ExecutionRecord[];
  cases: LegalCase[];
  seedFromJudgment?: JudgmentRecord | null;
  onClearSeedJudgment?: () => void;
  canWrite: boolean;
  userId?: string;
  onRefresh: () => Promise<void>;
}

export const ExecutionsTab: React.FC<ExecutionsTabProps> = ({
  executions,
  cases,
  seedFromJudgment = null,
  onClearSeedJudgment,
  canWrite,
  userId,
  onRefresh,
}) => {
  const { toast } = useFeedback();
  const [search, setSearch] = useState('');
  const [dirFilter, setDirFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExec, setEditingExec] = useState<ExecutionRecord | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [selectedExec, setSelectedExec] = useState<ExecutionRecord | null>(null);
  const [collections, setCollections] = useState<DebtCollectionRecord[]>([]);
  const [saving, setSaving] = useState(false);

  const [execForm, setExecForm] = useState({
    case_id: '',
    judgment_id: '' as string,
    execution_file_no: '',
    execution_direction: 'تحصيل لصالح الشركة',
    writ_received_date: '',
    writ_notified_date: '',
    action_type: EXECUTION_ACTIONS[0] as string,
    total_due_amount: '',
    execution_status: EXECUTION_STATUSES[0] as string,
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: '',
    payment_method: PAYMENT_METHODS[0] as string,
    receipt_no: '',
  });

  // Auto-open pre-filled modal when jumped from JudgmentsTab ("فتح تنفيذ")
  useEffect(() => {
    if (seedFromJudgment) {
      setEditingExec(null);
      setExecForm({
        case_id: seedFromJudgment.case_id,
        judgment_id: seedFromJudgment.id,
        execution_file_no: '',
        execution_direction:
          seedFromJudgment.outcome === 'ضد الشركة' ? 'تنفيذ ضد الشركة' : 'تحصيل لصالح الشركة',
        writ_received_date: new Date().toISOString().slice(0, 10),
        writ_notified_date: '',
        action_type: 'قيد التجهيز',
        total_due_amount: seedFromJudgment.awarded_amount
          ? String(seedFromJudgment.awarded_amount)
          : '',
        execution_status: 'جاري التنفيذ',
        notes: `مفتوح تنفيذًا للحكم الصادر بتاريخ ${seedFromJudgment.judgment_date}`,
      });
      setModalOpen(true);
      onClearSeedJudgment?.();
    }
  }, [seedFromJudgment, onClearSeedJudgment]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return executions.filter((e) => {
      if (dirFilter && e.execution_direction !== dirFilter) return false;
      if (statusFilter && e.execution_status !== statusFilter) return false;
      if (q) {
        const hay = `${e.execution_file_no ?? ''} ${e.case?.case_code ?? ''} ${
          e.case?.department?.name_ar ?? ''
        } ${e.action_type} ${e.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [executions, search, dirFilter, statusFilter]);

  const kpis = useMemo(() => {
    const credit = filtered.filter((e) => e.execution_direction === 'تحصيل لصالح الشركة');
    const due = credit.reduce((s, e) => s + Number(e.total_due_amount || 0), 0);
    const collected = credit.reduce((s, e) => s + Number(e.collected_amount || 0), 0);
    const remaining = credit.reduce((s, e) => s + Number(e.remaining_amount || 0), 0);
    const rate = due > 0 ? ((collected / due) * 100).toFixed(1) : '0.0';
    return { due, collected, remaining, rate, totalFiles: filtered.length };
  }, [filtered]);

  const openNew = () => {
    setEditingExec(null);
    setExecForm({
      case_id: '',
      judgment_id: '',
      execution_file_no: '',
      execution_direction: 'تحصيل لصالح الشركة',
      writ_received_date: '',
      writ_notified_date: '',
      action_type: EXECUTION_ACTIONS[0],
      total_due_amount: '',
      execution_status: EXECUTION_STATUSES[0],
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (e: ExecutionRecord) => {
    setEditingExec(e);
    setExecForm({
      case_id: e.case_id,
      judgment_id: e.judgment_id ?? '',
      execution_file_no: e.execution_file_no ?? '',
      execution_direction: e.execution_direction,
      writ_received_date: e.writ_received_date ?? '',
      writ_notified_date: e.writ_notified_date ?? '',
      action_type: e.action_type,
      total_due_amount: String(e.total_due_amount ?? 0),
      execution_status: e.execution_status,
      notes: e.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSaveExec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!execForm.case_id) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        case_id: execForm.case_id,
        judgment_id: execForm.judgment_id || null,
        execution_file_no: execForm.execution_file_no.trim() || null,
        execution_direction: execForm.execution_direction,
        writ_received_date: execForm.writ_received_date || null,
        writ_notified_date: execForm.writ_notified_date || null,
        action_type: execForm.action_type,
        total_due_amount: Number(execForm.total_due_amount) || 0,
        execution_status: execForm.execution_status,
        notes: execForm.notes.trim() || null,
      };
      if (editingExec) {
        await updateExecution(editingExec.id, payload);
      } else {
        payload.created_by = userId ?? null;
        await addExecution(payload);
      }
      setModalOpen(false);
      await onRefresh();
      toast.success(editingExec ? 'تم تحديث ملف التنفيذ بنجاح' : 'تم فتح ملف التنفيذ بنجاح');
    } catch (err) {
      toast.error('تعذر حفظ ملف التنفيذ', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExec) return;
    setSaving(true);
    try {
      await addDebtCollection({
        execution_id: selectedExec.id,
        ...payForm,
        amount: Number(payForm.amount),
        recorded_by: userId ?? null,
      });
      setPayForm({
        payment_date: new Date().toISOString().slice(0, 10),
        amount: '',
        payment_method: PAYMENT_METHODS[0],
        receipt_no: '',
      });
      setCollections(await fetchExecutionCollections(selectedExec.id));
      await onRefresh();
      toast.success('تم تسجيل دفعة التوريد بنجاح', 'تم تحديث المحصل والمتبقي ونسبة الإنجاز تلقائيًا.');
    } catch (err) {
      toast.error('تعذر تسجيل الدفعة', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-purple-100 border-r-4 border-r-we-800 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">المستحق لصالح الشركة</div>
          <div className="text-xl font-extrabold text-we-800 mt-1">{fmtMoney(kpis.due)} ج.م</div>
          <div className="text-[11px] text-slate-400 mt-1">إجمالي الملفات: {kpis.totalFiles}</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-emerald-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">المحصل فعليًا</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1">{fmtMoney(kpis.collected)} ج.م</div>
          <div className="text-[11px] text-slate-400 mt-1">محدث تلقائيًا من إيصالات التوريد</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-rose-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">المتبقي قيد التحصيل</div>
          <div className="text-xl font-extrabold text-rose-700 mt-1">{fmtMoney(kpis.remaining)} ج.م</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-indigo-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">معدل إنجاز التحصيل KPI</div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">{kpis.rate}%</div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${Math.min(100, Number(kpis.rate))}%` }} />
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="bg-white border border-purple-100 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث برقم التنفيذ أو كود القضية..."
              className="w-full pr-8 pl-3 py-2 border border-purple-200 rounded-xl bg-we-50/40"
            />
          </div>
          <select value={dirFilter} onChange={(e) => setDirFilter(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2 bg-white">
            <option value="">كل الاتجاهات</option>
            <option value="تحصيل لصالح الشركة">تحصيل لصالح الشركة</option>
            <option value="تنفيذ ضد الشركة">تنفيذ ضد الشركة</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2 bg-white">
            <option value="">كل حالات التنفيذ</option>
            {EXECUTION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportExecutionsToExcel(filtered)}
            disabled={filtered.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold px-3 py-2 rounded-xl flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /><span>Excel</span>
          </button>
          <button
            onClick={() => setPrintOpen(true)}
            disabled={filtered.length === 0}
            className="bg-we-700 hover:bg-we-800 disabled:opacity-40 text-white font-bold px-3 py-2 rounded-xl flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5" /><span>تقرير التحصيل A4</span>
          </button>
          {canWrite && (
            <button onClick={openNew} className="bg-we-800 hover:bg-we-700 text-white font-bold px-4 py-2 rounded-xl flex items-center gap-1.5">
              <Plus className="w-4 h-4" /><span>فتح ملف تنفيذ / مديونية</span>
            </button>
          )}
        </div>
      </div>

      {/* Executions Table */}
      <div className="bg-white border border-purple-100 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-we-800 text-white">
              <tr>
                <th className="py-3 px-3 text-center">رقم التنفيذ</th>
                <th className="py-3 px-3 text-center">القضية</th>
                <th className="py-3 px-3 text-center">الاتجاه</th>
                <th className="py-3 px-3 text-right">الإجراء والحالة</th>
                <th className="py-3 px-3 text-center">المستحق</th>
                <th className="py-3 px-3 text-center">المحصل / النسبة</th>
                <th className="py-3 px-3 text-center">المتبقي</th>
                <th className="py-3 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400 font-bold">لا توجد ملفات تنفيذ مسجلة بعد</td></tr>
              ) : (
                filtered.map((e) => {
                  const pct = e.total_due_amount > 0 ? Math.min(100, Math.round((e.collected_amount / e.total_due_amount) * 100)) : 0;
                  return (
                    <tr key={e.id} className="hover:bg-we-50/70">
                      <td className="py-2.5 px-3 text-center font-extrabold text-we-800 whitespace-nowrap">{e.execution_file_no || '—'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="font-bold">{e.case?.case_code}</div>
                        <div className="text-[10px] text-slate-500">{e.case?.department?.name_ar}</div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${e.execution_direction === 'تحصيل لصالح الشركة' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          {e.execution_direction}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold">{e.action_type}</div>
                        <div className="text-[10px] text-we-700 font-bold">{e.execution_status}</div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{fmtMoney(e.total_due_amount)}</td>
                      <td className="py-2.5 px-3 text-center min-w-[110px]">
                        <div className="font-extrabold text-emerald-700">{fmtMoney(e.collected_amount)} ({pct}%)</div>
                        <div className="w-full bg-slate-100 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold text-rose-700">{fmtMoney(e.remaining_amount)}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={async () => { setSelectedExec(e); setCollections(await fetchExecutionCollections(e.id)); }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1"
                          >
                            <Receipt className="w-3.5 h-3.5" /><span>الدفعات</span>
                          </button>
                          {canWrite && (
                            <button onClick={() => openEdit(e)} title="تعديل ملف التنفيذ" className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Execution Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Banknote className="w-4 h-4" />
                <span>{editingExec ? `تعديل ملف التنفيذ — ${editingExec.execution_file_no || ''}` : 'فتح ملف تنفيذ / مديونية'}</span>
              </h3>
              <button onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveExec} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">القضية *</label>
                <select required value={execForm.case_id} onChange={(e) => setExecForm({ ...execForm, case_id: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- اختر القضية --</option>
                  {cases.map((c) => <option key={c.id} value={c.id}>{c.case_code} | {c.case_no}/{c.case_year} — {c.plaintiff}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">رقم ملف التنفيذ</label>
                  <input placeholder="EX-DK-2026-01" value={execForm.execution_file_no} onChange={(e) => setExecForm({ ...execForm, execution_file_no: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold mb-1">اتجاه التنفيذ</label>
                  <select value={execForm.execution_direction} onChange={(e) => setExecForm({ ...execForm, execution_direction: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    <option value="تحصيل لصالح الشركة">تحصيل لصالح الشركة</option>
                    <option value="تنفيذ ضد الشركة">تنفيذ ضد الشركة</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">إجمالي المستحق (ج.م) *</label>
                  <input type="number" required min="0" step="0.01" value={execForm.total_due_amount} onChange={(e) => setExecForm({ ...execForm, total_due_amount: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">تاريخ استلام الصيغة التنفيذية</label>
                  <ModernDatePicker value={execForm.writ_received_date} onChange={(val) => setExecForm({ ...execForm, writ_received_date: val })} placeholder="تاريخ الصيغة..." />
                </div>
                <div>
                  <label className="block font-bold mb-1">تاريخ الإعلان بالسند التنفيذي</label>
                  <ModernDatePicker value={execForm.writ_notified_date} onChange={(val) => setExecForm({ ...execForm, writ_notified_date: val })} placeholder="تاريخ الإعلان..." />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">الإجراء التنفيذي الحالي</label>
                  <select value={execForm.action_type} onChange={(e) => setExecForm({ ...execForm, action_type: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {EXECUTION_ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">حالة التنفيذ</label>
                  <select value={execForm.execution_status} onChange={(e) => setExecForm({ ...execForm, execution_status: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {EXECUTION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">ملاحظات التنفيذ والحجز</label>
                <textarea rows={2} value={execForm.notes} onChange={(e) => setExecForm({ ...execForm, notes: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-we-800 text-white font-bold">{saving ? 'جاري الحفظ...' : 'حفظ'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collections Modal */}
      {selectedExec && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="bg-emerald-700 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">إيصالات التوريد — {selectedExec.execution_file_no || selectedExec.case?.case_code}</h3>
              <button onClick={() => setSelectedExec(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {canWrite && (
                <form onSubmit={handlePay} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 bg-emerald-50 p-3 rounded-xl items-center">
                  <ModernDatePicker required value={payForm.payment_date} onChange={(val) => setPayForm({ ...payForm, payment_date: val })} />
                  <input type="number" required min="0.01" step="0.01" placeholder="المبلغ" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="border rounded-lg px-2 py-1.5 bg-white" />
                  <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })} className="border rounded-lg px-2 py-1.5 bg-white">
                    {PAYMENT_METHODS.map((pm) => <option key={pm} value={pm}>{pm}</option>)}
                  </select>
                  <input placeholder="رقم الإيصال" value={payForm.receipt_no} onChange={(e) => setPayForm({ ...payForm, receipt_no: e.target.value })} className="border rounded-lg px-2 py-1.5 bg-white" />
                  <button type="submit" disabled={saving} className="bg-emerald-700 text-white font-bold rounded-lg px-3 py-1.5">تسجيل</button>
                </form>
              )}
              <table className="w-full border border-purple-100">
                <thead className="bg-we-800 text-white">
                  <tr><th className="p-2">التاريخ</th><th className="p-2">المبلغ</th><th className="p-2">الطريقة</th><th className="p-2">الإيصال</th></tr>
                </thead>
                <tbody className="divide-y">
                  {collections.length === 0 ? (
                    <tr><td colSpan={4} className="p-6 text-center text-slate-400 font-bold">لا توجد دفعات مسجلة</td></tr>
                  ) : (
                    collections.map((col) => (
                      <tr key={col.id}><td className="p-2 text-center">{col.payment_date}</td><td className="p-2 text-center font-bold text-emerald-700">{fmtMoney(col.amount)}</td><td className="p-2 text-center">{col.payment_method}</td><td className="p-2 text-center font-mono">{col.receipt_no || '—'}</td></tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print Collection & Execution KPIs Report */}
      {printOpen && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between no-print">
              <h3 className="font-extrabold text-sm">تقرير تنفيذ الأحكام وتحصيل المديونيات (A4)</h3>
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
                    <h2 className="text-base font-extrabold text-we-900">تقرير تنفيذ الأحكام وتحصيل المديونيات — المصرية للاتصالات (WE)</h2>
                    <p className="text-[11px] text-slate-600">
                      المستحق: {fmtMoney(kpis.due)} ج.م | المحصل: {fmtMoney(kpis.collected)} ج.م | المتبقي: {fmtMoney(kpis.remaining)} ج.م | نسبة التحصيل: {kpis.rate}%
                    </p>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500">{new Date().toLocaleDateString('ar-EG')}</div>
              </div>
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="border border-purple-300 p-1.5">رقم التنفيذ</th>
                    <th className="border border-purple-300 p-1.5">القضية</th>
                    <th className="border border-purple-300 p-1.5">الإدارة</th>
                    <th className="border border-purple-300 p-1.5">الإجراء التنفيذي</th>
                    <th className="border border-purple-300 p-1.5">المستحق</th>
                    <th className="border border-purple-300 p-1.5">المحصل</th>
                    <th className="border border-purple-300 p-1.5">المتبقي</th>
                    <th className="border border-purple-300 p-1.5">الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr key={e.id}>
                      <td className="border border-purple-200 p-1.5 text-center font-bold">{e.execution_file_no || '—'}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{e.case?.case_code}</td>
                      <td className="border border-purple-200 p-1.5">{e.case?.department?.name_ar}</td>
                      <td className="border border-purple-200 p-1.5">{e.action_type}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{fmtMoney(e.total_due_amount)}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold text-emerald-700">{fmtMoney(e.collected_amount)}</td>
                      <td className="border border-purple-200 p-1.5 text-center font-bold text-rose-700">{fmtMoney(e.remaining_amount)}</td>
                      <td className="border border-purple-200 p-1.5 text-center">{e.execution_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="pt-6 flex justify-between text-[11px] font-bold">
                <span>رئيس قسم تنفيذ الأحكام والمديونيات: ......................</span>
                <span>يعتمد / مدير عام الشئون القانونية: ......................</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
