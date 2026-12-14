import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  FolderOpen,
  Pencil,
  Trash2,
  ArrowUpDown,
  Columns3,
  Briefcase,
} from 'lucide-react';
import type { LegalCase, LookupsBundle, UserProfile } from '../types/legal';
import { COMPANY_ROLES, fmtMoney, statusBadgeClass } from '../utils/legalHelpers';
import { bulkAssignCasesToLawyer } from '../services/legalService';
import { useFeedback } from '../contexts/FeedbackContext';
import { EmptyState } from './ui/Primitives';

interface CasesTabProps {
  cases: LegalCase[];
  lookups: LookupsBundle;
  lawyers: UserProfile[];
  initialLawyerFilter?: string;
  canWrite: boolean;
  canDelete: boolean;
  onEdit: (c: LegalCase) => void;
  onOpenProfile: (c: LegalCase) => void;
  onDelete: (c: LegalCase) => void;
  onRefresh: () => Promise<void>;
  onFilteredChange?: (filtered: LegalCase[]) => void;
}

type SortKey = 'case_code' | 'dept' | 'case_no' | 'claim_amount' | 'next_session_date';

export const CasesTab: React.FC<CasesTabProps> = ({
  cases,
  lookups,
  lawyers,
  initialLawyerFilter = '',
  canWrite,
  canDelete,
  onEdit,
  onOpenProfile,
  onDelete,
  onRefresh,
  onFilteredChange,
}) => {
  const { toast } = useFeedback();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [role, setRole] = useState('');
  const [degreeId, setDegreeId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [lawyerFilter, setLawyerFilter] = useState(initialLawyerFilter);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Sorting
  const [sortKey, setSortKey] = useState<SortKey>('case_code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Column visibility
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [cols, setCols] = useState({
    dept: true,
    degree: true,
    court: true,
    claim: true,
    session: true,
  });

  // Multi-select bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkLawyerId, setBulkLawyerId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Debounce search (180ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setPage(1);
    }, 180);
    return () => clearTimeout(t);
  }, [searchInput]);

  const lawyerNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    lawyers.forEach((l) => (m[l.id] = l.full_name));
    return m;
  }, [lawyers]);

  const filtered = useMemo(() => {
    const res = cases.filter((c) => {
      if (role && c.company_role !== role) return false;
      if (degreeId && String(c.degree_id) !== degreeId) return false;
      if (typeId && String(c.case_type_id) !== typeId) return false;
      if (statusId && String(c.status_id) !== statusId) return false;
      if (lawyerFilter === 'UNASSIGNED' && c.assigned_lawyer_id) return false;
      if (lawyerFilter && lawyerFilter !== 'UNASSIGNED' && c.assigned_lawyer_id !== lawyerFilter) {
        return false;
      }
      if (debouncedSearch) {
        const hay = `${c.case_code} ${c.case_no ?? ''} ${c.case_year ?? ''} ${
          c.court?.name_ar ?? ''
        } ${c.plaintiff ?? ''} ${c.defendant ?? ''} ${c.subject_details ?? ''}`.toLowerCase();
        if (!hay.includes(debouncedSearch)) return false;
      }
      return true;
    });

    const sorted = [...res].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'case_code') cmp = a.case_code.localeCompare(b.case_code);
      else if (sortKey === 'dept') cmp = (a.department?.name_ar ?? '').localeCompare(b.department?.name_ar ?? '');
      else if (sortKey === 'case_no') cmp = (a.case_no ?? '').localeCompare(b.case_no ?? '');
      else if (sortKey === 'claim_amount') cmp = Number(a.claim_amount || 0) - Number(b.claim_amount || 0);
      else if (sortKey === 'next_session_date') cmp = (a.next_session_date ?? '9999').localeCompare(b.next_session_date ?? '9999');
      return sortDir === 'asc' ? cmp : -cmp;
    });

    onFilteredChange?.(sorted);
    return sorted;
  }, [cases, debouncedSearch, role, degreeId, typeId, statusId, lawyerFilter, sortKey, sortDir, onFilteredChange]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectPage = () => {
    const pageIds = slice.map((c) => c.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    else setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  const handleBulkAssign = async () => {
    if (!bulkLawyerId || selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkAssignCasesToLawyer(selectedIds, bulkLawyerId);
      toast.success('تم الإسناد الجماعي بنجاح', `أُسندت (${selectedIds.length}) قضية للمحامي المحدد.`);
      setSelectedIds([]);
      setBulkLawyerId('');
      await onRefresh();
    } catch (err) {
      toast.error('تعذر الإسناد الجماعي', (err as Error).message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Advanced Filter Bar */}
      <div className="ent-card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="بحث فوري برقم الدعوى، الكود، الخصم، المحكمة، الموضوع..."
              className="ent-input pr-9"
            />
          </div>
          <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="ent-select">
            <option value="">كل المواقف القانونية</option>
            {COMPANY_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={degreeId} onChange={(e) => { setDegreeId(e.target.value); setPage(1); }} className="ent-select">
            <option value="">كل درجات التقاضي</option>
            {lookups.degrees.map((d) => <option key={d.id} value={d.id}>{d.name_ar}</option>)}
          </select>
          <select value={typeId} onChange={(e) => { setTypeId(e.target.value); setPage(1); }} className="ent-select">
            <option value="">كل أنواع الدعاوى</option>
            {lookups.caseTypes.map((t) => <option key={t.id} value={t.id}>{t.name_ar}</option>)}
          </select>
          <select value={statusId} onChange={(e) => { setStatusId(e.target.value); setPage(1); }} className="ent-select">
            <option value="">كل حالات الدعوى</option>
            {lookups.statuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <select value={lawyerFilter} onChange={(e) => { setLawyerFilter(e.target.value); setPage(1); }} className="ent-select py-1.5">
              <option value="">كل المحامين</option>
              <option value="UNASSIGNED">غير موزع على محامٍ</option>
              {lawyers.map((l) => <option key={l.id} value={l.id}>{l.full_name}</option>)}
            </select>

            <div className="relative">
              <button onClick={() => setColMenuOpen((v) => !v)} className="ent-btn-secondary py-1.5 px-3">
                <Columns3 className="w-3.5 h-3.5" />
                <span>الأعمدة الظاهرة</span>
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl p-2.5 z-30 space-y-1.5 text-xs">
                  {(
                    [
                      ['dept', 'الإدارة القانونية'],
                      ['degree', 'الدرجة والنوع'],
                      ['court', 'المحكمة الموحدة'],
                      ['claim', 'المطالبة المالية'],
                      ['session', 'الجلسة القادمة'],
                    ] as Array<[keyof typeof cols, string]>
                  ).map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={cols[k]}
                        onChange={(e) => setCols({ ...cols, [k]: e.target.checked })}
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => {
                setSearchInput('');
                setRole('');
                setDegreeId('');
                setTypeId('');
                setStatusId('');
                setLawyerFilter('');
                setPage(1);
              }}
              className="ent-btn-secondary py-1.5 px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة تعيين</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>النتائج: <strong className="text-slate-900">{filtered.length}</strong> قضية</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="ent-select py-1">
              <option value={25}>25 / صفحة</option>
              <option value={50}>50 / صفحة</option>
              <option value={100}>100 / صفحة</option>
            </select>
          </div>
        </div>
      </div>

      {/* Contextual Bulk Action Bar */}
      {canWrite && selectedIds.length > 0 && (
        <div className="ent-card p-3 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-3 animate-slide-up">
          <div className="text-xs font-bold flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-purple-300" />
            <span>تم تحديد ({selectedIds.length}) قضية للإجراء الجماعي</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={bulkLawyerId}
              onChange={(e) => setBulkLawyerId(e.target.value)}
              className="bg-slate-800 border border-slate-600 text-white text-xs rounded-lg px-3 py-1.5"
            >
              <option value="">-- اختر المحامي المستلم --</option>
              {lawyers.filter((l) => l.is_active).map((l) => (
                <option key={l.id} value={l.id}>{l.full_name}</option>
              ))}
            </select>
            <button onClick={handleBulkAssign} disabled={!bulkLawyerId || bulkBusy} className="ent-btn-brand py-1.5">
              {bulkBusy ? 'جاري الإسناد...' : 'إسناد المحدد'}
            </button>
            <button onClick={() => setSelectedIds([])} className="text-xs text-slate-300 hover:text-white px-2">
              إلغاء التحديد
            </button>
          </div>
        </div>
      )}

      {/* Enterprise Data Table */}
      <div className="ent-card overflow-hidden">
        <div className="overflow-x-auto max-h-[68vh]">
          <table className="w-full text-xs">
            <thead className="ent-table-head">
              <tr>
                {canWrite && (
                  <th className="py-3 px-2.5 text-center w-9">
                    <input
                      type="checkbox"
                      checked={slice.length > 0 && slice.every((c) => selectedIds.includes(c.id))}
                      onChange={toggleSelectPage}
                    />
                  </th>
                )}
                <th onClick={() => toggleSort('case_code')} className="py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">الكود <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                {cols.dept && (
                  <th onClick={() => toggleSort('dept')} className="py-3 px-2.5 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">الإدارة <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                )}
                <th onClick={() => toggleSort('case_no')} className="py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">رقم / سنة <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                {cols.degree && <th className="py-3 px-2.5 text-center whitespace-nowrap">الدرجة والنوع</th>}
                {cols.court && <th className="py-3 px-2.5 text-right">المحكمة الموحدة</th>}
                <th className="py-3 px-2.5 text-right">الخصم والموضوع</th>
                {cols.claim && (
                  <th onClick={() => toggleSort('claim_amount')} className="py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">المطالبة <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                )}
                <th className="py-3 px-2.5 text-center whitespace-nowrap">الحالة</th>
                {cols.session && (
                  <th onClick={() => toggleSort('next_session_date')} className="py-3 px-2.5 text-center cursor-pointer hover:text-slate-900 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">الجلسة <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                )}
                <th className="py-3 px-2.5 text-center whitespace-nowrap">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {slice.length === 0 ? (
                <tr>
                  <td colSpan={11}>
                    <EmptyState
                      title="لا توجد قضايا مطابقة"
                      description="يمكنك تعديل معايير البحث أو إضافة قضية جديدة أو استيراد ملف Excel من تبويب الإدارة."
                    />
                  </td>
                </tr>
              ) : (
                slice.map((c) => {
                  const opponent = c.company_role.includes('ضد الشركة') ? c.plaintiff : c.defendant;
                  const checked = selectedIds.includes(c.id);
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-slate-50/90 transition ${checked ? 'bg-purple-50/40' : ''}`}
                    >
                      {canWrite && (
                        <td className="py-2.5 px-2.5 text-center">
                          <input type="checkbox" checked={checked} onChange={() => toggleSelectRow(c.id)} />
                        </td>
                      )}
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        <button
                          onClick={() => onOpenProfile(c)}
                          className="font-bold text-[#5C2D91] hover:underline tabular-nums"
                        >
                          {c.case_code}
                        </button>
                      </td>
                      {cols.dept && (
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{c.department?.name_ar}</div>
                          <div className={`text-[10px] font-bold ${c.company_role.includes('ضد الشركة') ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {c.company_role.includes('ضد الشركة') ? 'ضد الشركة' : 'من الشركة'}
                          </div>
                        </td>
                      )}
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap font-bold text-slate-900 tabular-nums">
                        {c.case_no || '—'} / {c.case_year || '—'}
                      </td>
                      {cols.degree && (
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{c.degree?.name_ar}</div>
                          <div className="text-[11px] text-slate-500">{c.case_type?.name_ar}</div>
                        </td>
                      )}
                      {cols.court && (
                        <td className="py-2.5 px-2.5 max-w-[180px] truncate text-slate-700" title={c.court?.name_ar ?? ''}>
                          {c.court?.name_ar || '—'}
                        </td>
                      )}
                      <td
                        onClick={() => onOpenProfile(c)}
                        className="py-2.5 px-2.5 max-w-[230px] cursor-pointer"
                      >
                        <div className="font-bold text-slate-900 truncate">{opponent || '—'}</div>
                        <div className="text-[11px] text-slate-500 truncate">{c.subject_details || '—'}</div>
                        {c.assigned_lawyer_id && lawyerNameMap[c.assigned_lawyer_id] && (
                          <div className="text-[10px] font-semibold text-slate-600 mt-0.5">
                            المحامي: {lawyerNameMap[c.assigned_lawyer_id]}
                          </div>
                        )}
                      </td>
                      {cols.claim && (
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap font-semibold text-slate-800 tabular-nums">
                          {fmtMoney(c.claim_amount)}
                        </td>
                      )}
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${statusBadgeClass(c.status?.name_ar)}`}>
                          {c.status?.name_ar || '—'}
                        </span>
                      </td>
                      {cols.session && (
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap font-semibold text-slate-700 tabular-nums">
                          {c.next_session_date || '—'}
                        </td>
                      )}
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => onOpenProfile(c)} title="فتح الملف القضائي الشامل" className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-[#0F172A] hover:text-white transition">
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                          {canWrite && (
                            <button onClick={() => onEdit(c)} title="تعديل" className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition">
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button onClick={() => onDelete(c)} title="حذف آمن" className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition">
                              <Trash2 className="w-3.5 h-3.5" />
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

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
          <span>صفحة {safePage} من {totalPages} (عرض {slice.length} من {filtered.length})</span>
          <div className="flex gap-1.5">
            <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="ent-btn-secondary py-1 px-3">السابق</button>
            <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} className="ent-btn-secondary py-1 px-3">التالي</button>
          </div>
        </div>
      </div>
    </div>
  );
};
