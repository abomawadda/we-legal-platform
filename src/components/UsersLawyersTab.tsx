import React, { useMemo, useState } from 'react';
import { UserPlus, Briefcase, CheckSquare, Pencil, X, Save, Eye } from 'lucide-react';
import type { LegalCase, LookupsBundle, UserProfile, UserRole } from '../types/legal';
import { ROLE_LABELS } from '../types/legal';
import { bulkAssignCasesToLawyer, linkUserByEmail, updateUserProfile } from '../services/legalService';
import { classifyHearingDate, fmtMoney } from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';

interface UsersLawyersTabProps {
  profiles: UserProfile[];
  cases: LegalCase[];
  lookups: LookupsBundle;
  currentUserRole?: UserRole;
  onViewLawyerCases: (lawyerIdOrUnassigned: string) => void;
  onRefresh: () => Promise<void>;
}

const ALL_ROLES: UserRole[] = [
  'super_admin',
  'sector_head',
  'region_manager',
  'branch_manager',
  'execution_officer',
  'lawyer',
  'viewer',
];

export const UsersLawyersTab: React.FC<UsersLawyersTabProps> = ({
  profiles,
  cases,
  lookups,
  currentUserRole,
  onViewLawyerCases,
  onRefresh,
}) => {
  const { toast } = useFeedback();
  const isSuperAdmin = currentUserRole === 'super_admin';
  const canAssign =
    currentUserRole === 'super_admin' ||
    currentUserRole === 'sector_head' ||
    currentUserRole === 'region_manager' ||
    currentUserRole === 'branch_manager';

  const [linkOpen, setLinkOpen] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [linkForm, setLinkForm] = useState<{
    email: string;
    full_name: string;
    employee_no: string;
    job_title: string;
    role: UserRole;
    region_id: number | '';
    department_id: number | '';
  }>({
    email: '',
    full_name: '',
    employee_no: '',
    job_title: 'محامٍ بالشئون القانونية',
    role: 'lawyer',
    region_id: lookups.regions[0]?.id ?? '',
    department_id: lookups.departments[0]?.id ?? '',
  });

  const [editForm, setEditForm] = useState({
    full_name: '',
    employee_no: '',
    job_title: '',
    role: 'lawyer' as UserRole,
    region_id: '' as number | '',
    department_id: '' as number | '',
    is_active: true,
  });

  const [bulkTarget, setBulkTarget] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const rows = useMemo(
    () =>
      profiles
        .map((p) => {
          const mine = cases.filter((c) => c.assigned_lawyer_id === p.id);
          return {
            profile: p,
            total: mine.length,
            reserved: mine.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length,
            urgent: mine.filter((c) => classifyHearingDate(c.next_session_date).type === 'urgent').length,
            claims: mine.reduce((s, c) => s + (Number(c.claim_amount) || 0), 0),
          };
        })
        .sort((a, b) => b.total - a.total),
    [profiles, cases]
  );

  const unassigned = useMemo(() => cases.filter((c) => !c.assigned_lawyer_id), [cases]);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await linkUserByEmail({
        p_email: linkForm.email,
        p_full_name: linkForm.full_name,
        p_employee_no: linkForm.employee_no,
        p_job_title: linkForm.job_title,
        p_role: linkForm.role,
        p_sector_id: lookups.sectors[0]?.id ?? null,
        p_region_id: linkForm.region_id ? Number(linkForm.region_id) : null,
        p_department_id: linkForm.department_id ? Number(linkForm.department_id) : null,
      });
      setLinkOpen(false);
      await onRefresh();
      toast.success('تم ربط وتفعيل حساب المستخدم بنجاح');
    } catch (err) {
      toast.error('تعذر ربط الحساب', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await updateUserProfile(editing.id, {
        full_name: editForm.full_name.trim(),
        employee_no: editForm.employee_no.trim() || null,
        job_title: editForm.job_title.trim() || null,
        role: editForm.role,
        region_id: editForm.region_id ? Number(editForm.region_id) : null,
        department_id: editForm.department_id ? Number(editForm.department_id) : null,
        is_active: editForm.is_active,
      });
      setEditing(null);
      await onRefresh();
      toast.success('تم تحديث صلاحيات وبيانات المستخدم بنجاح');
    } catch (err) {
      toast.error('تعذر تحديث البيانات', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkTarget || selectedIds.length === 0) return;
    setSaving(true);
    try {
      const cnt = selectedIds.length;
      await bulkAssignCasesToLawyer(selectedIds, bulkTarget);
      setSelectedIds([]);
      setBulkOpen(false);
      await onRefresh();
      toast.success('تم التوزيع الجماعي بنجاح', `تم إسناد (${cnt}) قضية للمحامي المحدد.`);
    } catch (err) {
      toast.error('تعذر إسناد القضايا', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-purple-100 border-r-4 border-r-we-800 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">المحامون والمستخدمون النشطون</div>
          <div className="text-2xl font-extrabold text-we-800 mt-1">{profiles.filter((p) => p.is_active).length}</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-emerald-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">القضايا المسندة</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">{cases.length - unassigned.length}</div>
        </div>
        <div onClick={() => onViewLawyerCases('UNASSIGNED')} className="bg-white border border-purple-100 border-r-4 border-r-amber-500 rounded-2xl p-4 shadow-sm cursor-pointer">
          <div className="text-[11px] font-bold text-slate-500">قضايا غير موزعة</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{unassigned.length}</div>
        </div>
        <div className="bg-white border border-purple-100 border-r-4 border-r-indigo-600 rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500">متوسط العبء</div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">
            {profiles.length ? ((cases.length - unassigned.length) / profiles.length).toFixed(1) : '0'}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 flex-wrap">
        {canAssign && (
          <button onClick={() => setBulkOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5">
            <Briefcase className="w-4 h-4" /><span>توزيع جماعي للقضايا</span>
          </button>
        )}
        {isSuperAdmin && (
          <button onClick={() => setLinkOpen(true)} className="bg-we-800 hover:bg-we-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5">
            <UserPlus className="w-4 h-4" /><span>ربط مستخدم / محامٍ جديد</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-purple-100 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-we-800 text-white">
              <tr>
                <th className="py-3 px-3 text-right">الاسم والمسمى</th>
                <th className="py-3 px-3 text-right">النطاق / الإدارة</th>
                <th className="py-3 px-3 text-center">الصلاحية</th>
                <th className="py-3 px-3 text-center">القضايا المسندة</th>
                <th className="py-3 px-3 text-center">محجوزة للحكم</th>
                <th className="py-3 px-3 text-center">عاجلة (7 أيام)</th>
                <th className="py-3 px-3 text-center">المطالبات</th>
                <th className="py-3 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-50">
              {rows.map((r) => (
                <tr key={r.profile.id} className="hover:bg-we-50/70">
                  <td className="py-2.5 px-3">
                    <div className="font-extrabold text-we-900">{r.profile.full_name}</div>
                    <div className="text-[11px] text-slate-500">{r.profile.job_title || '—'}</div>
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{r.profile.department?.name_ar || r.profile.region?.name_ar || 'القطاع العام'}</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-2 py-0.5 rounded-full bg-purple-100 text-we-800 font-bold">{ROLE_LABELS[r.profile.role]}</span></td>
                  <td className="py-2.5 px-3 text-center font-extrabold text-we-800">{r.total}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-rose-700">{r.reserved}</td>
                  <td className="py-2.5 px-3 text-center font-bold">{r.urgent}</td>
                  <td className="py-2.5 px-3 text-center font-semibold">{fmtMoney(r.claims)}</td>
                  <td className="py-2.5 px-3 text-center">
                    <div className="flex justify-center gap-1">
                      <button onClick={() => onViewLawyerCases(r.profile.id)} className="p-1.5 rounded-lg bg-we-100 text-we-800"><Eye className="w-3.5 h-3.5" /></button>
                      {isSuperAdmin && (
                        <button
                          onClick={() => {
                            setEditing(r.profile);
                            setEditForm({
                              full_name: r.profile.full_name,
                              employee_no: r.profile.employee_no ?? '',
                              job_title: r.profile.job_title ?? '',
                              role: r.profile.role,
                              region_id: r.profile.region_id ?? '',
                              department_id: r.profile.department_id ?? '',
                              is_active: r.profile.is_active,
                            });
                          }}
                          className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {linkOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">ربط مستخدم / محامٍ جديد</h3>
              <button onClick={() => setLinkOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleLink} className="p-5 space-y-3 text-xs">
              <input type="email" required placeholder="البريد الإلكتروني المسجل في Supabase Auth" value={linkForm.email} onChange={(e) => setLinkForm({ ...linkForm, email: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="الاسم الكامل" value={linkForm.full_name} onChange={(e) => setLinkForm({ ...linkForm, full_name: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2" />
                <input placeholder="الرقم الوظيفي" value={linkForm.employee_no} onChange={(e) => setLinkForm({ ...linkForm, employee_no: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2" />
              </div>
              <select value={linkForm.role} onChange={(e) => setLinkForm({ ...linkForm, role: e.target.value as UserRole })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {ALL_ROLES.map((rl) => <option key={rl} value={rl}>{ROLE_LABELS[rl]}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={linkForm.region_id} onChange={(e) => setLinkForm({ ...linkForm, region_id: e.target.value ? Number(e.target.value) : '' })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- المنطقة --</option>
                  {lookups.regions.map((rg) => <option key={rg.id} value={rg.id}>{rg.name_ar}</option>)}
                </select>
                <select value={linkForm.department_id} onChange={(e) => setLinkForm({ ...linkForm, department_id: e.target.value ? Number(e.target.value) : '' })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- الإدارة --</option>
                  {lookups.departments.map((d) => <option key={d.id} value={d.id}>{d.name_ar}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setLinkOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-we-800 text-white font-bold">ربط وتفعيل</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-we-800 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">تعديل الصلاحيات: {editing.full_name}</h3>
              <button onClick={() => setEditing(null)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleEdit} className="p-5 space-y-3 text-xs">
              <input required value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} className="w-full border border-purple-200 rounded-xl px-3 py-2" />
              <select value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                {ALL_ROLES.map((rl) => <option key={rl} value={rl}>{ROLE_LABELS[rl]}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={editForm.region_id} onChange={(e) => setEditForm({ ...editForm, region_id: e.target.value ? Number(e.target.value) : '' })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- المنطقة --</option>
                  {lookups.regions.map((rg) => <option key={rg.id} value={rg.id}>{rg.name_ar}</option>)}
                </select>
                <select value={editForm.department_id} onChange={(e) => setEditForm({ ...editForm, department_id: e.target.value ? Number(e.target.value) : '' })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">-- الإدارة --</option>
                  {lookups.departments.map((d) => <option key={d.id} value={d.id}>{d.name_ar}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 font-bold">
                <input type="checkbox" checked={editForm.is_active} onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })} />
                <span>الحساب نشط</span>
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-we-800 text-white font-bold flex items-center gap-1"><Save className="w-4 h-4" /><span>حفظ</span></button>
              </div>
            </form>
          </div>
        </div>
      )}

      {bulkOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="bg-indigo-700 text-white px-5 py-3 flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2"><CheckSquare className="w-4 h-4" /><span>توزيع جماعي ({unassigned.length} قضية غير موزعة)</span></h3>
              <button onClick={() => setBulkOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleBulk} className="p-5 flex-1 flex flex-col gap-3 overflow-hidden text-xs">
              <select required value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value)} className="border border-indigo-300 rounded-xl px-3 py-2 bg-indigo-50 font-bold">
                <option value="">-- اختر المحامي المستلم --</option>
                {profiles.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
              </select>
              <div className="flex-1 overflow-y-auto border rounded-xl">
                <table className="w-full">
                  <tbody className="divide-y">
                    {unassigned.slice(0, 100).map((c) => (
                      <tr key={c.id} onClick={() => setSelectedIds((prev) => prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id])} className="cursor-pointer hover:bg-we-50">
                        <td className="p-2 text-center"><input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => {}} /></td>
                        <td className="p-2 font-bold text-we-800">{c.case_code}</td>
                        <td className="p-2">{c.department?.name_ar}</td>
                        <td className="p-2 truncate max-w-[260px]">{c.plaintiff} — {c.subject_details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBulkOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">إلغاء</button>
                <button type="submit" disabled={saving || !bulkTarget || selectedIds.length === 0} className="px-5 py-2 rounded-xl bg-indigo-700 text-white font-bold">إسناد ({selectedIds.length}) قضية</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
