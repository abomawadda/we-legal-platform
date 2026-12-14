import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Building2, Upload, Download, Plus, CheckCircle2, Database } from 'lucide-react';
import type { LookupsBundle } from '../types/legal';
import {
  addCourt,
  addDepartment,
  addRegion,
  addSubjectCategory,
  bulkInsertCases,
} from '../services/legalService';
import { useFeedback } from '../contexts/FeedbackContext';

interface MasterAdminTabProps {
  lookups: LookupsBundle;
  isSuperAdmin: boolean;
  userId?: string;
  onRefresh: () => Promise<void>;
}

interface ParsedImportRow {
  department_id: number;
  deptName: string;
  company_role: string;
  case_no: string | null;
  case_year: string | null;
  year_system: string;
  degree_id: number | null;
  case_type_id: number | null;
  court_id: number | null;
  subject_category_id: number | null;
  subject_details: string | null;
  claim_amount: number;
  plaintiff: string | null;
  defendant: string | null;
  status_id: number | null;
  next_session_date: string | null;
  last_procedure: string | null;
  current_reason: string | null;
  valid: boolean;
  warning?: string;
}

export const MasterAdminTab: React.FC<MasterAdminTabProps> = ({
  lookups,
  isSuperAdmin,
  userId,
  onRefresh,
}) => {
  const { toast } = useFeedback();
  // Hierarchy & Lookups forms
  const [regionCode, setRegionCode] = useState('');
  const [regionName, setRegionName] = useState('');
  const [deptRegionId, setDeptRegionId] = useState<number>(lookups.regions[0]?.id ?? 1);
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [courtName, setCourtName] = useState('');
  const [subjName, setSubjName] = useState('');

  // Smart Excel Importer state
  const [previewRows, setPreviewRows] = useState<ParsedImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importDoneMsg, setImportDoneMsg] = useState<string | null>(null);

  const downloadTemplate = () => {
    const sample = [
      {
        'الإدارة القانونية': lookups.departments[0]?.name_ar || 'الدقهلية',
        'الموقف القانوني': 'مدعى عليها / مطعون ضدها (ضد الشركة)',
        'رقم الدعوى': '1234',
        'السنة': '2026',
        'درجة التقاضي': 'أول درجة - كلي',
        'نوع الدعوى': 'مدني',
        'المحكمة الموحدة': 'محكمة المنصورة الابتدائية',
        'التصنيف الموضوعي': 'تعويضات متنوعة',
        'موضوع القضية': 'مثال لموضوع دعوى',
        'القيمة المالية (ج.م)': 50000,
        'المدعي': 'اسم المدعي',
        'المدعى عليه': 'الشركة المصرية للاتصالات',
        'حالة الدعوى': 'أول جلسة / قيد التحضير',
        'تاريخ الجلسة القادمة': '2026-12-30',
        'الإجراءات': '',
        'سبب التداول': '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, 'قالب_القضايا');
    XLSX.writeFile(wb, 'قالب_استيراد_القضايا_WE.xlsx');
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImportDoneMsg(null);
    const buf = await f.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

    const findId = (arr: Array<{ id: number; name_ar: string }>, val: unknown) => {
      const s = String(val || '').trim();
      if (!s) return null;
      return arr.find((x) => x.name_ar === s || x.name_ar.includes(s))?.id ?? null;
    };

    const parsed: ParsedImportRow[] = raw.map((r) => {
      const dName = String(r['الإدارة القانونية'] || r['الإدارة'] || '').trim();
      const deptId = findId(lookups.departments, dName) ?? lookups.departments[0]?.id ?? 1;
      const roleRaw = String(r['الموقف القانوني'] || '').trim();
      const company_role =
        roleRaw.includes('من الشركة')
          ? 'مدعية / طاعنة (من الشركة)'
          : roleRaw === 'أخرى'
          ? 'أخرى'
          : 'مدعى عليها / مطعون ضدها (ضد الشركة)';
      const yr = String(r['السنة'] || '').trim() || null;
      const dtRaw = String(r['تاريخ الجلسة القادمة'] || r['تاريخ الجلسة'] || '').trim();
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dtRaw) ? dtRaw : null;

      return {
        department_id: deptId,
        deptName: lookups.departments.find((d) => d.id === deptId)?.name_ar ?? dName,
        company_role,
        case_no: String(r['رقم الدعوى'] || '').trim() || null,
        case_year: yr,
        year_system: yr?.includes('ق') ? 'سنة قضائية' : 'سنة ميلادية',
        degree_id: findId(lookups.degrees, r['درجة التقاضي']),
        case_type_id: findId(lookups.caseTypes, r['نوع الدعوى']),
        court_id: findId(lookups.courts, r['المحكمة الموحدة'] || r['المحكمة']),
        subject_category_id: findId(lookups.subjectCategories, r['التصنيف الموضوعي']),
        subject_details: String(r['موضوع القضية'] || '').trim() || null,
        claim_amount: Number(r['القيمة المالية (ج.م)'] || 0) || 0,
        plaintiff: String(r['المدعي'] || '').trim() || null,
        defendant: String(r['المدعى عليه'] || 'الشركة المصرية للاتصالات').trim() || null,
        status_id: findId(lookups.statuses, r['حالة الدعوى']) ?? lookups.statuses[0]?.id ?? null,
        next_session_date: validDate,
        last_procedure: String(r['الإجراءات'] || '').trim() || null,
        current_reason: String(r['سبب التداول'] || '').trim() || null,
        valid: Boolean(deptId),
        warning: !findId(lookups.departments, dName) ? `تم توجيهها افتراضيًا لـ ${lookups.departments[0]?.name_ar}` : undefined,
      };
    });
    setPreviewRows(parsed);
  };

  const handleConfirmImport = async () => {
    if (previewRows.length === 0) return;
    setImporting(true);
    try {
      const payload = previewRows.map(({ deptName: _dn, valid: _v, warning: _w, ...row }) => ({
        ...row,
        created_by: userId ?? null,
      }));
      const count = await bulkInsertCases(payload);
      setImportDoneMsg(`تم استيراد ${count} قضية بنجاح وتوليد أكوادها تلقائيًا!`);
      toast.success('اكتمل استيراد القضايا بنجاح', `تمت إضافة ${count} قضية وتوليد أكوادها تلقائيًا.`);
      setPreviewRows([]);
      await onRefresh();
    } catch (err) {
      toast.error('تعذر استيراد ملف Excel', (err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Smart Excel Importer */}
      <div className="bg-white border border-purple-100 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-we-800 flex items-center gap-2">
              <Database className="w-4 h-4" />
              <span>أداة استيراد وتفريغ شيتات القضايا الذكية (Excel Importer)</span>
            </h3>
            <p className="text-slate-500 mt-0.5">
              استورد أي شيت Excel من الإدارات، مع مطابقة تلقائية للقوائم المرجعية ومعاينة قبل الحفظ.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={downloadTemplate} className="bg-we-100 hover:bg-purple-200 text-we-800 font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5">
              <Download className="w-4 h-4" /><span>تحميل القالب القياسي</span>
            </button>
            <label className="bg-we-800 hover:bg-we-700 text-white font-bold px-4 py-2 rounded-xl cursor-pointer flex items-center gap-1.5">
              <Upload className="w-4 h-4" /><span>اختيار ملف Excel (.xlsx)</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelFile} className="hidden" />
            </label>
          </div>
        </div>

        {importDoneMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold rounded-xl p-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /><span>{importDoneMsg}</span>
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="space-y-3 border-t border-purple-100 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-we-900">معاينة السجلات الجاهزة للاستيراد: {previewRows.length} قضية</span>
              <button
                onClick={handleConfirmImport}
                disabled={importing}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 rounded-xl"
              >
                {importing ? 'جاري الاستيراد...' : `اعتماد واستيراد (${previewRows.length}) قضية`}
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto border border-purple-100 rounded-xl">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-100 sticky top-0">
                  <tr>
                    <th className="p-2 text-right">الإدارة</th>
                    <th className="p-2 text-center">رقم / سنة</th>
                    <th className="p-2 text-right">المدعي</th>
                    <th className="p-2 text-right">الموضوع</th>
                    <th className="p-2 text-center">الجلسة</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {previewRows.slice(0, 30).map((r, i) => (
                    <tr key={i}>
                      <td className="p-2 font-bold">{r.deptName}</td>
                      <td className="p-2 text-center">{r.case_no}/{r.case_year}</td>
                      <td className="p-2">{r.plaintiff}</td>
                      <td className="p-2 truncate max-w-[240px]">{r.subject_details}</td>
                      <td className="p-2 text-center">{r.next_session_date || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Master Lookups & Nationwide Hierarchy Admin (Super Admin) */}
      {isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-purple-100 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold text-we-800 flex items-center gap-2">
              <Building2 className="w-4 h-4" /><span>إدارة الهيكل التنظيمي (المناطق والإدارات)</span>
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!lookups.sectors[0]) return;
                await addRegion(lookups.sectors[0].id, regionCode, regionName);
                setRegionCode(''); setRegionName(''); await onRefresh();
              }}
              className="grid grid-cols-3 gap-2"
            >
              <input required placeholder="كود المنطقة (REG-XX)" value={regionCode} onChange={(e) => setRegionCode(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2" />
              <input required placeholder="اسم الإدارة العامة / المنطقة" value={regionName} onChange={(e) => setRegionName(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2" />
              <button type="submit" className="bg-we-800 text-white font-bold rounded-xl px-3 py-2 flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /><span>إضافة منطقة</span></button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addDepartment(deptRegionId, deptCode, deptName);
                setDeptCode(''); setDeptName(''); await onRefresh();
              }}
              className="grid grid-cols-4 gap-2 pt-2 border-t border-purple-50"
            >
              <select value={deptRegionId} onChange={(e) => setDeptRegionId(Number(e.target.value))} className="border border-purple-200 rounded-xl px-2 py-2 bg-white">
                {lookups.regions.map((r) => <option key={r.id} value={r.id}>{r.name_ar}</option>)}
              </select>
              <input required placeholder="كود (DK)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2" />
              <input required placeholder="اسم الإدارة القانونية" value={deptName} onChange={(e) => setDeptName(e.target.value)} className="border border-purple-200 rounded-xl px-2.5 py-2" />
              <button type="submit" className="bg-indigo-700 text-white font-bold rounded-xl px-3 py-2 flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /><span>إضافة إدارة</span></button>
            </form>
          </div>

          <div className="bg-white border border-purple-100 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-extrabold text-we-800">إدارة المحاكم والتصنيفات المرجعية</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addCourt(courtName);
                setCourtName(''); await onRefresh();
              }}
              className="flex gap-2"
            >
              <input required placeholder="اسم المحكمة الموحدة الجديدة..." value={courtName} onChange={(e) => setCourtName(e.target.value)} className="flex-1 border border-purple-200 rounded-xl px-3 py-2" />
              <button type="submit" className="bg-we-800 text-white font-bold rounded-xl px-4 py-2">إضافة محكمة</button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await addSubjectCategory(subjName);
                setSubjName(''); await onRefresh();
              }}
              className="flex gap-2 pt-2 border-t border-purple-50"
            >
              <input required placeholder="تصنيف موضوعي جديد..." value={subjName} onChange={(e) => setSubjName(e.target.value)} className="flex-1 border border-purple-200 rounded-xl px-3 py-2" />
              <button type="submit" className="bg-indigo-700 text-white font-bold rounded-xl px-4 py-2">إضافة تصنيف</button>
            </form>

            <div className="grid grid-cols-3 gap-2 pt-2 text-center">
              <div className="bg-we-50 rounded-xl p-2"><div className="text-lg font-extrabold text-we-800">{lookups.regions.length}</div><div className="text-slate-500">مناطق</div></div>
              <div className="bg-we-50 rounded-xl p-2"><div className="text-lg font-extrabold text-we-800">{lookups.departments.length}</div><div className="text-slate-500">إدارات</div></div>
              <div className="bg-we-50 rounded-xl p-2"><div className="text-lg font-extrabold text-we-800">{lookups.courts.length}</div><div className="text-slate-500">محاكم</div></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
