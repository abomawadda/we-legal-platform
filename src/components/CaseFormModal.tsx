import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import type { LegalCase, LookupsBundle, UserProfile } from '../types/legal';
import { buildYearsList, COMPANY_ROLES, RISK_LEVELS, YEAR_SYSTEMS } from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';

interface CaseFormModalProps {
  open: boolean;
  editingCase: LegalCase | null;
  parentSeedCase?: LegalCase | null;
  allCases: LegalCase[];
  lookups: LookupsBundle;
  lawyers: UserProfile[];
  defaultDeptId: number;
  userId?: string;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>, editingId?: string) => Promise<void>;
}

const YEARS = buildYearsList();

export const CaseFormModal: React.FC<CaseFormModalProps> = ({
  open,
  editingCase,
  parentSeedCase = null,
  allCases,
  lookups,
  lawyers,
  defaultDeptId,
  userId,
  onClose,
  onSave,
}) => {
  const { toast } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{
    department_id: number;
    company_role: string;
    case_no: string;
    case_year: string;
    year_system: string;
    degree_id: number | '';
    case_type_id: number | '';
    court_id: number | '';
    subject_category_id: number | '';
    subject_details: string;
    claim_amount: string;
    plaintiff: string;
    defendant: string;
    related_case_ref: string;
    parent_case_id: string;
    status_id: number | '';
    risk_level: string;
    assigned_lawyer_id: string;
    last_procedure: string;
    current_reason: string;
    next_session_date: string;
  }>({
    department_id: defaultDeptId,
    company_role: COMPANY_ROLES[0],
    case_no: '',
    case_year: String(new Date().getFullYear()),
    year_system: 'سنة ميلادية',
    degree_id: '',
    case_type_id: '',
    court_id: '',
    subject_category_id: '',
    subject_details: '',
    claim_amount: '',
    plaintiff: '',
    defendant: 'الشركة المصرية للاتصالات',
    related_case_ref: '',
    parent_case_id: '',
    status_id: '',
    risk_level: 'متوسط',
    assigned_lawyer_id: '',
    last_procedure: '',
    current_reason: '',
    next_session_date: '',
  });

  useEffect(() => {
    if (!open) return;
    if (editingCase) {
      setForm({
        department_id: editingCase.department_id,
        company_role: editingCase.company_role,
        case_no: editingCase.case_no ?? '',
        case_year: editingCase.case_year ?? '',
        year_system: editingCase.year_system ?? 'سنة ميلادية',
        degree_id: editingCase.degree_id ?? '',
        case_type_id: editingCase.case_type_id ?? '',
        court_id: editingCase.court_id ?? '',
        subject_category_id: editingCase.subject_category_id ?? '',
        subject_details: editingCase.subject_details ?? '',
        claim_amount: editingCase.claim_amount ? String(editingCase.claim_amount) : '',
        plaintiff: editingCase.plaintiff ?? '',
        defendant: editingCase.defendant ?? '',
        related_case_ref: editingCase.related_case_ref ?? '',
        parent_case_id: editingCase.parent_case_id ?? '',
        status_id: editingCase.status_id ?? '',
        risk_level: editingCase.risk_level ?? 'متوسط',
        assigned_lawyer_id: editingCase.assigned_lawyer_id ?? '',
        last_procedure: editingCase.last_procedure ?? '',
        current_reason: editingCase.current_reason ?? '',
        next_session_date: editingCase.next_session_date ?? '',
      });
    } else if (parentSeedCase) {
      setForm({
        department_id: parentSeedCase.department_id,
        company_role: parentSeedCase.company_role,
        case_no: '',
        case_year: String(new Date().getFullYear()),
        year_system: 'سنة ميلادية',
        degree_id:
          lookups.degrees.find((d) => d.name_ar === 'استئناف')?.id ??
          lookups.degrees[0]?.id ??
          '',
        case_type_id: parentSeedCase.case_type_id ?? lookups.caseTypes[0]?.id ?? '',
        court_id: lookups.courts[0]?.id ?? '',
        subject_category_id: parentSeedCase.subject_category_id ?? '',
        subject_details: parentSeedCase.subject_details ?? '',
        claim_amount: parentSeedCase.claim_amount ? String(parentSeedCase.claim_amount) : '',
        plaintiff: parentSeedCase.plaintiff ?? '',
        defendant: parentSeedCase.defendant ?? 'الشركة المصرية للاتصالات',
        related_case_ref: `${parentSeedCase.case_no ?? ''}/${parentSeedCase.case_year ?? ''}`,
        parent_case_id: parentSeedCase.id,
        status_id: lookups.statuses[0]?.id ?? '',
        risk_level: parentSeedCase.risk_level ?? 'متوسط',
        assigned_lawyer_id: parentSeedCase.assigned_lawyer_id ?? '',
        last_procedure: '',
        current_reason: '',
        next_session_date: '',
      });
    } else {
      setForm({
        department_id: defaultDeptId || lookups.departments[0]?.id || 1,
        company_role: COMPANY_ROLES[0],
        case_no: '',
        case_year: String(new Date().getFullYear()),
        year_system: 'سنة ميلادية',
        degree_id: lookups.degrees[0]?.id ?? '',
        case_type_id: lookups.caseTypes[0]?.id ?? '',
        court_id: lookups.courts[0]?.id ?? '',
        subject_category_id: lookups.subjectCategories[0]?.id ?? '',
        subject_details: '',
        claim_amount: '',
        plaintiff: '',
        defendant: 'الشركة المصرية للاتصالات',
        related_case_ref: '',
        parent_case_id: '',
        status_id: lookups.statuses[0]?.id ?? '',
        risk_level: 'متوسط',
        assigned_lawyer_id: '',
        last_procedure: '',
        current_reason: '',
        next_session_date: '',
      });
    }
  }, [open, editingCase, parentSeedCase, defaultDeptId, lookups]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        department_id: Number(form.department_id),
        company_role: form.company_role,
        case_no: form.case_no.trim() || null,
        case_year: form.case_year || null,
        year_system: form.year_system,
        degree_id: form.degree_id ? Number(form.degree_id) : null,
        case_type_id: form.case_type_id ? Number(form.case_type_id) : null,
        court_id: form.court_id ? Number(form.court_id) : null,
        subject_category_id: form.subject_category_id ? Number(form.subject_category_id) : null,
        subject_details: form.subject_details.trim() || null,
        claim_amount: form.claim_amount !== '' ? Number(form.claim_amount) : 0,
        plaintiff: form.plaintiff.trim() || null,
        defendant: form.defendant.trim() || null,
        related_case_ref: form.related_case_ref.trim() || null,
        parent_case_id: form.parent_case_id || null,
        status_id: form.status_id ? Number(form.status_id) : null,
        risk_level: form.risk_level,
        assigned_lawyer_id: form.assigned_lawyer_id || null,
        last_procedure: form.last_procedure.trim() || null,
        current_reason: form.current_reason.trim() || null,
        next_session_date: form.next_session_date || null,
        audit_note: null,
      };
      if (!editingCase && userId) payload.created_by = userId;
      await onSave(payload, editingCase?.id);
      toast.success(
        editingCase ? 'تم تحديث بيانات القضية بنجاح' : 'تمت إضافة القضية الجديدة بنجاح',
        editingCase ? `كود القضية: ${editingCase.case_code}` : 'تم توليد كود القضية تلقائيًا وحفظها بالسحابة.'
      );
      onClose();
    } catch (err) {
      toast.error('تعذر حفظ بيانات القضية', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-we-950/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-3 animate-fade-in">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up">
        <div className="bg-we-800 text-white px-5 py-3.5 flex items-center justify-between">
          <h3 className="font-extrabold text-sm">
            {editingCase
              ? `تعديل القضية — ${editingCase.case_code}`
              : parentSeedCase
              ? `إنشاء طعن / درجة تقاضي تالية مرتبطة بـ ${parentSeedCase.case_code}`
              : 'إضافة قضية جديدة إلى المنظومة'}
          </h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">كود القضية</label>
              <input readOnly value={editingCase ? editingCase.case_code : 'يُولَّد تلقائيًا'} className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 font-bold text-we-800" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الإدارة القانونية *</label>
              <select required value={form.department_id} onChange={(e) => setForm({ ...form, department_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.departments.map((d) => <option key={d.id} value={d.id}>{d.name_ar}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الموقف القانوني للشركة *</label>
              <select required value={form.company_role} onChange={(e) => setForm({ ...form, company_role: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {COMPANY_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">رقم الدعوى *</label>
              <input required value={form.case_no} onChange={(e) => setForm({ ...form, case_no: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">السنة *</label>
              <select required value={form.case_year} onChange={(e) => setForm({ ...form, case_year: e.target.value, year_system: e.target.value.includes('ق') ? 'سنة قضائية' : 'سنة ميلادية' })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                <option value="">-- اختر --</option>
                {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نظام السنة</label>
              <select value={form.year_system} onChange={(e) => setForm({ ...form, year_system: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {YEAR_SYSTEMS.map((ys) => <option key={ys} value={ys}>{ys}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الجلسة القادمة</label>
              <ModernDatePicker
                value={form.next_session_date}
                onChange={(val) => setForm({ ...form, next_session_date: val })}
                placeholder="اختر تاريخ الجلسة..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">درجة التقاضي *</label>
              <select required value={form.degree_id} onChange={(e) => setForm({ ...form, degree_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.degrees.map((d) => <option key={d.id} value={d.id}>{d.name_ar}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع الدعوى *</label>
              <select required value={form.case_type_id} onChange={(e) => setForm({ ...form, case_type_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.caseTypes.map((t) => <option key={t.id} value={t.id}>{t.name_ar}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المحكمة الموحدة *</label>
              <select required value={form.court_id} onChange={(e) => setForm({ ...form, court_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.courts.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">التصنيف الموضوعي</label>
              <select value={form.subject_category_id} onChange={(e) => setForm({ ...form, subject_category_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.subjectCategories.map((sc) => <option key={sc.id} value={sc.id}>{sc.name_ar}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">القيمة المطالب بها (ج.م)</label>
              <input type="number" min="0" step="0.01" value={form.claim_amount} onChange={(e) => setForm({ ...form, claim_amount: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">حالة الدعوى *</label>
              <select required value={form.status_id} onChange={(e) => setForm({ ...form, status_id: Number(e.target.value) })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {lookups.statuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">درجة الخطورة</label>
              <select value={form.risk_level} onChange={(e) => setForm({ ...form, risk_level: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">المدعي / الطاعن *</label>
              <input required value={form.plaintiff} onChange={(e) => setForm({ ...form, plaintiff: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المدعى عليه / المطعون ضده *</label>
              <input required value={form.defendant} onChange={(e) => setForm({ ...form, defendant: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">موضوع القضية التفصيلي *</label>
              <input required value={form.subject_details} onChange={(e) => setForm({ ...form, subject_details: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ربط بدرجة تقاضي سابقة (أول درجة/استئناف)</label>
              <select value={form.parent_case_id} onChange={(e) => setForm({ ...form, parent_case_id: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                <option value="">-- قضية مستقلة (أصل) --</option>
                {allCases
                  .filter((c) => c.id !== editingCase?.id)
                  .slice(0, 200)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_code} | {c.case_no}/{c.case_year} ({c.degree?.name_ar})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المحامي المباشر</label>
              <select value={form.assigned_lawyer_id} onChange={(e) => setForm({ ...form, assigned_lawyer_id: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                <option value="">-- غير موزع --</option>
                {lawyers.filter((l) => l.is_active).map((l) => (
                  <option key={l.id} value={l.id}>{l.full_name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الإجراءات المتخذة</label>
              <textarea rows={2} value={form.last_procedure} onChange={(e) => setForm({ ...form, last_procedure: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب التداول / القرار</label>
              <textarea rows={2} value={form.current_reason} onChange={(e) => setForm({ ...form, current_reason: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-purple-100">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
            <button type="submit" disabled={saving} className="px-6 py-2 rounded-xl bg-we-800 text-white font-bold flex items-center gap-1.5">
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ البيانات'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
