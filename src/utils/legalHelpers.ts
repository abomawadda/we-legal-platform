import * as XLSX from 'xlsx';
import type { ExecutionRecord, JudgmentRecord, LegalCase } from '../types/legal';

export const COMPANY_ROLES = [
  'مدعى عليها / مطعون ضدها (ضد الشركة)',
  'مدعية / طاعنة (من الشركة)',
  'أخرى',
] as const;

export const YEAR_SYSTEMS = ['سنة ميلادية', 'سنة قضائية', 'غير محدد'] as const;
export const RISK_LEVELS = ['مرتفع', 'متوسط', 'منخفض'] as const;

export const DOC_TYPES = [
  'صحيفة دعوى',
  'مذكرة دفاع',
  'حافظة مستندات',
  'تقرير خبير',
  'صورة حكم',
  'صيغة تنفيذية',
  'إعلان',
  'إيصال توريد',
  'أخرى',
] as const;

export const JUDGMENT_TYPES = [
  'ابتدائي حضوري',
  'ابتدائي غيابي',
  'استئنافي',
  'بات / نهائي',
  'مستعجل',
  'إداري',
  'تمهيدي / إحالة للخبير',
] as const;

export const JUDGMENT_OUTCOMES = [
  'لصالح الشركة',
  'ضد الشركة',
  'جزئي',
  'رفض / عدم قبول',
  'ترك / شطب / انقضاء',
] as const;

export const APPEAL_ACTIONS = [
  'قيد الدراسة',
  'تم الطعن',
  'تقرر عدم الطعن',
  'لا يجوز الطعن / بات',
] as const;

export const EXECUTION_ACTIONS = [
  'قيد التجهيز',
  'إعلان سند تنفيذي',
  'حجز ما للمدين لدى الغير',
  'حجز منقولات',
  'حجز عقاري',
  'تقسيط / تسوية ودية',
  'إشكال في التنفيذ',
  'تنفيذ عيني / إخلاء',
  'تم التنفيذ والتحصيل بالكامل',
  'تعذر التنفيذ / إعسار',
] as const;

export const EXECUTION_STATUSES = [
  'جاري التنفيذ',
  'موقوف بإشكال',
  'قيد التقسيط',
  'منتهي بالتحصيل',
  'مغلق / متعذر',
] as const;

export const PAYMENT_METHODS = [
  'توريد خزينة',
  'تحويل بنكي',
  'شيك مقبول الدفع',
  'تحصيل محضرين',
  'خصم من مستحقات',
] as const;

export function buildYearsList(): string[] {
  const cy = new Date().getFullYear();
  const g: string[] = [];
  for (let y = cy + 2; y >= 2010; y--) g.push(String(y));
  const q: string[] = [];
  for (let i = 98; i >= 1; i--) q.push(`${i} ق`);
  return [...g, ...q];
}

