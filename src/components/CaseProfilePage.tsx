import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Pencil,
  Printer,
  Calendar,
  Users,
  Gavel,
  Banknote,
  FileText,
  GitBranch,
  Clock,
  Upload,
  ExternalLink,
  Trash2,
  CornerDownLeft,
  Plus,
  Building2,
  Scale,
  UserCheck,
} from 'lucide-react';
import type {
  CaseDocumentRecord,
  CasePartyLink,
  ExecutionRecord,
  HearingRecord,
  JudgmentRecord,
  LegalCase,
  LookupsBundle,
  PartyRecord,
  UserProfile,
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
import {
  classifyHearingDate,
  DOC_TYPES,
  fmtMoney,
  statusBadgeClass,
} from '../utils/legalHelpers';
import { useFeedback } from '../contexts/FeedbackContext';
import { ModernDatePicker } from './ui/ModernDatePicker';
import { WeLogo } from './WeLogo';

interface CaseProfilePageProps {
  caseItem: LegalCase;
  allCases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
  profiles: UserProfile[];
  lookups: LookupsBundle;
  canWrite: boolean;
  userId?: string;
  onBack: () => void;
  onEditCase: (c: LegalCase) => void;
  onSelectLinkedCase: (c: LegalCase) => void;
  onCreateChildAppeal: (parentCase: LegalCase) => void;
  onStartExecutionFromJudgment: (j: JudgmentRecord) => void;
  onJumpJudgments: () => void;
  onJumpExecutions: () => void;
  onRefreshAll: () => Promise<void>;
}

type ProfileTab =
  | 'overview'
  | 'parties'
  | 'hearings'
  | 'judgments'
  | 'executions'
  | 'dms'
  | 'timeline';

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

export const CaseProfilePage: React.FC<CaseProfilePageProps> = ({
  caseItem,
  allCases,
  judgments,
  executions,
  profiles,
  lookups,
  canWrite,
  userId,
  onBack,
  onEditCase,
  onSelectLinkedCase,
  onCreateChildAppeal,
  onStartExecutionFromJudgment,
  onJumpJudgments,
  onJumpExecutions,
  onRefreshAll,
}) => {
  const { toast, confirm } = useFeedback();
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [hearings, setHearings] = useState<HearingRecord[]>([]);
  const [parties, setParties] = useState<CasePartyLink[]>([]);
  const [docs, setDocs] = useState<CaseDocumentRecord[]>([]);
  const [busy, setBusy] = useState(false);

  const [hForm, setHForm] = useState({
    hearing_date: caseItem.next_session_date || new Date().toISOString().slice(0, 10),
    next_hearing_date: '',
    status_id: (caseItem.status_id ?? '') as number | '',
    procedure_summary: '',
    adjournment_reason: '',
  });

  const [pForm, setPForm] = useState({
    fullName: '',
    partyType: 'فرد' as PartyRecord['party_type'],
    partyRole: 'خصم مدخل' as CasePartyLink['party_role'],
    nationalOrEmpId: '',
    phone: '',
    address: '',
  });

  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<string>(DOC_TYPES[0]);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    setHForm({
      hearing_date: caseItem.next_session_date || new Date().toISOString().slice(0, 10),
      next_hearing_date: '',
      status_id: caseItem.status_id ?? '',
      procedure_summary: '',
      adjournment_reason: '',
    });

    QRCode.toDataURL(
      `WE-LEGAL|${caseItem.case_code}|${caseItem.case_no ?? ''}/${caseItem.case_year ?? ''}`,
      { width: 84, margin: 1, color: { dark: '#0F172A', light: '#FFFFFF' } }
    )
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));

    fetchCaseHearings(caseItem.id).then(setHearings).catch(() => setHearings([]));
    fetchCaseParties(caseItem.id).then(setParties).catch(() => setParties([]));
    fetchCaseDocuments(caseItem.id).then(setDocs).catch(() => setDocs([]));
  }, [caseItem]);

  const caseJudgments = useMemo(
    () => judgments.filter((j) => j.case_id === caseItem.id),
    [judgments, caseItem.id]
  );

  const caseExecutions = useMemo(
    () => executions.filter((e) => e.case_id === caseItem.id),
    [executions, caseItem.id]
  );

  const assignedLawyer = useMemo(
    () => profiles.find((p) => p.id === caseItem.assigned_lawyer_id) ?? null,
    [profiles, caseItem.assigned_lawyer_id]
  );

  const linkedTree = useMemo(() => {
    const parent = caseItem.parent_case_id
      ? allCases.find((c) => c.id === caseItem.parent_case_id) ?? null
      : null;
    const children = allCases.filter((c) => c.parent_case_id === caseItem.id);
    return { parent, children };
  }, [caseItem, allCases]);

  const hearingMeta = classifyHearingDate(caseItem.next_session_date);

  const timelineEvents = useMemo(() => {
    type Ev = { date: string; kind: string; title: string; detail: string; tone: string };
    const list: Ev[] = [];

    list.push({
      date: caseItem.created_at.slice(0, 10),
      kind: 'قيد',
      title: `فتح ملف القضية ${caseItem.case_code}`,
      detail: `${caseItem.degree?.name_ar || ''} — ${caseItem.court?.name_ar || ''}`,
      tone: 'bg-slate-800 text-white',
    });

    hearings.forEach((h) => {
      list.push({
        date: h.hearing_date,
        kind: 'جلسة',
        title: `جلسة بتاريخ ${h.hearing_date}`,
        detail: [h.procedure_summary, h.court_decision || h.adjournment_reason]
          .filter(Boolean)
          .join(' — ') || 'جلسة متداولة',
        tone: 'bg-[#5C2D91] text-white',
      });
    });

    caseJudgments.forEach((j) => {
      list.push({
        date: j.judgment_date,
        kind: 'حكم',
        title: `صدور حكم (${j.outcome}) — ${j.judgment_type}`,
        detail: `${j.ruling_text} | آخر موعد للطعن: ${j.appeal_deadline}`,
        tone: j.outcome === 'لصالح الشركة' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white',
      });
    });

    caseExecutions.forEach((e) => {
      list.push({
        date: e.writ_received_date || caseItem.updated_at.slice(0, 10),
        kind: 'تنفيذ',
        title: `ملف تنفيذ ${e.execution_file_no || ''} (${e.execution_direction})`,
        detail: `${e.action_type} — المستحق: ${fmtMoney(e.total_due_amount)} | المحصل: ${fmtMoney(e.collected_amount)}`,
        tone: 'bg-indigo-600 text-white',
      });
    });

    docs.forEach((d) => {
      list.push({
        date: d.uploaded_at.slice(0, 10),
        kind: 'مستند',
        title: `إرفاق مستند: ${d.doc_title}`,
        detail: `التصنيف: ${d.doc_type} (${fmtBytes(d.file_size_bytes)})`,
        tone: 'bg-amber-600 text-white',
      });
    });

    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [caseItem, hearings, caseJudgments, caseExecutions, docs]);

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
      await onRefreshAll();
      toast.success('تم إثبات الجلسة في السجل التاريخي', 'تم تحديث بيانات القضية تلقائيًا.');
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
      setPForm({ fullName: '', partyType: 'فرد', partyRole: 'خصم مدخل', nationalOrEmpId: '', phone: '', address: '' });
      setParties(await fetchCaseParties(caseItem.id));
      toast.success('تمت إضافة الطرف للقضية بنجاح');
    } catch (err) {
      toast.error('تعذر إضافة الطرف', (err as Error).message);
    } finally {
      setBusy(false);
    }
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
      toast.success('تم رفع المستند إلى الأرشيف السحابي');
    } catch (err) {
      toast.error('تعذر رفع المستند', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const tabList: Array<{ id: ProfileTab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: 'overview', label: 'البيانات والعلاقات', icon: <Scale className="w-3.5 h-3.5" /> },
    { id: 'parties', label: 'الأطراف والخصوم', count: parties.length, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'hearings', label: 'الجلسات والتداول', count: hearings.length, icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'judgments', label: 'الأحكام والقرارات', count: caseJudgments.length, icon: <Gavel className="w-3.5 h-3.5" /> },
    { id: 'executions', label: 'التنفيذ والمديونيات', count: caseExecutions.length, icon: <Banknote className="w-3.5 h-3.5" /> },
    { id: 'dms', label: 'المستندات والأرشيف', count: docs.length, icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'timeline', label: 'الخط الزمني', count: timelineEvents.length, icon: <Clock className="w-3.5 h-3.5" /> },
  ];

  const totalAwarded = caseJudgments.reduce((s, j) => s + Number(j.awarded_amount || 0), 0);
  const totalCollected = caseExecutions.reduce((s, e) => s + Number(e.collected_amount || 0), 0);

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Return Bar & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <button onClick={onBack} className="ent-btn-secondary">
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى سجل القضايا</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <>
              <button onClick={() => onEditCase(caseItem)} className="ent-btn-secondary">
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل البيانات</span>
              </button>
              <button onClick={() => setTab('hearings')} className="ent-btn-secondary">
                <Calendar className="w-3.5 h-3.5" />
                <span>إثبات جلسة</span>
              </button>
              <button onClick={() => setTab('dms')} className="ent-btn-secondary">
                <Upload className="w-3.5 h-3.5" />
                <span>إرفاق مستند</span>
              </button>
              <button onClick={() => onCreateChildAppeal(caseItem)} className="ent-btn-brand">
                <CornerDownLeft className="w-3.5 h-3.5" />
                <span>إنشاء طعن / درجة تالية</span>
              </button>
            </>
          )}
          <button onClick={() => window.print()} className="ent-btn-primary">
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة ملف القضية A4</span>
          </button>
        </div>
      </div>

      {/* Case Header Card */}
      <div className="ent-card p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-md bg-[#0F172A] text-white text-xs font-bold tabular-nums">
                {caseItem.case_code}
              </span>
              <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${statusBadgeClass(caseItem.status?.name_ar)}`}>
                {caseItem.status?.name_ar || 'غير محدد'}
              </span>
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                {caseItem.degree?.name_ar} • {caseItem.case_type?.name_ar}
              </span>
              <span
                className={`px-2 py-1 rounded-md text-[11px] font-bold ${
                  caseItem.company_role.includes('ضد الشركة')
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {caseItem.company_role.includes('ضد الشركة') ? 'ضد الشركة' : 'من الشركة'}
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">
              دعوى رقم <span className="tabular-nums">{caseItem.case_no || '—'}</span> لسنة{' '}
              <span className="tabular-nums">{caseItem.case_year || '—'}</span> — {caseItem.court?.name_ar || '—'}
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                <span>إدارة: <strong className="text-slate-700">{caseItem.department?.name_ar}</strong></span>
              </span>
              <span className="flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>المحامي المباشر: <strong className="text-slate-700">{assignedLawyer?.full_name || 'غير موزع'}</strong></span>
              </span>
              <span className="tabular-nums">
                آخر تحديث: {new Date(caseItem.updated_at).toLocaleDateString('ar-EG')}
              </span>
            </div>
          </div>

          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="Case QR"
              className="w-16 h-16 p-1 bg-white border border-slate-200 rounded-lg hidden sm:block"
            />
          )}
        </div>

        {/* Executive Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">أطراف النزاع الأساسيون</div>
            <div className="font-bold text-slate-900 mt-1 truncate" title={caseItem.plaintiff ?? ''}>
              المدعي: {caseItem.plaintiff || '—'}
            </div>
            <div className="text-slate-600 truncate" title={caseItem.defendant ?? ''}>
              المدعى عليه: {caseItem.defendant || '—'}
            </div>
          </div>

          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">أقرب جلسة مجدولة</div>
            <div className="font-bold text-slate-900 mt-1 tabular-nums">
              {caseItem.next_session_date || 'لم تحدد جلسة بعد'}
            </div>
            <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${hearingMeta.cls}`}>
              {hearingMeta.label}
            </span>
          </div>

          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">آخر إجراء وقرار تداول</div>
            <div className="font-semibold text-slate-800 mt-1 truncate" title={caseItem.last_procedure ?? ''}>
              {caseItem.last_procedure || '—'}
            </div>
            <div className="text-slate-500 truncate" title={caseItem.current_reason ?? ''}>
              {caseItem.current_reason || '—'}
            </div>
          </div>

          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/70">
            <div className="text-[11px] text-slate-500 font-semibold">الموقف المالي (ج.م)</div>
            <div className="font-bold text-[#0F172A] mt-1 tabular-nums">
              المطالبة: {fmtMoney(caseItem.claim_amount)}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
              المحكوم: {fmtMoney(totalAwarded)} | المحصل: {fmtMoney(totalCollected)}
            </div>
          </div>
        </div>
      </div>

      {/* Internal Profile Tabs */}
      <div className="ent-card overflow-hidden no-print">
        <div className="border-b border-slate-200 bg-slate-50/80 px-3 pt-2 flex items-center gap-1 overflow-x-auto">
          {tabList.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 border-b-2 transition ${
                tab === t.id
                  ? 'border-[#5C2D91] text-[#0F172A] bg-white rounded-t-lg font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-bold tabular-nums">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-5 text-xs">
          {/* TAB: OVERVIEW + LITIGATION TREE */}
          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 border border-slate-200 rounded-xl p-4">
                  <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-100">بيانات الدعوى والمحكمة</h4>
                  <div className="grid grid-cols-2 gap-y-2.5 text-xs">
                    <span className="text-slate-500">التصنيف الموضوعي:</span>
                    <span className="font-semibold text-slate-900">{caseItem.subject_category?.name_ar || '—'}</span>
                    <span className="text-slate-500">نظام السنة:</span>
                    <span className="font-semibold text-slate-900">{caseItem.year_system}</span>
                    <span className="text-slate-500">درجة الخطورة:</span>
                    <span className="font-semibold text-slate-900">{caseItem.risk_level}</span>
                    <span className="text-slate-500">الدعوى المرتبطة (مرجع):</span>
                    <span className="font-semibold text-slate-900">{caseItem.related_case_ref || '—'}</span>
                  </div>
                </div>

                <div className="space-y-2 border border-slate-200 rounded-xl p-4">
                  <h4 className="font-bold text-slate-900 pb-2 border-b border-slate-100">موضوع الدعوى والطلبات</h4>
                  <p className="text-slate-700 leading-relaxed">{caseItem.subject_details || 'لا يوجد وصف تفصيلي مسجل.'}</p>
                  {caseItem.raw_legacy_text && (
                    <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                      النص المرجعي الأصلي: {caseItem.raw_legacy_text}
                    </div>
                  )}
                </div>
              </div>

              {/* Relational Litigation Tree */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <GitBranch className="w-4 h-4 text-[#5C2D91]" />
                    <span>العلاقات القضائية وشجرة درجات التقاضي</span>
                  </div>
                  {canWrite && (
                    <button onClick={() => onCreateChildAppeal(caseItem)} className="ent-btn-brand py-1.5 px-3">
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      <span>إضافة درجة تقاضي تالية</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {linkedTree.parent && (
                    <button
                      onClick={() => onSelectLinkedCase(linkedTree.parent!)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#5C2D91] text-slate-800 font-bold"
                    >
                      الأصل: {linkedTree.parent.case_code} ({linkedTree.parent.degree?.name_ar})
                    </button>
                  )}
                  <span className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white font-bold">
                    الحالية: {caseItem.case_code} ({caseItem.degree?.name_ar})
                  </span>
                  {linkedTree.children.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => onSelectLinkedCase(ch)}
                      className="px-3 py-1.5 rounded-lg bg-[#F3EDF9] border border-[#5C2D91]/30 text-[#5C2D91] font-bold hover:bg-purple-100"
                    >
                      طعن/تالي: {ch.case_code} ({ch.degree?.name_ar})
                    </button>
                  ))}
                  {!linkedTree.parent && linkedTree.children.length === 0 && (
                    <span className="text-slate-400">لا توجد درجات تقاضي أخرى مرتبطة بهذه الدعوى حتى الآن.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: PARTIES */}
          {tab === 'parties' && (
            <div className="space-y-4">
              {canWrite && (
                <form onSubmit={handleAddParty} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-800">إضافة طرف / خصم متدخل جديد</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <input required placeholder="الاسم الكامل *" value={pForm.fullName} onChange={(e) => setPForm({ ...pForm, fullName: e.target.value })} className="ent-input" />
                    <select value={pForm.partyRole} onChange={(e) => setPForm({ ...pForm, partyRole: e.target.value as CasePartyLink['party_role'] })} className="ent-select">
                      {PARTY_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <select value={pForm.partyType} onChange={(e) => setPForm({ ...pForm, partyType: e.target.value as PartyRecord['party_type'] })} className="ent-select">
                      {PARTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <input placeholder="الرقم القومي / الوظيفي" value={pForm.nationalOrEmpId} onChange={(e) => setPForm({ ...pForm, nationalOrEmpId: e.target.value })} className="ent-input" />
                    <input placeholder="الهاتف" value={pForm.phone} onChange={(e) => setPForm({ ...pForm, phone: e.target.value })} className="ent-input" />
                    <input placeholder="العنوان" value={pForm.address} onChange={(e) => setPForm({ ...pForm, address: e.target.value })} className="ent-input" />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" disabled={busy} className="ent-btn-primary">
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة الطرف</span>
                    </button>
                  </div>
                </form>
              )}

              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="ent-table-head">
                  <tr>
                    <th className="p-2.5 text-right">الاسم</th>
                    <th className="p-2.5 text-center">الصفة</th>
                    <th className="p-2.5 text-center">النوع</th>
                    <th className="p-2.5 text-center">الرقم القومي / الوظيفي</th>
                    <th className="p-2.5 text-center">الهاتف</th>
                    {canWrite && <th className="p-2.5 text-center">إزالة</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parties.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-slate-400">لا يوجد أطراف إضافيون مسجلون.</td></tr>
                  ) : (
                    parties.map((p) => (
                      <tr key={`${p.party_id}-${p.party_role}`}>
                        <td className="p-2.5 font-bold text-slate-900">{p.party?.full_name}</td>
                        <td className="p-2.5 text-center"><span className="px-2 py-0.5 rounded bg-slate-100 font-bold">{p.party_role}</span></td>
                        <td className="p-2.5 text-center">{p.party?.party_type}</td>
                        <td className="p-2.5 text-center tabular-nums">{p.party?.national_or_emp_id || '—'}</td>
                        <td className="p-2.5 text-center tabular-nums">{p.party?.phone || '—'}</td>
                        {canWrite && (
                          <td className="p-2.5 text-center">
                            <button
                              onClick={async () => {
                                const ok = await confirm({
                                  title: 'إزالة طرف من القضية',
                                  message: `هل تريد إزالة "${p.party?.full_name}" من أطراف الدعوى؟`,
                                  confirmLabel: 'إزالة',
                                  variant: 'danger',
                                });
                                if (!ok) return;
                                await removePartyFromCase(p.case_id, p.party_id, p.party_role);
                                setParties(await fetchCaseParties(caseItem.id));
                                toast.info('تمت إزالة الطرف');
                              }}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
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
          )}

          {/* TAB: HEARINGS */}
          {tab === 'hearings' && (
            <div className="space-y-4">
              {canWrite && (
                <form onSubmit={handleAddHearing} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-800">إثبات جلسة جديدة في السجل التاريخي</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">تاريخ الجلسة المنعقدة *</label>
                      <ModernDatePicker required value={hForm.hearing_date} onChange={(v) => setHForm({ ...hForm, hearing_date: v })} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">تاريخ التأجيل القادم</label>
                      <ModernDatePicker value={hForm.next_hearing_date} onChange={(v) => setHForm({ ...hForm, next_hearing_date: v })} placeholder="اختياري..." />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">حالة الدعوى</label>
                      <select value={hForm.status_id} onChange={(e) => setHForm({ ...hForm, status_id: e.target.value ? Number(e.target.value) : '' })} className="ent-select w-full">
                        {lookups.statuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input placeholder="ما تم بالجلسة (الإجراء)" value={hForm.procedure_summary} onChange={(e) => setHForm({ ...hForm, procedure_summary: e.target.value })} className="ent-input" />
                    <input placeholder="قرار المحكمة / سبب التأجيل" value={hForm.adjournment_reason} onChange={(e) => setHForm({ ...hForm, adjournment_reason: e.target.value })} className="ent-input" />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" disabled={busy} className="ent-btn-primary">حفظ الجلسة وتحديث القضية</button>
                  </div>
                </form>
              )}

              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="ent-table-head">
                  <tr>
                    <th className="p-2.5 text-center">تاريخ الجلسة</th>
                    <th className="p-2.5 text-center">التأجيل إلى</th>
                    <th className="p-2.5 text-right">ما تم بالجلسة</th>
                    <th className="p-2.5 text-right">القرار / سبب التأجيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hearings.length === 0 ? (
                    <tr><td colSpan={4} className="p-8 text-center text-slate-400">لا توجد جلسات مسجلة بالسجل التاريخي.</td></tr>
                  ) : (
                    hearings.map((h) => (
                      <tr key={h.id}>
                        <td className="p-2.5 text-center font-bold tabular-nums">{h.hearing_date}</td>
                        <td className="p-2.5 text-center font-semibold text-[#5C2D91] tabular-nums">{h.next_hearing_date || '—'}</td>
                        <td className="p-2.5">{h.procedure_summary || '—'}</td>
                        <td className="p-2.5">{h.court_decision || h.adjournment_reason || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB: JUDGMENTS */}
          {tab === 'judgments' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-700">الأحكام الصادرة في هذه القضية ({caseJudgments.length})</span>
                <button onClick={onJumpJudgments} className="ent-btn-secondary">فتح وحدة الأحكام ومواعيد الطعن</button>
              </div>
              {caseJudgments.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-slate-200 rounded-xl">لم تُسجل أحكام لهذه القضية بعد.</div>
              ) : (
                caseJudgments.map((j) => (
                  <div key={j.id} className="border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-bold text-slate-900">
                        {j.judgment_type} — <span className="text-[#5C2D91]">{j.outcome}</span> ({j.judgment_date})
                      </div>
                      <p className="text-slate-600">{j.ruling_text}</p>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        المحكوم به: <strong>{fmtMoney(j.awarded_amount)} ج.م</strong> | نهاية الطعن: <strong className="text-rose-700">{j.appeal_deadline}</strong> | الموقف: {j.appeal_action}
                      </div>
                    </div>
                    {canWrite && (
                      <button onClick={() => onStartExecutionFromJudgment(j)} className="ent-btn-brand">
                        <Banknote className="w-3.5 h-3.5" />
                        <span>فتح ملف تنفيذ</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: EXECUTIONS */}
          {tab === 'executions' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-700">ملفات التنفيذ والمديونيات المرتبطة ({caseExecutions.length})</span>
                <button onClick={onJumpExecutions} className="ent-btn-secondary">فتح وحدة التنفيذ والمديونيات</button>
              </div>
              {caseExecutions.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-slate-200 rounded-xl">لا توجد ملفات تنفيذ مفتوحة لهذه القضية.</div>
              ) : (
                caseExecutions.map((e) => (
                  <div key={e.id} className="border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="flex justify-between font-bold">
                      <span>ملف رقم: {e.execution_file_no || '—'} ({e.execution_direction})</span>
                      <span className="text-[#5C2D91]">{e.execution_status}</span>
                    </div>
                    <div className="text-slate-600">الإجراء الحالي: {e.action_type}</div>
                    <div className="flex gap-5 text-xs tabular-nums">
                      <span>المستحق: <strong>{fmtMoney(e.total_due_amount)}</strong></span>
                      <span className="text-emerald-700">المحصل: <strong>{fmtMoney(e.collected_amount)}</strong></span>
                      <span className="text-rose-700">المتبقي: <strong>{fmtMoney(e.remaining_amount)}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: DMS */}
          {tab === 'dms' && (
            <div className="space-y-4">
              {canWrite && (
                <form onSubmit={handleUpload} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-800">رفع مستند جديد لأرشيف القضية السحابي</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <input required placeholder="عنوان المستند *" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} className="ent-input" />
                    <select value={docType} onChange={(e) => setDocType(e.target.value)} className="ent-select">
                      {DOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="ent-input py-1.5" />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" disabled={busy} className="ent-btn-primary">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{busy ? 'جاري الرفع...' : 'رفع المستند'}</span>
                    </button>
                  </div>
                </form>
              )}

              <table className="w-full border border-slate-200 rounded-xl overflow-hidden">
                <thead className="ent-table-head">
                  <tr>
                    <th className="p-2.5 text-right">المستند</th>
                    <th className="p-2.5 text-center">التصنيف</th>
                    <th className="p-2.5 text-center">الحجم</th>
                    <th className="p-2.5 text-center">تاريخ الرفع</th>
                    <th className="p-2.5 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docs.length === 0 ? (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-400">لا توجد مستندات مرفوعة.</td></tr>
                  ) : (
                    docs.map((d) => (
                      <tr key={d.id}>
                        <td className="p-2.5 font-bold text-slate-900">{d.doc_title}</td>
                        <td className="p-2.5 text-center"><span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{d.doc_type}</span></td>
                        <td className="p-2.5 text-center tabular-nums text-slate-500">{fmtBytes(d.file_size_bytes)}</td>
                        <td className="p-2.5 text-center tabular-nums text-slate-500">{new Date(d.uploaded_at).toLocaleDateString('ar-EG')}</td>
                        <td className="p-2.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={async () => {
                                try {
                                  const url = await getDocumentSignedUrl(d.storage_path);
                                  window.open(url, '_blank', 'noopener,noreferrer');
                                } catch (err) {
                                  toast.error('تعذر فتح المستند', (err as Error).message);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" /><span>معاينة</span>
                            </button>
                            {canWrite && (
                              <button
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: 'حذف مستند',
                                    message: `حذف "${d.doc_title}" نهائيًا من الأرشيف؟`,
                                    confirmLabel: 'حذف',
                                    variant: 'danger',
                                  });
                                  if (!ok) return;
                                  await deleteCaseDocument(d);
                                  setDocs(await fetchCaseDocuments(caseItem.id));
                                  toast.info('تم حذف المستند');
                                }}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              >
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
          )}

          {/* TAB: UNIFIED TIMELINE */}
          {tab === 'timeline' && (
            <div className="relative pr-6 space-y-4 before:absolute before:right-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {timelineEvents.map((ev, idx) => (
                <div key={idx} className="relative">
                  <span className="absolute -right-[21px] top-1.5 w-3 h-3 rounded-full bg-white border-2 border-[#0F172A]" />
                  <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ev.tone}`}>{ev.kind}</span>
                        <span className="font-bold text-slate-900">{ev.title}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">{ev.date}</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{ev.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hidden A4 Print Area for Formal Case Dossier */}
      <div id="printArea" className="hidden print:block text-xs space-y-4">
        <div className="flex items-center justify-between border-b-2 border-[#0F172A] pb-3">
          <div className="flex items-center gap-3">
            <WeLogo size="md" />
            <div>
              <h1 className="text-base font-bold text-slate-900">الشركة المصرية للاتصالات (WE) — قطاع الشئون القانونية</h1>
              <p className="text-xs text-slate-600">بطاقة الملف القضائي الشامل — إدارة {caseItem.department?.name_ar}</p>
            </div>
          </div>
          {qrDataUrl && <img src={qrDataUrl} alt="QR" className="w-18 h-18 border p-1" />}
        </div>
        <table className="w-full border-collapse border border-slate-300">
          <tbody>
            <tr><td className="border p-2 bg-slate-100 font-bold w-1/4">كود القضية</td><td className="border p-2 font-bold">{caseItem.case_code}</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">رقم الدعوى / السنة</td><td className="border p-2">{caseItem.case_no} لسنة {caseItem.case_year}</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">المحكمة / الدرجة</td><td className="border p-2">{caseItem.court?.name_ar} — {caseItem.degree?.name_ar} ({caseItem.case_type?.name_ar})</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">المدعي / المدعى عليه</td><td className="border p-2">{caseItem.plaintiff} ضد {caseItem.defendant}</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">الموضوع</td><td className="border p-2">{caseItem.subject_details}</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">القيمة المطالب بها</td><td className="border p-2">{fmtMoney(caseItem.claim_amount)} ج.م</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">الجلسة القادمة</td><td className="border p-2 font-bold">{caseItem.next_session_date || 'لم تحدد'}</td></tr>
            <tr><td className="border p-2 bg-slate-100 font-bold">الإجراءات والقرار</td><td className="border p-2">{caseItem.last_procedure || '—'} | {caseItem.current_reason || '—'}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
