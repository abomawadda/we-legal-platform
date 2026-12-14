import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Printer,
  X,
  Calendar,
  FileText,
  Upload,
  ExternalLink,
  Trash2,
  GitBranch,
  Users,
  Plus,
  CornerDownLeft,
} from 'lucide-react';
import type {
  CaseDocumentRecord,
  CasePartyLink,
  HearingRecord,
  LegalCase,
  LookupsBundle,
  PartyRecord,
} from '../types/legal';
import {
  addHearingRecord,
  addPartyToCase,
  deleteCaseDocument,
  fetchCaseDocuments,
  fetchCaseHearings,
  fetchCaseParties,
  getDocumentSignedUrl,
  removePartyFromCase,
  uploadCaseDocument,
} from '../services/legalService';
import { DOC_TYPES, fmtMoney } from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface CaseDossierModalProps {
  caseItem: LegalCase | null;
  allCases: LegalCase[];
  lookups: LookupsBundle;
  canWrite: boolean;
  userId?: string;
  onSelectLinkedCase: (c: LegalCase) => void;
  onCreateChildAppeal: (parentCase: LegalCase) => void;
  onRefreshCases: () => Promise<void>;
  onClose: () => void;
}

const PARTY_TYPES: PartyRecord['party_type'][] = [
  'فرد',
  'موظف / سابق',
  'شركة / مقاول',
  'جهة حكومية',
  'ورثة',
];

const PARTY_ROLES: CasePartyLink['party_role'][] = [
  'مدعي',
  'مدعى عليه',
  'خصم مدخل',
  'مستأنف',
  'مستأنف ضده',
  'طاعن',
  'مطعون ضده',
];