export function fmtMoney(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val)) || Number(val) === 0) return '—';
  return Number(val).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function classifyHearingDate(dateStr: string | null) {
  if (!dateStr) return { type: 'none' as const, label: 'غير محدد', cls: 'bg-slate-100 text-slate-600' };
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return { type: 'anomaly' as const, label: 'تاريخ غير صالح', cls: 'bg-rose-100 text-rose-800' };
  const yr = d.getFullYear();
  if (yr > new Date().getFullYear() + 5 || yr < 2020) {
    return { type: 'anomaly' as const, label: 'تاريخ شاذ - مراجعة', cls: 'bg-rose-100 text-rose-800' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return { type: 'overdue' as const, label: `مضى موعدها (${Math.abs(diffDays)} يوم)`, cls: 'bg-amber-100 text-amber-800', diffDays };
  if (diffDays <= 7) return { type: 'urgent' as const, label: diffDays === 0 ? 'اليوم!' : `عاجل (بعد ${diffDays} يوم)`, cls: 'bg-rose-100 text-rose-800 font-extrabold', diffDays };
  return { type: 'upcoming' as const, label: `قادمة (بعد ${diffDays} يوم)`, cls: 'bg-emerald-100 text-emerald-800', diffDays };
}

export function statusBadgeClass(st?: string | null): string {
  if (st === 'محجوزة للحكم') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (st === 'مكتب خبراء / مفوضين') return 'bg-amber-100 text-amber-800 border-amber-200';
  if (st === 'صدر حكم' || st === 'منتهية') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (st === 'أول جلسة / قيد التحضير') return 'bg-sky-100 text-sky-800 border-sky-200';
  if (st === 'لم تحدد جلسة بعد') return 'bg-slate-100 text-slate-600 border-slate-200';
  if (st === 'موقوفة' || st === 'مشطوبة') return 'bg-orange-100 text-orange-800 border-orange-200';
  return 'bg-purple-100 text-we-800 border-purple-200';
}

export function computeLiveAudits(cases: LegalCase[]) {
  const dupMap: Record<string, number> = {};
  cases.forEach((c) => {
    if (c.case_no && c.case_year) {
      const k = `${c.department_id}|${c.case_no}|${c.case_year}|${c.court_id ?? ''}`;
      dupMap[k] = (dupMap[k] || 0) + 1;
    }
  });
  const flagged: Array<{ caseObj: LegalCase; issues: string[] }> = [];
  cases.forEach((c) => {
    const issues: string[] = [];
    if (!c.case_no) issues.push('رقم الدعوى مفقود');
    if (!c.case_year) issues.push('السنة مفقودة');
    if (!c.subject_details) issues.push('موضوع القضية فارغ');
    if (c.next_session_date && classifyHearingDate(c.next_session_date).type === 'anomaly') {
      issues.push(`تاريخ جلسة شاذ (${c.next_session_date})`);
    }
    if (c.case_no && c.case_year) {
      const k = `${c.department_id}|${c.case_no}|${c.case_year}|${c.court_id ?? ''}`;
      if (dupMap[k] > 1) issues.push('احتمال تكرار سجل');
    }
    if (c.audit_note) issues.push(c.audit_note);
    if (issues.length > 0) flagged.push({ caseObj: c, issues });
  });
  return flagged;
}

export function exportCasesToExcel(list: LegalCase[], scopeLabel: string) {
  const rows = list.map((c) => ({
    'كود القضية': c.case_code,
    'الإدارة القانونية': c.department?.name_ar ?? '',
    'الموقف القانوني': c.company_role,
    'رقم الدعوى': c.case_no ?? '',
    'السنة': c.case_year ?? '',
    'نظام السنة': c.year_system,
    'درجة التقاضي': c.degree?.name_ar ?? '',
    'نوع الدعوى': c.case_type?.name_ar ?? '',
    'المحكمة الموحدة': c.court?.name_ar ?? '',
    'التصنيف الموضوعي': c.subject_category?.name_ar ?? '',
    'موضوع القضية': c.subject_details ?? '',
    'القيمة المالية (ج.م)': c.claim_amount ?? '',
    'المدعي': c.plaintiff ?? '',
    'المدعى عليه': c.defendant ?? '',
    'حالة الدعوى': c.status?.name_ar ?? '',
    'تاريخ الجلسة القادمة': c.next_session_date ?? '',
    'الإجراءات': c.last_procedure ?? '',
    'سبب التداول': c.current_reason ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'القضايا');
  XLSX.writeFile(wb, `WE_Legal_Cases_${scopeLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportJudgmentsToExcel(list: JudgmentRecord[]) {
  const rows = list.map((j) => ({
    'كود القضية': j.case?.case_code ?? '',
    'الإدارة': j.case?.department?.name_ar ?? '',
    'المحكمة': j.case?.court?.name_ar ?? '',
    'رقم / سنة': `${j.case?.case_no ?? ''}/${j.case?.case_year ?? ''}`,
    'تاريخ الحكم': j.judgment_date,
    'نوع الحكم': j.judgment_type,
    'النتيجة': j.outcome,
    'منطوق الحكم': j.ruling_text,
    'المبلغ المحكوم به (ج.م)': j.awarded_amount ?? 0,
    'تاريخ الإعلان': j.notification_date ?? '',
    'نهاية ميعاد الطعن': j.appeal_deadline,
    'موقف الطعن': j.appeal_action,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'الأحكام_ومواعيد_الطعن');
  XLSX.writeFile(wb, `WE_Judgments_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportExecutionsToExcel(list: ExecutionRecord[]) {
  const rows = list.map((e) => ({
    'رقم ملف التنفيذ': e.execution_file_no ?? '',
    'كود القضية': e.case?.case_code ?? '',
    'الإدارة': e.case?.department?.name_ar ?? '',
    'اتجاه التنفيذ': e.execution_direction,
    'تاريخ الصيغة التنفيذية': e.writ_received_date ?? '',
    'تاريخ الإعلان بالسند': e.writ_notified_date ?? '',
    'الإجراء التنفيذي': e.action_type,
    'حالة التنفيذ': e.execution_status,
    'المستحق (ج.م)': e.total_due_amount ?? 0,
    'المحصل فعليًا (ج.م)': e.collected_amount ?? 0,
    'المتبقي (ج.م)': e.remaining_amount ?? 0,
    'نسبة التحصيل %':
      e.total_due_amount > 0
        ? Number(((e.collected_amount / e.total_due_amount) * 100).toFixed(1))
        : 0,
    'ملاحظات': e.notes ?? '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'التنفيذ_والمديونيات');
  XLSX.writeFile(wb, `WE_Executions_Debts_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportExecutiveWorkbook(params: {
  scopeLabel: string;
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
}) {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  // Sheet 1: Executive Summary KPIs
  const against = params.cases.filter((c) => c.company_role.includes('ضد الشركة')).length;
  const byCo = params.cases.filter((c) => c.company_role.includes('من الشركة')).length;
  const reserved = params.cases.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length;
  const totalClaims = params.cases.reduce((s, c) => s + (Number(c.claim_amount) || 0), 0);
  const won = params.judgments.filter((j) => j.outcome === 'لصالح الشركة').length;
  const winRate = params.judgments.length > 0 ? ((won / params.judgments.length) * 100).toFixed(1) : '0.0';
  const creditExecs = params.executions.filter((e) => e.execution_direction === 'تحصيل لصالح الشركة');
  const due = creditExecs.reduce((s, e) => s + Number(e.total_due_amount || 0), 0);
  const collected = creditExecs.reduce((s, e) => s + Number(e.collected_amount || 0), 0);
  const collRate = due > 0 ? ((collected / due) * 100).toFixed(1) : '0.0';

  const summaryRows = [
    { 'المؤشر التنفيذي': 'نطاق التقرير', 'القيمة': params.scopeLabel },
    { 'المؤشر التنفيذي': 'تاريخ الاستخراج', 'القيمة': new Date().toLocaleDateString('ar-EG') },
    { 'المؤشر التنفيذي': 'إجمالي القضايا المتداولة', 'القيمة': params.cases.length },
    { 'المؤشر التنفيذي': 'دعاوى ضد الشركة', 'القيمة': against },
    { 'المؤشر التنفيذي': 'دعاوى من الشركة', 'القيمة': byCo },
    { 'المؤشر التنفيذي': 'قضايا محجوزة للحكم', 'القيمة': reserved },
    { 'المؤشر التنفيذي': 'إجمالي المطالبات المالية المرصودة (ج.م)', 'القيمة': totalClaims },
    { 'المؤشر التنفيذي': 'إجمالي الأحكام المسجلة', 'القيمة': params.judgments.length },
    { 'المؤشر التنفيذي': 'معدل الكسب لصالح الشركة (%)', 'القيمة': `${winRate}%` },
    { 'المؤشر التنفيذي': 'إجمالي المستحق لصالح الشركة بالتنفيذ (ج.م)', 'القيمة': due },
    { 'المؤشر التنفيذي': 'إجمالي المحصل فعليًا (ج.م)', 'القيمة': collected },
    { 'المؤشر التنفيذي': 'معدل إنجاز التحصيل KPI (%)', 'القيمة': `${collRate}%` },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'الملخص_التنفيذي');

  // Sheet 2: Cases
  const caseRows = params.cases.map((c) => ({
    'كود القضية': c.case_code,
    'الإدارة': c.department?.name_ar ?? '',
    'رقم / سنة': `${c.case_no ?? ''}/${c.case_year ?? ''}`,
    'الدرجة': c.degree?.name_ar ?? '',
    'المحكمة': c.court?.name_ar ?? '',
    'المدعي': c.plaintiff ?? '',
    'المدعى عليه': c.defendant ?? '',
    'الموضوع': c.subject_details ?? '',
    'المطالبة (ج.م)': c.claim_amount ?? 0,
    'الحالة': c.status?.name_ar ?? '',
    'الجلسة القادمة': c.next_session_date ?? '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(caseRows), 'سجل_القضايا');

  // Sheet 3: Judgments
  const judgRows = params.judgments.map((j) => ({
    'الكود': j.case?.case_code ?? '',
    'تاريخ الحكم': j.judgment_date,
    'النتيجة': j.outcome,
    'المنطوق': j.ruling_text,
    'المحكوم به (ج.م)': j.awarded_amount ?? 0,
    'نهاية الطعن': j.appeal_deadline,
    'الموقف': j.appeal_action,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(judgRows), 'الأحكام_والطعن');

  // Sheet 4: Executions
  const execRows = params.executions.map((e) => ({
    'رقم التنفيذ': e.execution_file_no ?? '',
    'القضية': e.case?.case_code ?? '',
    'الاتجاه': e.execution_direction,
    'الإجراء': e.action_type,
    'المستحق (ج.م)': e.total_due_amount ?? 0,
    'المحصل (ج.م)': e.collected_amount ?? 0,
    'المتبقي (ج.م)': e.remaining_amount ?? 0,
    'الحالة': e.execution_status,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(execRows), 'التنفيذ_والمديونيات');

  XLSX.writeFile(wb, `WE_Executive_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