function fmtBytes(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CaseDossierModal: React.FC<CaseDossierModalProps> = ({
  caseItem,
  allCases,
  lookups,
  canWrite,
  userId,
  onSelectLinkedCase,
  onCreateChildAppeal,
  onRefreshCases,
  onClose,
}) => {
  const { toast, confirm } = useFeedback();
  const [innerTab, setInnerTab] = useState<'dossier' | 'hearings' | 'parties' | 'dms'>('dossier');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [hearings, setHearings] = useState<HearingRecord[]>([]);
  const [parties, setParties] = useState<CasePartyLink[]>([]);
  const [docs, setDocs] = useState<CaseDocumentRecord[]>([]);
  const [busy, setBusy] = useState(false);

  // Quick Hearing form inside dossier
  const [hForm, setHForm] = useState({
    hearing_date: new Date().toISOString().slice(0, 10),
    next_hearing_date: '',
    status_id: '' as number | '',
    procedure_summary: '',
    adjournment_reason: '',
  });

  // Multi-Party form
  const [pForm, setPForm] = useState({
    fullName: '',
    partyType: 'فرد' as PartyRecord['party_type'],
    partyRole: 'خصم مدخل' as CasePartyLink['party_role'],
    nationalOrEmpId: '',
    phone: '',
    address: '',
  });

  // DMS upload form
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<string>(DOC_TYPES[0]);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!caseItem) return;
    setInnerTab('dossier');
    setHForm({
      hearing_date: caseItem.next_session_date || new Date().toISOString().slice(0, 10),
      next_hearing_date: '',
      status_id: caseItem.status_id ?? '',
      procedure_summary: '',
      adjournment_reason: '',
    });

    QRCode.toDataURL(
      `WE-LEGAL|${caseItem.case_code}|${caseItem.case_no ?? ''}/${caseItem.case_year ?? ''}`,
      { width: 84, margin: 1, color: { dark: '#3B1E6D', light: '#FFFFFF' } }
    )
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));

    fetchCaseHearings(caseItem.id).then(setHearings).catch(() => setHearings([]));
    fetchCaseParties(caseItem.id).then(setParties).catch(() => setParties([]));
    fetchCaseDocuments(caseItem.id).then(setDocs).catch(() => setDocs([]));
  }, [caseItem]);

  const linkedTree = useMemo(() => {
    if (!caseItem) return { parent: null as LegalCase | null, children: [] as LegalCase[] };
    const parent = caseItem.parent_case_id
      ? allCases.find((c) => c.id === caseItem.parent_case_id) ?? null
      : null;
    const children = allCases.filter((c) => c.parent_case_id === caseItem.id);
    return { parent, children };
  }, [caseItem, allCases]);

  if (!caseItem) return null;

  const handleAddHearing = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await addHearingRecord({
        case_id: caseItem.id,
        hearing_date: hForm.hearing_date,
        next_hearing_date: hForm.next_hearing_date || null,
        procedure_summary: hForm.procedure_summary.trim() || null,
        adjournment_reason: hForm.adjournment_reason.trim() || null,
        status_id: hForm.status_id ? Number(hForm.status_id) : null,
        created_by: userId ?? null,
      });
      setHForm({
        hearing_date: hForm.next_hearing_date || new Date().toISOString().slice(0, 10),
        next_hearing_date: '',
        status_id: hForm.status_id,
        procedure_summary: '',
        adjournment_reason: '',
      });
      setHearings(await fetchCaseHearings(caseItem.id));
      await onRefreshCases();
      toast.success('تم إثبات الجلسة بالسجل التاريخي', 'تم تحديث موعد وتفاصيل الجلسة على القضية تلقائيًا.');
    } catch (err) {
      toast.error('تعذر حفظ الجلسة', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pForm.fullName.trim()) return;
    setBusy(true);
    try {
      await addPartyToCase({
        caseId: caseItem.id,
        departmentId: caseItem.department_id,
        fullName: pForm.fullName,
        partyType: pForm.partyType,
        partyRole: pForm.partyRole,
        nationalOrEmpId: pForm.nationalOrEmpId,
        phone: pForm.phone,
        address: pForm.address,
      });
      setPForm({
        fullName: '',
        partyType: 'فرد',
        partyRole: 'خصم مدخل',
        nationalOrEmpId: '',
        phone: '',
        address: '',
      });
      setParties(await fetchCaseParties(caseItem.id));
      toast.success('تمت إضافة الطرف بنجاح', `أُضيف (${pForm.fullName}) كـ ${pForm.partyRole}.`);
    } catch (err) {
      toast.error('تعذر إضافة الطرف', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveParty = async (link: CasePartyLink) => {
    const ok = await confirm({
      title: 'إزالة طرف من القضية',
      message: `هل أنت متأكد من إزالة "${link.party?.full_name}" (${link.party_role}) من أطراف القضية؟`,
      confirmLabel: 'نعم، إزالة الطرف',
      variant: 'danger',
    });
    if (!ok) return;
    await removePartyFromCase(link.case_id, link.party_id, link.party_role);
    setParties(await fetchCaseParties(caseItem.id));
    toast.info('تمت إزالة الطرف من القضية');
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !docTitle.trim()) return;
    setBusy(true);
    try {
      await uploadCaseDocument({
        caseId: caseItem.id,
        caseCode: caseItem.case_code,
        docTitle,
        docType,
        file,
        userId,
      });
      setDocTitle('');
      setFile(null);
      setDocs(await fetchCaseDocuments(caseItem.id));
      toast.success('تم رفع المستند للأرشيف السحابي', 'يمكنك معاينته أو تحميله في أي وقت.');
    } catch (err) {
      toast.error('تعذر رفع المستند', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async (doc: CaseDocumentRecord) => {
    try {
      const url = await getDocumentSignedUrl(doc.storage_path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error('تعذر فتح المستند', (err as Error).message);
    }
  };

  const handleDeleteDoc = async (doc: CaseDocumentRecord) => {
    const ok = await confirm({
      title: 'حذف مستند من الأرشيف',
      message: `سيتم حذف المستند "${doc.doc_title}" نهائيًا من الأرشيف السحابي للقضية. هل تريد المتابعة؟`,
      confirmLabel: 'حذف المستند',
      variant: 'danger',
    });
    if (!ok) return;
    await deleteCaseDocument(doc);
    setDocs(await fetchCaseDocuments(caseItem.id));
    toast.info('تم حذف المستند من الأرشيف');
  };

  return (
    <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="bg-we-800 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-extrabold text-sm ml-2">ملف 360° — {caseItem.case_code}</h3>
            <div className="flex bg-white/10 rounded-lg p-0.5 text-[11px]">
              <button
                onClick={() => setInnerTab('dossier')}
                className={`px-2.5 py-1 rounded-md font-bold ${innerTab === 'dossier' ? 'bg-white text-we-800' : 'text-purple-100'}`}
              >
                بطاقة الملف A4
              </button>
              <button
                onClick={() => setInnerTab('hearings')}
                className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 ${innerTab === 'hearings' ? 'bg-white text-we-800' : 'text-purple-100'}`}
              >
                <Calendar className="w-3 h-3" />
                <span>الجلسات ({hearings.length})</span>
              </button>
              <button
                onClick={() => setInnerTab('parties')}
                className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 ${innerTab === 'parties' ? 'bg-white text-we-800' : 'text-purple-100'}`}
              >
                <Users className="w-3 h-3" />
                <span>الأطراف ({parties.length})</span>
              </button>
              <button
                onClick={() => setInnerTab('dms')}
                className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 ${innerTab === 'dms' ? 'bg-white text-we-800' : 'text-purple-100'}`}
              >
                <FileText className="w-3 h-3" />
                <span>الأرشيف DMS ({docs.length})</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {innerTab === 'dossier' && (
              <button
                onClick={() => window.print()}
                className="bg-white text-we-800 px-3 py-1.5 rounded-lg text-xs font-extrabold hover:bg-purple-50 flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة A4</span>
              </button>
            )}
            <button onClick={onClose} className="text-white/80 hover:text-white p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* TAB 1: A4 DOSSIER + LITIGATION TREE */}
        {innerTab === 'dossier' && (
          <div id="printArea" className="p-6 overflow-y-auto bg-white text-xs space-y-5">
            <div className="border-2 border-we-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b-2 border-we-800 pb-4">
                <div className="flex items-center gap-3">
                  <WeLogo size="md" />
                  <div>
                    <h2 className="text-base font-extrabold text-we-900">
                      الشركة المصرية للاتصالات — قطاع الشئون القانونية
                    </h2>
                    <p className="text-xs text-slate-600">
                      إدارة الشئون القانونية بـ {caseItem.department?.name_ar}
                    </p>
                  </div>
                </div>
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR"
                    className="w-20 h-20 p-1 bg-white border border-purple-200 rounded-lg"
                  />
                )}
              </div>

              <div className="bg-we-50 border border-purple-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div>كود القضية: <strong className="text-we-900 text-sm">{caseItem.case_code}</strong></div>
                <div>رقم الدعوى: <strong className="text-we-900 text-sm">{caseItem.case_no || '—'} لسنة {caseItem.case_year || '—'}</strong></div>
                <div>الحالة: <strong className="text-rose-700">{caseItem.status?.name_ar || '—'}</strong></div>
              </div>

              {/* Litigation Degree Tree + One-Click Next Degree */}
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 space-y-2 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-indigo-900 flex items-center gap-1.5">
                    <GitBranch className="w-4 h-4" />
                    <span>شجرة درجات التقاضي المرتبطة</span>
                  </div>
                  {canWrite && (
                    <button
                      onClick={() => onCreateChildAppeal(caseItem)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-[11px] flex items-center gap-1"
                    >
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      <span>إنشاء طعن / درجة تقاضي تالية</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {linkedTree.parent && (
                    <button
                      onClick={() => onSelectLinkedCase(linkedTree.parent!)}
                      className="px-3 py-1 rounded-lg bg-white border border-indigo-300 text-indigo-800 font-bold hover:bg-indigo-100"
                    >
                      الدرجة السابقة: {linkedTree.parent.case_code} ({linkedTree.parent.degree?.name_ar})
                    </button>
                  )}
                  <span className="px-3 py-1 rounded-lg bg-we-800 text-white font-bold">
                    الحالية: {caseItem.case_code} ({caseItem.degree?.name_ar})
                  </span>
                  {linkedTree.children.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => onSelectLinkedCase(ch)}
                      className="px-3 py-1 rounded-lg bg-indigo-100 border border-indigo-300 text-indigo-900 font-bold hover:bg-indigo-200"
                    >
                      الدرجة التالية: {ch.case_code} ({ch.degree?.name_ar})
                    </button>
                  ))}
                </div>
              </div>

              <table className="w-full border border-purple-200 rounded-xl overflow-hidden text-xs">
                <tbody className="divide-y divide-purple-100">
                  <tr><td className="bg-we-50 font-bold p-2.5 w-1/4">المحكمة الموحدة</td><td className="p-2.5 font-bold">{caseItem.court?.name_ar || '—'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">درجة التقاضي / النوع</td><td className="p-2.5">{caseItem.degree?.name_ar || '—'} — {caseItem.case_type?.name_ar || '—'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">الموقف القانوني</td><td className="p-2.5">{caseItem.company_role}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">المدعي / الطاعن</td><td className="p-2.5 font-bold">{caseItem.plaintiff || '—'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">المدعى عليه</td><td className="p-2.5 font-bold">{caseItem.defendant || '—'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">الموضوع</td><td className="p-2.5">{caseItem.subject_details || '—'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">المطالبة المالية</td><td className="p-2.5 font-extrabold text-we-800">{caseItem.claim_amount ? `${fmtMoney(caseItem.claim_amount)} ج.م` : 'غير محددة'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">الجلسة القادمة</td><td className="p-2.5 font-extrabold text-rose-700">{caseItem.next_session_date || 'لم تحدد'}</td></tr>
                  <tr><td className="bg-we-50 font-bold p-2.5">الإجراءات / القرار</td><td className="p-2.5">{caseItem.last_procedure || '—'} | {caseItem.current_reason || '—'}</td></tr>
                </tbody>
              </table>

              {parties.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-we-800">الأطراف والخصوم الإضافيون ({parties.length})</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {parties.map((p) => (
                      <span key={`${p.party_id}-${p.party_role}`} className="px-2.5 py-1 rounded-lg bg-we-50 border border-purple-200 font-semibold">
                        <strong>{p.party_role}:</strong> {p.party?.full_name} ({p.party?.party_type})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {hearings.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-extrabold text-we-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>سجل الجلسات التاريخي ({hearings.length})</span>
                  </h4>
                  <table className="w-full border border-purple-200 text-[11px]">
                    <thead className="bg-we-100 text-we-900">
                      <tr>
                        <th className="p-2 text-center">التاريخ</th>
                        <th className="p-2 text-right">ما تم بالجلسة</th>
                        <th className="p-2 text-right">القرار / التأجيل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-100">
                      {hearings.slice(0, 10).map((h) => (
                        <tr key={h.id}>
                          <td className="p-2 text-center font-bold">{h.hearing_date}</td>
                          <td className="p-2">{h.procedure_summary || '—'}</td>
                          <td className="p-2">{h.court_decision || h.adjournment_reason || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: HEARINGS TIMELINE */}
        {innerTab === 'hearings' && (
          <div className="p-6 overflow-y-auto space-y-5 text-xs">
            {canWrite && (
              <form onSubmit={handleAddHearing} className="bg-we-50 border border-purple-200 rounded-2xl p-4 space-y-3">
                <div className="font-extrabold text-we-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>إثبات جلسة جديدة في السجل التاريخي للقضية</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold mb-1">تاريخ الجلسة المنعقدة *</label>
                    <ModernDatePicker required value={hForm.hearing_date} onChange={(val) => setHForm({ ...hForm, hearing_date: val })} />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">تاريخ الجلسة القادمة (التأجيل)</label>
                    <ModernDatePicker value={hForm.next_hearing_date} onChange={(val) => setHForm({ ...hForm, next_hearing_date: val })} placeholder="اختر موعد التأجيل..." />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">تحديث حالة الدعوى</label>
                    <select value={hForm.status_id} onChange={(e) => setHForm({ ...hForm, status_id: e.target.value ? Number(e.target.value) : '' })} className="w-full border border-purple-200 rounded-xl px-3 py-2 bg-white">
                      {lookups.statuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input placeholder="ما تم بالجلسة (تقديم مذكرة / حافظة مستندات...)" value={hForm.procedure_summary} onChange={(e) => setHForm({ ...hForm, procedure_summary: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                  <input placeholder="قرار المحكمة / سبب التأجيل" value={hForm.adjournment_reason} onChange={(e) => setHForm({ ...hForm, adjournment_reason: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy} className="bg-we-800 hover:bg-we-700 text-white font-bold px-5 py-2 rounded-xl">
                    {busy ? 'جاري الحفظ...' : 'إثبات الجلسة وتحديث القضية'}
                  </button>
                </div>
              </form>
            )}

            <div className="border border-purple-100 rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="p-3 text-center">تاريخ الجلسة</th>
                    <th className="p-3 text-center">التأجيل إلى</th>
                    <th className="p-3 text-right">ما تم بالجلسة</th>
                    <th className="p-3 text-right">القرار / سبب التأجيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {hearings.length === 0 ? (
                    <tr><td colSpan={4} className="p-8 text-center text-slate-400 font-bold">لا توجد جلسات مسجلة بالسجل التاريخي حتى الآن</td></tr>
                  ) : (
                    hearings.map((h) => (
                      <tr key={h.id}>
                        <td className="p-3 text-center font-extrabold text-we-900">{h.hearing_date}</td>
                        <td className="p-3 text-center font-bold text-indigo-700">{h.next_hearing_date || '—'}</td>
                        <td className="p-3">{h.procedure_summary || '—'}</td>
                        <td className="p-3">{h.court_decision || h.adjournment_reason || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: MULTI-PARTY MANAGER */}
        {innerTab === 'parties' && (
          <div className="p-6 overflow-y-auto space-y-5 text-xs">
            {canWrite && (
              <form onSubmit={handleAddParty} className="bg-we-50 border border-purple-200 rounded-2xl p-4 space-y-3">
                <div className="font-extrabold text-we-900 flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  <span>إضافة طرف / خصم جديد للقضية (تعدد الخصوم والمدخلين)</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input required placeholder="الاسم الكامل للطرف / الجهة *" value={pForm.fullName} onChange={(e) => setPForm({ ...pForm, fullName: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                  <select value={pForm.partyRole} onChange={(e) => setPForm({ ...pForm, partyRole: e.target.value as CasePartyLink['party_role'] })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {PARTY_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <select value={pForm.partyType} onChange={(e) => setPForm({ ...pForm, partyType: e.target.value as PartyRecord['party_type'] })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {PARTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input placeholder="الرقم القومي / الرقم الوظيفي" value={pForm.nationalOrEmpId} onChange={(e) => setPForm({ ...pForm, nationalOrEmpId: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                  <input placeholder="رقم الهاتف" value={pForm.phone} onChange={(e) => setPForm({ ...pForm, phone: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                  <input placeholder="العنوان / الموطن القانوني" value={pForm.address} onChange={(e) => setPForm({ ...pForm, address: e.target.value })} className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy} className="bg-we-800 hover:bg-we-700 text-white font-bold px-5 py-2 rounded-xl">
                    {busy ? 'جاري الإضافة...' : 'إضافة الطرف للقضية'}
                  </button>
                </div>
              </form>
            )}

            <div className="border border-purple-100 rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="p-3 text-right">الاسم</th>
                    <th className="p-3 text-center">الصفة بالدعوى</th>
                    <th className="p-3 text-center">النوع</th>
                    <th className="p-3 text-center">الرقم القومي / الوظيفي</th>
                    <th className="p-3 text-center">الهاتف</th>
                    {canWrite && <th className="p-3 text-center">حذف</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {parties.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-400 font-bold">لا يوجد أطراف إضافيون مسجلون بخلاف المدعي والمدعى عليه الأساسيين</td></tr>
                  ) : (
                    parties.map((p) => (
                      <tr key={`${p.party_id}-${p.party_role}`}>
                        <td className="p-3 font-bold text-we-900">{p.party?.full_name}</td>
                        <td className="p-3 text-center"><span className="px-2 py-0.5 rounded-full bg-purple-100 text-we-800 font-bold">{p.party_role}</span></td>
                        <td className="p-3 text-center">{p.party?.party_type}</td>
                        <td className="p-3 text-center font-mono">{p.party?.national_or_emp_id || '—'}</td>
                        <td className="p-3 text-center font-mono">{p.party?.phone || '—'}</td>
                        {canWrite && (
                          <td className="p-3 text-center">
                            <button onClick={() => handleRemoveParty(p)} className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100">
                              <Trash2 className="w-3.5 h-3.5" />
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
        )}

        {/* TAB 4: DMS ARCHIVE */}
        {innerTab === 'dms' && (
          <div className="p-6 overflow-y-auto space-y-5 text-xs">
            {canWrite && (
              <form onSubmit={handleUpload} className="bg-we-50 border border-purple-200 rounded-2xl p-4 space-y-3">
                <div className="font-extrabold text-we-900 flex items-center gap-1.5">
                  <Upload className="w-4 h-4" />
                  <span>رفع مستند جديد لأرشيف القضية السحابي (PDF / صور / Word)</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input required value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="عنوان المستند (مثال: مذكرة دفاع)" className="border border-purple-200 rounded-xl px-3 py-2 bg-white" />
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} className="border border-purple-200 rounded-xl px-3 py-2 bg-white">
                    {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="border border-purple-200 rounded-xl px-2.5 py-1.5 bg-white" />
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy} className="bg-we-800 hover:bg-we-700 text-white font-bold px-5 py-2 rounded-xl">
                    {busy ? 'جاري الرفع...' : 'رفع وحفظ بالأرشيف السحابي'}
                  </button>
                </div>
              </form>
            )}

            <div className="border border-purple-100 rounded-2xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-we-800 text-white">
                  <tr>
                    <th className="p-3 text-right">عنوان المستند</th>
                    <th className="p-3 text-center">التصنيف</th>
                    <th className="p-3 text-center">الحجم</th>
                    <th className="p-3 text-center">تاريخ الرفع</th>
                    <th className="p-3 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-purple-50">
                  {docs.length === 0 ? (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-400 font-bold">لا توجد مستندات مرفوعة لهذه القضية حتى الآن</td></tr>
                  ) : (
                    docs.map((d) => (
                      <tr key={d.id} className="hover:bg-we-50/50">
                        <td className="p-3 font-bold text-we-900">{d.doc_title}</td>
                        <td className="p-3 text-center"><span className="px-2 py-0.5 rounded-full bg-purple-100 text-we-800 font-bold">{d.doc_type}</span></td>
                        <td className="p-3 text-center font-mono text-slate-500">{fmtBytes(d.file_size_bytes)}</td>
                        <td className="p-3 text-center text-slate-500">{new Date(d.uploaded_at).toLocaleDateString('ar-EG')}</td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button onClick={() => handlePreview(d)} className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold inline-flex items-center gap-1">
                              <ExternalLink className="w-3.5 h-3.5" /><span>معاينة</span>
                            </button>
                            {canWrite && (
                              <button onClick={() => handleDeleteDoc(d)} className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
